import {
  deriveOrderStatus,
  OrderStatus,
  WorkItemStatus,
} from '../../domain/orders/order.domain.js';
import { activitiesOf } from '../../domain/preparation-execution/activity-progress.domain.js';

const workItemOf = (order, workItemId) => order.workItems.find(({ id }) => id === workItemId);

const secondsBetween = (from, to) =>
  from && to ? Math.round((new Date(to).getTime() - new Date(from).getTime()) / 1000) : null;

const latest = (dates) => new Date(Math.max(...dates.map((date) => new Date(date).getTime())));

/** Moments of an order in which every pizza is completed; null before that. */
function orderReadiness({ workItems }) {
  if (!workItems.every(({ status }) => status === WorkItemStatus.COMPLETED)) {
    return { readyAt: null, lastCookingEnd: null };
  }
  return {
    readyAt: latest(workItems.map(({ execution }) => execution.completion.completedAt)),
    lastCookingEnd: latest(workItems.map(({ execution }) => execution.cooking.endedAt)),
  };
}

const markerView = (marker) =>
  marker
    ? { code: marker.code, assignedAt: marker.assignedAt, releasedAt: marker.releasedAt ?? null }
    : null;

const correctionView = ({ correctedAt, correctedBy, reason, changes }) => ({
  correctedAt,
  correctedBy,
  reason,
  changes: changes.map(({ field, from, to }) => ({ field, from, to })),
});

/**
 * BCK18: answer of the completion: the pizza, with its order and item states derived from the
 * same pizzas. The staff who complete a pizza may not read the history, so it has no waiting
 * times, departures nor corrections. Every field is explicit: no Idempotency-Key, owner, contact
 * or dietary data.
 * @param {object} order - Stored order.
 * @param {string} workItemId - A started pizza of the order.
 */
export function toCompletionDto(order, workItemId) {
  const { execution, itemIndex, unitIndex, status } = workItemOf(order, workItemId);
  const item = order.items[itemIndex];
  return {
    id: execution.id,
    workItemId,
    status,
    planVersion: execution.planVersion,
    activities: activitiesOf(execution),
    completedAt: execution.completion?.completedAt ?? null,
    completedBy: execution.completion?.completedBy ?? null,
    readiness: {
      pizzaReady: status === WorkItemStatus.COMPLETED,
      orderReady: [OrderStatus.READY, OrderStatus.SERVED].includes(order.status),
      orderServed: order.status === OrderStatus.SERVED,
    },
    item: {
      index: itemIndex,
      unitIndex,
      // The same rule as the order, over the pizzas of this item only.
      status: deriveOrderStatus({
        workItems: order.workItems.filter((other) => other.itemIndex === itemIndex),
      }),
      pizza: item.pizza.name,
      size: item.size.name,
    },
    order: {
      id: String(order._id),
      status: order.status,
      confirmedAt: order.confirmedAt,
      readyAt: orderReadiness(order).readyAt,
      deliveryType: order.deliveryType,
      markerAssignment: markerView(order.deliveryMarker),
    },
  };
}

/**
 * BCK18: one execution of the history, for the Manager.
 *
 * Waiting times follow AI07: from the client submission to the end of the cooking (of the last
 * pizza, for the order). `queuedSeconds` is the part before the assembly started.
 */
export function toExecutionHistoryDto(order, workItemId) {
  const { execution } = workItemOf(order, workItemId);
  const completion = toCompletionDto(order, workItemId);
  const corrections = execution.corrections ?? [];
  return {
    ...completion,
    departures: execution.departures ?? [],
    departureReason: execution.reason ?? null,
    queuedSeconds: secondsBetween(order.confirmedAt, execution.startedAt),
    waitingSeconds: secondsBetween(order.confirmedAt, execution.cooking?.endedAt),
    order: {
      ...completion.order,
      waitingSeconds: secondsBetween(order.confirmedAt, orderReadiness(order).lastCookingEnd),
    },
    revision: corrections.length,
    corrections: corrections.map(correctionView),
  };
}
