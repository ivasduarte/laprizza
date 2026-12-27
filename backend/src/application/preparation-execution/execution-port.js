import * as defaultOrderRepository from '../../infrastructure/orders/order.repository.js';

/**
 * BCK16: the real executions behind the AI08 port `listExecutions` (see
 * schedule-planning.service.js). Only the fields of the scheduling contract: the responsible
 * user, the departures and the reason never reach the AI service. BCK16 records only the start
 * of the assembly, so it is always open and there is no cooking.
 * @param {{orderRepository?: object}} [deps]
 * @returns {(workItemIds: string[]) => Promise<Map<string, object>>}
 */
export function createListExecutions({ orderRepository = defaultOrderRepository } = {}) {
  return async function listExecutions(workItemIds) {
    const executions = await orderRepository.findExecutionsByWorkItemIds(workItemIds);
    return new Map(
      [...executions].map(([workItemId, { employeeId, startedAt }]) => [
        workItemId,
        {
          assembly: { employeeId, startedAt: new Date(startedAt).toISOString(), endedAt: null },
          cooking: null,
        },
      ]),
    );
  };
}
