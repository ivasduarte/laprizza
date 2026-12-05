import { WorkItemStatus } from '../../domain/orders/order.domain.js';
import { toQueueItemDto } from './order.dto.js';

/**
 * BCK12: authoritative pizza preparation feed. Confirmed pizzas, one row per pizza, by
 * acceptance sequence (arrival). The AI plan decides the processing order. Read-only: polling
 * or retries never enqueue a pizza (work items are created with the order, once).
 */
export function createPizzaQueueService({ orderRepository }) {
  async function list({ statuses = [WorkItemStatus.QUEUED] } = {}) {
    return (await orderRepository.listWorkItems({ statuses })).map(toQueueItemDto);
  }
  return { list };
}
