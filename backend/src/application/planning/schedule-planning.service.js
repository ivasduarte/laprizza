import { randomUUID } from 'node:crypto';
import { AppError } from '../app-error.js';
import { WorkItemStatus } from '../../domain/orders/order.domain.js';
import { withEffectiveParameters } from './schedule-algorithms.js';

const SCHEDULE = 'schedule';
const SEARCH_BUDGET_EXHAUSTED = 'AI_SEARCH_BUDGET_EXHAUSTED';

const iso = (value) => new Date(value).toISOString();

const toMarkerAssignment = (assignment) =>
  assignment
    ? {
        code: assignment.code,
        assignedAt: iso(assignment.assignedAt),
        releasedAt: assignment.releasedAt ? iso(assignment.releasedAt) : null,
      }
    : null;

/**
 * AI08: the port that gives the real execution of started pizzas (BCK16/BCK17 own it):
 *   listExecutions(workItemIds) -> Map<workItemId, {
 *     assembly: {employeeId, startedAt, endedAt | null},
 *     cooking: {ovenId, slot, startedAt, endedAt | null} | null }>
 * (scheduling contract 1.1, 2.1). `createListExecutions` implements it.
 * This default has no data: the orders with started work are left out.
 */
export const noExecutionData = async () => new Map();

/**
 * Pizza queue rows -> the queue of the scheduling contract
 * (docs/flows/ai-preparation-scheduling/schedule-contract.md).
 * Groups are the order groups, keyed by their own id: a delivery marker is only a label. The
 * delivery type and the marker assignment (WEB11) are passed on for the consumers of the plan;
 * they never change the schedule.
 * AI08: a started pizza (IN_PROGRESS or COMPLETED) carries its execution.
 * @param {object[]} rows - Items of the pizza queue service (BCK12).
 * @param {Map<string, object>} [executions] - Executions of the started pizzas.
 */
export function toSchedulingQueue(rows, executions = new Map()) {
  const groups = new Map();
  const pizzas = rows.map((row) => {
    const groupId = String(row.group.id);
    if (!groups.has(groupId)) {
      groups.set(groupId, {
        id: groupId,
        orderId: row.order.id,
        deliveryType: row.order.deliveryType ?? null,
        deliveryMarker: row.order.deliveryMarker,
        markerAssignment: toMarkerAssignment(row.order.markerAssignment),
        confirmedAt: iso(row.order.confirmedAt),
      });
    }
    return {
      id: row.workItemId,
      groupId,
      acceptanceSeq: row.acceptanceSeq,
      releaseAt: iso(row.enqueuedAt),
      status: row.status,
      ...(row.status !== WorkItemStatus.QUEUED && executions.has(row.workItemId)
        ? { execution: executions.get(row.workItemId) }
        : {}),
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

/**
 * AI08: simulated pizzas (a special pizza, VIS10) join the queue as the newest work: each in its
 * own group, accepted after every pizza of the queue and released when the data is read.
 * @param {{id: string, groupId: string, item: object}[]} pizzas - Item as in a queue row.
 * @param {object[]} rows - Pizza queue rows that were read.
 * @param {Date} at - When the data was read.
 */
export function simulatedRows(pizzas, rows, at) {
  const lastSeq = rows.reduce((max, row) => Math.max(max, row.acceptanceSeq), 0);
  return pizzas.map((pizza, index) => ({
    workItemId: pizza.id,
    acceptanceSeq: lastSeq + 1 + index,
    enqueuedAt: at,
    status: WorkItemStatus.QUEUED,
    order: { id: pizza.groupId, confirmedAt: at, deliveryMarker: null },
    group: { id: pizza.groupId },
    item: pizza.item,
  }));
}

export const LeftOutReason = Object.freeze({
  WORK_ALREADY_STARTED: 'work_already_started',
  COMPONENT_WITHOUT_PREPARATION_ROLE: 'component_without_preparation_role',
  SIZE_WITHOUT_PREPARATION_RULE: 'size_without_preparation_rule',
});

/**
 * Sizes with a timing rule in the kitchen used for the plan. null when the kitchen has no size
 * rule at all: that is a problem of the kitchen, reported by the AI service, not of an order.
 * @param {object|null} kitchenConfiguration - As in the AI snapshot (activeRuleVersion).
 * @returns {Set<string>|null}
 */
export function sizesWithRule(kitchenConfiguration) {
  const rules = kitchenConfiguration?.activeRuleVersion?.sizeRules ?? [];
  return rules.length > 0 ? new Set(rules.map((rule) => String(rule.pizzaSizeId))) : null;
}

/**
 * Splits the pending work into the order groups that can be planned and the ones that cannot.
 * A group is pending when it has a QUEUED pizza. It is left out, and reported, when
 *  - it also has a pizza already IN_PROGRESS or COMPLETED without its execution data: planning
 *    only its queued pizzas would give wrong waiting and readiness-gap values;
 *  - one of its pizzas has a component whose type has no preparation role (a custom component
 *    type): the timing rules only cover dough, sauce, cheese and toppings;
 *  - one of its pizzas has a size without a timing rule in the kitchen of the plan.
 * AI08: when every started pizza of the group has its execution, the group is planned with all
 * its pizzas (the started ones are fixed work, contract 1.1, 2.1). A group with work in progress
 * and nothing queued is sent too, so the AI service knows the employees and oven slots it uses.
 * One unplannable order never blocks the rest of the queue.
 * @param {object[]} rows - Pizza queue rows of every status.
 * @param {Map<string, object>} [executions] - Executions of the started pizzas.
 * @param {Set<string>|null} [ruledSizes] - See sizesWithRule; null does not check the sizes.
 */
export function splitPlannable(rows, executions = new Map(), ruledSizes = null) {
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
    const started = groupRows.filter((r) => r.status !== WorkItemStatus.QUEUED);
    const allKnown = started.every((r) => executions.has(r.workItemId));
    const open = groupRows.some((r) => r.status !== WorkItemStatus.COMPLETED);
    // Nothing pending (or only work in progress whose execution is unknown): not planning work.
    if (queued.length === 0 && !(open && started.length > 0 && allKnown)) continue;
    const base = {
      groupId,
      orderId: groupRows[0].order.id,
      deliveryMarker: groupRows[0].order.deliveryMarker,
      pizzaIds: queued.map((r) => r.workItemId),
    };
    if (!allKnown) {
      leftOut.push({ ...base, reason: LeftOutReason.WORK_ALREADY_STARTED });
      continue;
    }
    const unresolved = [
      ...new Set(
        groupRows.flatMap((r) => r.item.components.filter((c) => !c.role).map((c) => c.typeName)),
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
    const withoutRule = new Map(
      groupRows
        .map((r) => [String(r.item.size.id), r.item.size.name])
        .filter(([id]) => ruledSizes && !ruledSizes.has(id)),
    );
    if (withoutRule.size > 0) {
      leftOut.push({
        ...base,
        reason: LeftOutReason.SIZE_WITHOUT_PREPARATION_RULE,
        sizes: [...withoutRule].map(([id, name]) => ({ id, name })),
      });
      continue;
    }
    plannable.push(...groupRows);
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
 *   listExecutions?: (workItemsIds: string[]) => Promise<Map<string, object>>
 *   clock?: () => Date,
 *   newId?: () => string,
 * }} deps - listExecutions: the AI08 execution port.
 */
export function createSchedulePlanningService({
  pizzaQueueService,
  loadKitchenConfiguration,
  aiServiceClient,
  listExecutions = noExecutionData,
  clock = () => new Date(),
  newId = randomUUID,
}) {
  async function proposePlan({ algorithm }) {
    return (await calculatePlan({ algorithm })).result;
  }

  /**
   * AI12.14: the plan of each algorithm with the same data. The queue and the kitchen are read
   * once, so the plans only differ in the method. They run one after the other, because parallel
   * calculations would change the measured times.
   * An exhaustive search without any sequence in time is the answer of that method, not a failure
   * of the comparison; any other error is.
   * @param {{algorithms: {name: string, parameters?: object}[]}} params - Already validated.
   */
  async function comparePlans({ algorithms }) {
    const input = await readInput();
    const plans = [];
    for (const algorithm of algorithms.map(withEffectiveParameters)) {
      try {
        plans.push({ algorithm, result: (await runPlan(input, algorithm)).result, error: null });
      } catch (err) {
        if (err.code !== SEARCH_BUDGET_EXHAUSTED) throw err;
        plans.push({ algorithm, result: null, error: { code: err.code } });
      }
    }
    return {
      snapshotId: input.snapshot.meta.snapshotId,
      planOrigin: input.planOrigin.toISOString(),
      best: bestAlgorithms(plans),
      plans,
    };
  }

  /**
   * @param {{algorithm: {name: string, parameters?: object},
   *          planOriginFor?: (snapshotAt: Date) => Date, signal?: AbortSignal,
   *          replanFor?: (kitchenConfiguration: object) => object|null,
   *          simulatedPizzas?: {id: string, groupId: string, item: object}[]}} params
   *          - algorithm: a name of ScheduleAlgorithm, already validated by the route.
   *          - By default, the plan starts when the data is read.
   *          - replanFor (AI08): given the kitchen read for this plan, the `request.replan` of
   *            the scheduling contract 1.1 (previous plan and reason), or null for a first plan.
   *          - simulatedPizzas (AI08): pizzas that are not real orders. When given, they are added
   *            to the queue (simulatedRows) and the request is a simulation.
   * @returns {Promise<object>} The plan of the AI service (status "ok").
   */
  async function calculatePlan({ algorithm, signal, ...options }) {
    const input = await readInput(options);
    return runPlan(input, withEffectiveParameters(algorithm), signal);
  }

  /** Everything a calculation needs except the algorithm, read once. Options of calculatePlan. */
  async function readInput({
    planOriginFor = (snapshotAt) => snapshotAt,
    replanFor = () => null,
    simulatedPizzas = [],
  } = {}) {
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
    const startedIds = items
      .filter((row) => row.status !== WorkItemStatus.QUEUED)
      .map((row) => row.workItemId);
    const executions = startedIds.length > 0 ? await listExecutions(startedIds) : new Map();
    const { plannable, leftOut } = splitPlannable(
      items,
      executions,
      sizesWithRule(kitchenConfiguration),
    );
    const queueWarnings = truncated ? [{ code: 'queue_truncated', maxOrders }] : [];
    // Work in progress alone is not something to plan: a plan needs a waiting pizza.
    const simulated = simulatedPizzas.length > 0;
    const hasWaiting = simulated || plannable.some((row) => row.status === WorkItemStatus.QUEUED);
    if (!hasWaiting && leftOut.length === 0) {
      throw new AppError('There are no pending pizzas to plan.', 409, null, 'NO_PENDING_PIZZAS');
    }
    if (!hasWaiting) {
      throw new AppError(
        'None of the pending orders can be planned yet.',
        409,
        { leftOut, warnings: queueWarnings },
        'NO_PLANNABLE_PIZZAS',
      );
    }

    const snapshotAt = clock();
    const planOrigin = planOriginFor(snapshotAt);
    const replan = replanFor(kitchenConfiguration);
    const snapshot = {
      meta: { snapshotId: newId(), retrievedAt: snapshotAt.toISOString(), simulated },
      kitchenConfiguration,
      queue: toSchedulingQueue(
        [...plannable, ...simulatedRows(simulatedPizzas, items, snapshotAt)],
        executions,
      ),
    };
    return {
      snapshotAt,
      planOrigin,
      simulation: simulated,
      replan,
      snapshot,
      warnings: [
        ...queueWarnings,
        ...leftOut.map((entry) => ({ code: 'order_left_out', ...entry })),
      ],
    };
  }

  /** @param {object} algorithm - With its effective parameters. */
  async function runPlan(
    { snapshotAt, planOrigin, simulation, replan, snapshot, warnings },
    algorithm,
    signal,
  ) {
    const request = {
      planOrigin: planOrigin.toISOString(),
      algorithm,
      simulation,
      ...(replan ? { replan } : {}),
    };
    const result = await aiServiceClient.calculate(SCHEDULE, request, snapshot, { signal });
    return {
      snapshotAt,
      planOrigin,
      input: { request, snapshot },
      result: withWarnings(result, warnings),
    };
  }

  return { proposePlan, comparePlans, calculatePlan };
}

/**
 * Names of the algorithms with the best feasible plan, by the objective of the planner: total
 * waiting and then total readiness gap. Several names mean equal values; none, no feasible plan.
 * @param {{algorithm: {name: string}, result: object|null}[]} plans
 * @returns {string[]}
 */
export function bestAlgorithms(plans) {
  const compare = (a, b) =>
    a.totalWaitingSeconds - b.totalWaitingSeconds ||
    a.totalReadinessGapSeconds - b.totalReadinessGapSeconds;
  const feasible = plans.filter(({ result }) => result?.diagnostics?.feasible);
  const [best] = feasible.map(({ result }) => result.objective).sort(compare);
  return feasible
    .filter(({ result }) => compare(result.objective, best) === 0)
    .map(({ algorithm }) => algorithm.name);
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
