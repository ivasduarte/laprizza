import { getGetPizzaQueueQueryKey } from '../../api/generated/orders/orders';
import { api } from '../../shared/api/index.js';
import { QUEUE_STATUSES, queueStatusParam } from './order-views.js';
import { createFeedSync } from './pending-feed-sync.js';

const params = { status: queueStatusParam(QUEUE_STATUSES) };

/** The key of the generated client, so the actions on a pizza refresh this read too. */
export const pendingFeedKey = getGetPizzaQueueQueryKey(params);

/**
 * WEB10: unfinished pizzas by arrival (BCK12, `orders:queue:read`). Read-only. The failures are
 * explained where the feed is shown, not in a global message at every polling.
 */
export const pendingFeedApi = {
  read: (signal) =>
    api.get('/pizza-queue', { signal, feedback: 'silent', query: params }),
};

/** One for the application: every list of the feed shares its reads and its waits. */
export const pendingFeedSync = createFeedSync({ read: pendingFeedApi.read });
