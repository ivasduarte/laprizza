import { useTranslation } from 'react-i18next';
import { normalizeError } from '../../shared/api/error-normalizer.js';
import { errorMessage } from '../../shared/api/error-text.js';
import EmptyState from '../../shared/ui/empty-state.jsx';
import Loading from '../../shared/ui/feedback/loading.jsx';
import '../../shared/ui/entity/entity.css';
import { formatDateTime } from './order-format.js';
import { FeedStatus, FeedView } from './pending-feed.js';
import ResyncButton from './resync-button.jsx';

/**
 * WEB10: what the pending-order feed can show. After a failed refresh the last pizzas stay below
 * the error, with the time they were read: old data is never shown as the current state. Without a
 * session or permission they do not.
 *
 * @param {{feed: ReturnType<typeof import('./use-pending-feed.js').usePendingFeed>,
 *   isEmpty: boolean, emptyText: string, showResync?: boolean, children: any}} props - `isEmpty`: none of the pizzas of
 *   the feed belongs in this list. `showResync`: false when the list has its own button.
 */
export default function PendingFeedState({
  feed,
  isEmpty,
  emptyText,
  showResync = true,
  children,
}) {
  const { t, i18n } = useTranslation();
  if (feed.view === FeedView.LOADING) {
    return feed.status === FeedStatus.OFFLINE ? (
      <p className="message message-warning" role="status">
        {t('orders.feed.offline')}
      </p>
    ) : (
      <Loading />
    );
  }
  const cachedNote = Boolean(feed.lastSyncAt) && !feed.isCurrent && (
    <p
      className="message message-warning"
      role="status"
      data-testid="feed-cached"
    >
      {t('orders.feed.cached', {
        time: formatDateTime(feed.lastSyncAt, i18n.language),
      })}
    </p>
  );
  if (feed.view === FeedView.READY) {
    return (
      <>
        {cachedNote}
        {isEmpty ? <EmptyState seed="empty" text={emptyText} /> : children}
      </>
    );
  }
  const text = {
    [FeedView.FORBIDDEN]: () => t('orders.feed.forbidden'),
    [FeedView.SESSION_EXPIRED]: () => t('orders.feed.sessionExpired'),
    [FeedView.FAILED]: () => errorMessage(t, normalizeError(feed.error)),
  }[feed.view]();
  return (
    <>
      <div
        className="message message-error entity-actions"
        role="alert"
        data-testid={`feed-${feed.view}`}
      >
        <span>{text}</span>
        {showResync && <ResyncButton feed={feed} />}
      </div>
      {cachedNote}
      {!isEmpty && children}
    </>
  );
}
