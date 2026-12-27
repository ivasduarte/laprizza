import { WorkItemStatus } from '../../domain/orders/order.domain.js';
import { pizzaIdsOf } from '../../domain/plan-amendment/plan-amendment.domain.js';
import * as defaultControlRepository from '../../infrastructure/preparation-plan/active-plan-control.repository.js';
import * as defaultPlanRepository from '../../infrastructure/preparation-plan/preparation-plan.repository.js';
import {
  noExecutionData,
  sizesWithRule,
  splitPlannable,
} from '../planning/schedule-planning.service.js';

export const MissingReason = Object.freeze({
  NO_ACTIVE_PLAN: 'NO_ACTIVE_PLAN',
  NOT_IN_ACTIVE_PLAN: 'NOT_IN_ACTIVE_PLAN',
});

const iso = (value) => (value ? new Date(value).toISOString() : null);

/**
 * Pending pizza work without an Active plan (BCK15): every QUEUED pizza that the Active plan does
 * not allocate. Read-only. Each item says whether a new plan can include it now or why not
 * (the BCK14 reasons: work of the order started without execution data, component without
 * preparation role, size without a timing rule in the active kitchen).
 *
 * @param {{pizzaQueueService: {listPendingOrders: Function}, listExecutions?: Function,
 *   loadKitchenConfiguration?: () => Promise<object|null>}} deps -
 *   listExecutions: the AI08 execution port; loadKitchenConfiguration: the active kitchen of the
 *   planning snapshot (without one the sizes are not checked).
 */
export function createMissingWorkService({
  pizzaQueueService,
  planRepository = defaultPlanRepository,
  controlRepository = defaultControlRepository,
  listExecutions = noExecutionData,
  loadKitchenConfiguration = async () => null,
  clock = { now: () => new Date() },
}) {
  async function getMissingWork() {
    const [{ items, truncated, maxOrders }, { activePlanId }, kitchen] = await Promise.all([
      pizzaQueueService.listPendingOrders(),
      controlRepository.findControl(),
      loadKitchenConfiguration(),
    ]);
    const activePlan = activePlanId ? await planRepository.findPlanById(activePlanId) : null;
    const planned = new Set(pizzaIdsOf(activePlan));
    const startedIds = items
      .filter((row) => row.status !== WorkItemStatus.QUEUED)
      .map((row) => row.workItemId);
    const executions = startedIds.length > 0 ? await listExecutions(startedIds) : new Map();
    const blocked = new Map(
      splitPlannable(items, executions, sizesWithRule(kitchen)).leftOut.map((entry) => [
        entry.groupId,
        {
          reason: entry.reason,
          ...(entry.componentTypes ? { componentTypes: entry.componentTypes } : {}),
          ...(entry.sizes ? { sizes: entry.sizes } : {}),
        },
      ]),
    );

    const missing = items
      .filter((row) => row.status === WorkItemStatus.QUEUED && !planned.has(row.workItemId))
      .sort((a, b) => a.acceptanceSeq - b.acceptanceSeq)
      .map((row) => {
        const groupId = String(row.group.id);
        const block = blocked.get(groupId) ?? null;
        return {
          workItemId: row.workItemId,
          acceptanceSeq: row.acceptanceSeq,
          enqueuedAt: iso(row.enqueuedAt),
          groupId,
          order: {
            id: row.order.id,
            confirmedAt: iso(row.order.confirmedAt),
            deliveryType: row.order.deliveryType,
            deliveryMarker: row.order.deliveryMarker,
          },
          item: {
            kind: row.item.kind,
            pizza: row.item.pizza,
            size: row.item.size,
          },
          reason: activePlan ? MissingReason.NOT_IN_ACTIVE_PLAN : MissingReason.NO_ACTIVE_PLAN,
          plannable: block === null,
          blocked: block,
        };
      });

    return {
      generatedAt: clock.now().toISOString(),
      activePlanId: activePlan?.id ?? null,
      activePlanVersion: activePlan?.planVersion ?? null,
      count: missing.length,
      plannableCount: missing.filter((item) => item.plannable).length,
      truncated,
      maxOrders,
      items: missing,
    };
  }

  return { getMissingWork };
}
