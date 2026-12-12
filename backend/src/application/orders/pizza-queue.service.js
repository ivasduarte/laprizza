import { WorkItemStatus } from '../../domain/orders/order.domain.js';
import { preparationRoleOf } from '../../domain/pizza-component-type/pizza-component-types.domain.js';
import { toQueueItemDto } from './order.dto.js';

/**
 * BCK12: authoritative pizza preparation feed. Confirmed pizzas, one row per pizza, by
 * acceptance sequence (arrival). The AI plan decides the processing order. Read-only: polling
 * or retries never enqueue a pizza (work items are created with the order, once).
 */
export function createPizzaQueueService({ orderRepository, pizzaComponentTypeRepository }) {
  async function resolveRoles(rows) {
    const typeIds = new Set(rows.flatMap((r) => r.item.components.map((c) => String(c.typeId))));
    const types = await pizzaComponentTypeRepository.findByIds([...typeIds]);
    return new Map(types.map((t) => [String(t._id), preparationRoleOf(t)]));
  }
  async function list({ statuses = [WorkItemStatus.QUEUED] } = {}) {
    const rows = await orderRepository.listWorkItems({ statuses });
    const roleByTypeId = await resolveRoles(rows);
    return rows.map((row) => toQueueItemDto(row, roleByTypeId));
  }
  /**
   * AI07: all pizzas (any status) of the orders with pending work, so the planner can tell
   * whether an order has already started. Bounded by orders, never by rows.
   */
  async function listPendingOrders() {
    const { rows, truncated, maxOrders } = await orderRepository.listWorkItemsOfPendingOrders();
    const roleByTypeId = await resolveRoles(rows);
    return { items: rows.map((row) => toQueueItemDto(row, roleByTypeId)), truncated, maxOrders };
  }
  return { list, listPendingOrders };
}
