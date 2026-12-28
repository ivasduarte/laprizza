import * as defaultOrderRepository from '../../infrastructure/orders/order.repository.js';

const iso = (value) => (value ? new Date(value).toISOString() : null);

const toContract = ({ employeeId, startedAt, assembly, cooking }) => ({
  assembly: { employeeId, startedAt: iso(startedAt), endedAt: iso(assembly?.endedAt) },
  cooking: cooking
    ? {
        ovenId: cooking.ovenId,
        slot: cooking.slot,
        startedAt: iso(cooking.startedAt),
        endedAt: iso(cooking.endedAt),
      }
    : null,
});

/**
 * The real executions behind the AI08 port `listExecutions` (see schedule-planning.service.js):
 * the start of the assembly (BCK16), its end and the cooking (BCK17). Only the fields of the
 * scheduling contract: the users, the departures, the reason and the differences from the plan
 * never reach the AI service.
 * @param {{orderRepository?: object}} [deps]
 * @returns {(workItemIds: string[]) => Promise<Map<string, object>>}
 */
export function createListExecutions({ orderRepository = defaultOrderRepository } = {}) {
  return async function listExecutions(workItemIds) {
    const executions = await orderRepository.findExecutionsByWorkItemIds(workItemIds);
    return new Map(
      [...executions].map(([workItemId, execution]) => [workItemId, toContract(execution)]),
    );
  };
}
