import { useState } from 'react';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import {
  getGetPizzaQueueWorkItemIdExecutionQueryKey,
  getGetPizzaQueueWorkItemIdExecutionQueryOptions,
} from '../../../api/generated/orders/orders';
import { invalidateResource } from '../../../shared/api/invalidate.js';
import { feedbackStore } from '../../../shared/feedback/feedback-store.js';
import { newIdempotencyKey } from '../order-draft.js';
import { QUEUE_REFRESH_MS } from '../order-views.js';
import { createTransitionKeys, nextTransition } from './pizza-progress.js';

/** Read until the pizza is completed: after that its execution does not change here. */
export const executionQuery = (workItemId) =>
  getGetPizzaQueueWorkItemIdExecutionQueryOptions(workItemId, {
    query: {
      refetchInterval: ({ state }) =>
        state.data && !nextTransition(state.data) ? false : QUEUE_REFRESH_MS,
    },
  });

/**
 * BCK17: progress of the started pizzas of the queue.
 *
 * @param {object[]} rows - Rows of GET /pizza-queue.
 * @param {{enabled?: boolean}} [options] - Without the permission nothing is read.
 * @returns {{executions: Map<string, object|undefined>, failed: Set<string>,
 *   keyOf: (target: object) => string,
 *   onRecorded: (execution: object, transition: string) => void, readAgain: () => void}}
 *   The maps are by work item id.
 */
export function usePizzaProgress(rows, { enabled = true } = {}) {
  const queryClient = useQueryClient();
  const [keyOf] = useState(() => createTransitionKeys(newIdempotencyKey));
  const ids = enabled
    ? rows
        .filter(({ status }) => status === 'IN_PROGRESS')
        .map(({ workItemId }) => workItemId)
    : [];
  const queries = useQueries({ queries: ids.map(executionQuery) });

  /** A refusal or a lost answer means that the screen may be out of date. */
  const readAgain = () =>
    invalidateResource(
      queryClient,
      '/pizza-queue',
      '/preparation-plans',
      '/orders', // BCK18: the last pizza makes its order ready
      '/preparation-executions'
    );

  function onRecorded(execution, transition) {
    queryClient.setQueryData(
      getGetPizzaQueueWorkItemIdExecutionQueryKey(execution.workItemId),
      execution
    );
    readAgain();
    feedbackStore.notify({
      type: 'success',
      messageKey: `orders.progress.recorded.${transition}`,
    });
  }

  return {
    executions: new Map(ids.map((id, index) => [id, queries[index].data])),
    failed: new Set(ids.filter((_, index) => queries[index].isError)),
    keyOf,
    onRecorded,
    readAgain,
  };
}
