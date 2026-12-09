import { MARKER_PATTERN } from './order-draft.js';

/** Order states of BCK12 (CONFIRMED is the accepted client submission). */
export const ORDER_STATUSES = Object.freeze([
  'CONFIRMED',
  'IN_PREPARATION',
  'READY',
  'SERVED',
  'CANCELLED',
]);

/** Pizza work-item states exposed by the preparation feed. */
export const QUEUE_STATUSES = Object.freeze(['QUEUED', 'IN_PROGRESS']);

/** Polling period of the preparation feed (read-only: polling never enqueues a pizza). */
export const QUEUE_REFRESH_MS = 10_000;

/**
 * Query of GET /orders from the filter inputs. An unknown status or a malformed marker is
 * reported instead of being sent (the API would answer 400).
 *
 * @returns {{ params: {status?: string, marker?: string}, errors: Record<string, {type: string}> }}
 */
export function orderListQuery({ status = '', marker = '' } = {}) {
  const params = {};
  const errors = {};
  if (status) {
    if (ORDER_STATUSES.includes(status)) params.status = status;
    else errors.status = { type: 'any.only' };
  }
  if (marker) {
    if (MARKER_PATTERN.test(marker)) params.marker = marker;
    else errors.marker = { type: 'markerInvalid' };
  }
  return { params, errors };
}

/** `status` parameter of GET /pizza-queue: known states only, in a stable order. */
export function queueStatusParam(selected) {
  const known = QUEUE_STATUSES.filter((status) => selected.includes(status));
  return known.length > 0 ? known.join(',') : QUEUE_STATUSES[0];
}

/** Pizza counts by work-item state, e.g. { QUEUED: 2, COMPLETED: 1 }. */
export function pizzaStatusCounts(order) {
  return (order?.pizzas ?? []).reduce((counts, pizza) => {
    counts[pizza.status] = (counts[pizza.status] ?? 0) + 1;
    return counts;
  }, {});
}

/** Most recent submission first; orders without a time go last. */
export function sortBySubmission(orders) {
  const time = (order) => {
    const value = Date.parse(
      order?.submission?.submittedAt ?? order?.confirmedAt ?? ''
    );
    return Number.isNaN(value) ? -Infinity : value;
  };
  return [...orders].sort((a, b) => time(b) - time(a));
}
