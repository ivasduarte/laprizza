import { WorkItemStatus } from '../orders/order.domain.js';

/**
 * Reminds the Manager to confirm a plan. It never generates, saves or activates one.
 *
 * An order is waiting while it has QUEUED pizzas that are not in the Active plan. Only
 * activating a plan stops its timer, which always starts when the order was confirmed.
 */
export const DEFAULT_ALERT_MIN_ORDERS = 5;
export const DEFAULT_ALERT_MAX_WAIT_SECONDS = 180;

export const AlertReason = Object.freeze({
  WAIT_TIME: 'WAIT_TIME',
  ORDER_COUNT: 'ORDER_COUNT',
});

const firstSeq = (pizzas) => Math.min(...pizzas.map((pizza) => pizza.acceptanceSeq));

export function waitingOrders(orders, activePlanPizzaIds = []) {
  const planned = new Set(activePlanPizzaIds);
  return orders
    .map((order) => ({
      ...order,
      pizzas: order.pizzas.filter(
        (pizza) => pizza.status === WorkItemStatus.QUEUED && !planned.has(pizza.id),
      ),
    }))
    .filter((order) => order.pizzas.length > 0)
    .sort((a, b) => a.confirmedAt - b.confirmedAt || firstSeq(a.pizzas) - firstSeq(b.pizzas));
}

/**
 * The alert for the given waiting orders (see waitingOrders). When both conditions are met,
 * the reason is the waiting time.
 */
export function evaluateAlert(
  waiting,
  now,
  { minOrders = DEFAULT_ALERT_MIN_ORDERS, maxWaitSeconds = DEFAULT_ALERT_MAX_WAIT_SECONDS } = {},
) {
  const [oldest] = waiting;
  const waitingSeconds = oldest
    ? Math.max(0, Math.floor((now.getTime() - oldest.confirmedAt.getTime()) / 1000))
    : 0;

  let reason = null;
  if (oldest && waitingSeconds >= maxWaitSeconds) reason = AlertReason.WAIT_TIME;
  else if (waiting.length >= minOrders) reason = AlertReason.ORDER_COUNT;

  return {
    active: reason !== null,
    reason,
    waitingOrders: waiting.length,
    oldestOrder: oldest
      ? {
          id: oldest.id,
          deliveryMarker: oldest.deliveryMarker,
          confirmedAt: oldest.confirmedAt,
          waitingSeconds,
        }
      : null,
    minOrders,
    maxWaitSeconds,
  };
}
