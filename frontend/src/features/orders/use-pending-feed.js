import { useQuery } from '@tanstack/react-query';
import { useCan } from '../../shared/auth/use-can.js';
import { pendingFeedKey, pendingFeedSync } from './pending-feed-api.js';
import {
  FEED_LIMIT,
  FeedStatus,
  FeedView,
  feedView,
  isRetryable,
} from './pending-feed.js';
import { useFeedStatus } from './use-feed-status.js';

const NO_PIZZAS = [];

/** The browser is back (tab visible again, network back): read at once, unless it was refused. */
const readOnReturn = ({ state }) => !state.error || isRetryable(state.error);

/**
 * WEB10: the pending-order feed, read every 10 s and with a growing wait after failures
 * (ADR-0071). Several components can use it: they share one request. Without the permission
 * nothing is requested. Nothing is read either while the tab is hidden (`refetchIntervalInBackground`
 * is false by default).
 *
 * @returns {{view: string, isHidden: boolean, status: string|null, lastSyncAt: number|null,
 *   isCurrent: boolean, pizzas: object[], isTruncated: boolean, error: Error|null,
 *   canResync: boolean, resync: () => Promise<unknown>}} `view`: a value of FeedView; `status`:
 *   a value of FeedStatus, null before the first answer; `isCurrent`: only then do the pizzas
 *   describe the kitchen as it is now; `pizzas`:
 *   empty when the user may no longer see them, even if they were read before; `isTruncated`: the
 *   queue does not fit in one answer.
 */
export function usePendingFeed() {
  const canRead = useCan('orders:queue:read');
  const query = useQuery({
    queryKey: pendingFeedKey,
    queryFn: ({ client, signal }) =>
      pendingFeedSync.read(client.getQueryData(pendingFeedKey), signal),
    enabled: canRead,
    // Each attempt is a read of its own, so the wait survives in the interval.
    retry: false,
    refetchInterval: ({ state }) => pendingFeedSync.nextReadMs(state.error),
    refetchOnWindowFocus: readOnReturn,
    refetchOnReconnect: readOnReturn,
  });
  // Without pizzas yet, a new attempt clears the error of the query: keep it until an answer.
  const error =
    query.isPending && query.errorUpdateCount > 0
      ? (query.error ?? pendingFeedSync.lastError())
      : query.error;
  const view = feedView({ canRead, error, pizzas: query.data });
  const hidden =
    view === FeedView.FORBIDDEN || view === FeedView.SESSION_EXPIRED;
  const pizzas = (!hidden && query.data) || NO_PIZZAS;
  const lastSyncAt = (!hidden && query.dataUpdatedAt) || null;
  const status = useFeedStatus({ lastSyncAt, error });
  return {
    view,
    isHidden: hidden,
    status,
    lastSyncAt,
    isCurrent: view === FeedView.READY && status === FeedStatus.LIVE,
    pizzas,
    isTruncated: pizzas.length >= FEED_LIMIT,
    error,
    canResync: canRead && view !== FeedView.SESSION_EXPIRED,
    // A read already on its way is the answer: it is not repeated.
    resync: () => query.refetch({ cancelRefetch: false }),
  };
}
