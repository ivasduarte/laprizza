import { DomainError } from '../domain-error.js';
import { deriveOrderStatus, OrderStatus, WorkItemStatus } from '../orders/order.domain.js';
import { activitiesOf, ActivityStatus, ProgressErrorCode } from './activity-progress.domain.js';

export const CompletionErrorCode = Object.freeze({
  PIZZA_ALREADY_COMPLETED: 'PIZZA_ALREADY_COMPLETED',
  EXECUTION_NOT_RECORDED: 'EXECUTION_NOT_RECORDED',
  ACTIVITIES_NOT_FINISHED: 'ACTIVITIES_NOT_FINISHED',
  ORDER_NOT_IN_PREPARATION: 'ORDER_NOT_IN_PREPARATION',
});

/** Mandatory activities that have not ended, in order. */
const pendingStagesOf = (execution) =>
  activitiesOf(execution)
    .filter(({ status }) => status !== ActivityStatus.COMPLETED)
    .map(({ stage }) => stage);

/**
 * BCK18: completes a pizza (pizza-ready) and derives the state of its order. Pure: nothing is
 * stored and the order is not changed.
 *
 * @param {object} input
 * @param {{status: string, workItems: object[]}} input.order
 * @param {string} input.workItemId - A pizza of the order.
 * @param {Date} input.completedAt - Server clock.
 * @param {string} input.completedBy - Authenticated user.
 * @returns {{record: {completedAt: Date, completedBy: string}, orderStatus: string}}
 *   `orderStatus` is READY only when this was the last unfinished pizza of the order.
 * @throws {DomainError} with a code of CompletionErrorCode or ProgressErrorCode.
 */
export function completePizza({ order, workItemId, completedAt, completedBy }) {
  // Wiring mistakes, not business refusals: fail loudly.
  if (!completedBy) throw new Error('A completion needs its responsible user.');
  if (!(completedAt instanceof Date) || Number.isNaN(completedAt.getTime())) {
    throw new Error('completedAt must be a valid date.');
  }

  const { status, execution } = order.workItems.find(({ id }) => id === workItemId);
  if (!execution && status !== WorkItemStatus.QUEUED) {
    throw new DomainError(
      'The pizza was started without an execution record, so it cannot be completed.',
      CompletionErrorCode.EXECUTION_NOT_RECORDED,
    );
  }
  if (!execution) {
    throw new DomainError('The pizza has not been started.', ProgressErrorCode.PIZZA_NOT_STARTED);
  }
  if (status === WorkItemStatus.COMPLETED) {
    throw new DomainError(
      'The pizza is already completed.',
      CompletionErrorCode.PIZZA_ALREADY_COMPLETED,
    );
  }
  if (order.status !== OrderStatus.IN_PREPARATION) {
    throw new DomainError(
      `A pizza of a ${order.status} order cannot be completed.`,
      CompletionErrorCode.ORDER_NOT_IN_PREPARATION,
    );
  }
  const pendingStages = pendingStagesOf(execution);
  if (pendingStages.length > 0) {
    const error = new DomainError(
      'Every mandatory activity must end before the pizza is completed.',
      CompletionErrorCode.ACTIVITIES_NOT_FINISHED,
    );
    error.pendingStages = pendingStages;
    throw error;
  }
  if (completedAt.getTime() < new Date(execution.cooking.endedAt).getTime()) {
    throw new DomainError(
      'A pizza cannot be completed before its cooking ends.',
      ProgressErrorCode.INVALID_CHRONOLOGY,
    );
  }

  return Object.freeze({
    record: Object.freeze({
      completedAt: new Date(completedAt),
      completedBy: String(completedBy),
    }),
    orderStatus: deriveOrderStatus({
      status: order.status,
      workItems: order.workItems.map((item) =>
        item.id === workItemId ? { ...item, status: WorkItemStatus.COMPLETED } : item,
      ),
    }),
  });
}
