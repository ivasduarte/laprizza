import { randomUUID } from 'node:crypto';
import { AppError } from '../app-error.js';
import { WorkItemStatus } from '../../domain/orders/order.domain.js';

const SCHEDULE = 'schedule';
const DEFAULT_TIME_LIMIT_SECONDS = 10;

const iso = (value) => new Date(value).toISOString();

/**
 * Pizza queue rows -> the queue of the scheduling contract (docs/schedule-contract.md).
 * Groups are the order groups, keyed by their own id: a delivery marker is only a label.
 * @param {object[]} rows - Items of the pizza queue service (BCK12).
 */
export function toSchedulingQueue(rows) {
  const groups = new Map();
  const pizzas = rows.map((row) => {
    const groupId = String(row.group.id);
    if (!groups.has(groupId)) {
      groups.set(groupId, {
        id: groupId,
        orderId: row.order.id,
        deliveryMarker: row.order.deliveryMarker,
        confirmedAt: iso(row.order.confirmedAt),
      });
    }
    return {
      id: row.workItemId,
      groupId,
      acceptanceSeq: row.acceptanceSeq,
      releaseAt: iso(row.enqueuedAt),
      status: row.status,
      sizeId: String(row.item.size.id),
      components: row.item.components.map((c) => ({
        id: String(c.id),
        role: c.role,
        stockUnits: c.stockUnits,
      })),
    };
  });
  return { groups: [...groups.values()], pizzas };
}

export const LeftOutReason = Object.freeze({
  WORK_ALREADY_STARTED: 'work_already_started',
  COMPONENT_WITHOUT_PREPARATION_ROLE: 'component_without_preparation_role',
});

/**
 * Splits the pending work into the order groups that can be planned and the ones that cannot.
 * A group is pending when it has a QUEUED pizza. It is left out, and reported, when
 *  - it also has a pizza already IN_PROGRESS or COMPLETED: the scheduling contract has no fixed
 *    work yet, so planning only its queued pizzas would give wrong waiting and readiness-gap
 *    values (AI08 keeps completed and in-progress work in the plan);
 *  - a queued pizza has a component whose type has no preparation role (a custom component type):
 *    the timing rules only cover dough, sauce, cheese and toppings.
 * One unplannable order never blocks the rest of the queue.
 * @param {object[]} rows - Pizza queue rows of every status.
 */
export function splitPlannable(rows) {
  const byGroup = new Map();
  for (const row of rows) {
    const id = String(row.group.id);
    if (!byGroup.has(id)) byGroup.set(id, []);
    byGroup.get(id).push(row);
  }
  const plannable = [];
  const leftOut = [];
  for (const [groupId, groupRows] of byGroup) {
    const queued = groupRows.filter((r) => r.status === WorkItemStatus.QUEUED);
    if (queued.length === 0) continue; // nothing pending: not planning work
    const base = {
      groupId,
      orderId: groupRows[0].order.id,
      deliveryMarker: groupRows[0].order.deliveryMarker,
      pizzaIds: queued.map((r) => r.workItemId),
    };
    if (queued.length !== groupRows.length) {
      leftOut.push({ ...base, reason: LeftOutReason.WORK_ALREADY_STARTED });
      continue;
    }
    const unresolved = [
      ...new Set(
        queued.flatMap((r) => r.item.components.filter((c) => !c.role).map((c) => c.typeName)),
      ),
    ];
    if (unresolved.length > 0) {
      leftOut.push({
        ...base,
        reason: LeftOutReason.COMPONENT_WITHOUT_PREPARATION_ROLE,
        componentTypes: unresolved,
      });
      continue;
    }
    plannable.push(...queued);
  }
  return { plannable, leftOut };
}

/**
 * Preparation plan proposals (AI07.6). The back end owns the data: it builds the snapshot from the
 * pizza queue and the active kitchen configuration, the AI service only calculates. A proposal is
 * a result, never stored here: it does not change orders, executions, stock or the queue (saving
 * and activating plans belong to BCK14).
 *
 * @param {{
 *   pizzaQueueService: {
 *     listPendingOrders: () => Promise<{items: object[], truncated: boolean, maxOrders: number}>,
 *   },
 *   loadKitchenConfiguration: () => Promise<object|null>,
 *   aiServiceClient: {calculate: Function},
 *   clock?: () => Date,
 *   newId?: () => string,
 * }} deps
 */
export function createSchedulePlanningService({
  pizzaQueueService,
  loadKitchenConfiguration,
  aiServiceClient,
  clock = () => new Date(),
  newId = randomUUID,
}) {
  async function proposePlan({ algorithm }) {
    return (await calculatePlan({ algorithm })).result;
  }

  /**
   * @param {{algorithm: {name: 'baseline'|'exhaustive', parameters?: object},
   *          planOriginFor?: (snapshotAt: Date) => Date, signal?: AbortSignal}} params
   *          - By default, the plan starts when the data is read.
   * @returns {Promise<object>} The plan of the AI service (status "ok").
   */
  async function calculatePlan({ algorithm, planOriginFor = (snapshotAt) => snapshotAt, signal }) {
    const kitchenConfiguration = await loadKitchenConfiguration();
    if (!kitchenConfiguration) {
      throw new AppError(
        'There is no active kitchen configuration to plan with.',
        409,
        null,
        'KITCHEN_CONFIGURATION_NOT_ACTIVE',
      );
    }
    const { items, truncated, maxOrders } = await pizzaQueueService.listPendingOrders();
    const { plannable, leftOut } = splitPlannable(items);
    const queueWarnings = truncated ? [{ code: 'queue_truncated', maxOrders }] : [];
    if (plannable.length === 0 && leftOut.length === 0) {
      throw new AppError('There are no pending pizzas to plan.', 409, null, 'NO_PENDING_PIZZAS');
    }
    if (plannable.length === 0) {
      throw new AppError(
        'None of the pending orders can be planned yet.',
        409,
        { leftOut, warnings: queueWarnings },
        'NO_PLANNABLE_PIZZAS',
      );
    }

    const snapshotAt = clock();
    const planOrigin = planOriginFor(snapshotAt);
    const parameters =
      algorithm.name === 'exhaustive'
        ? { timeLimitSeconds: DEFAULT_TIME_LIMIT_SECONDS, ...algorithm.parameters }
        : { ...algorithm.parameters };
    const request = {
      planOrigin: planOrigin.toISOString(),
      algorithm: { name: algorithm.name, parameters },
      simulation: false,
    };
    const snapshot = {
      meta: { snapshotId: newId(), retrievedAt: snapshotAt.toISOString(), simulated: false },
      kitchenConfiguration,
      queue: toSchedulingQueue(plannable),
    };
    const result = await aiServiceClient.calculate(SCHEDULE, request, snapshot, { signal });
    return {
      snapshotAt, 
      planOrigin,
      input: { request, snapshot },
      result: withWarnings(result, [
        ...queueWarnings,
        ...leftOut.map((entry) => ({ code: 'order_left_out', ...entry })),
      ]),
    };
  }

  return { proposePlan, calculatePlan };
}

/**
 * Orders left out and a truncated queue are reported next to the AI diagnostics, never silently
 * dropped.
 */
function withWarnings(result, warnings) {
  if (warnings.length === 0) return result;
  return {
    ...result,
    diagnostics: {
      ...result.diagnostics,
      warnings: [...(result.diagnostics?.warnings ?? []), ...warnings],
    },
  };
}
