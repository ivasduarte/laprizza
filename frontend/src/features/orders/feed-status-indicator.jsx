import { useTranslation } from 'react-i18next';
import '../../shared/ui/entity/entity.css';
import { formatDateTime } from './order-format.js';
import { FeedStatus } from './pending-feed.js';
import { usePendingFeed } from './use-pending-feed.js';
import './pending-pizzas-panel.css';

const BADGE = {
  [FeedStatus.LIVE]: 'is-active',
  [FeedStatus.RECONNECTING]: 'is-low',
  [FeedStatus.STALE]: 'is-low',
  [FeedStatus.OFFLINE]: 'is-out',
};

/**
 * WEB10: connection of the 3D page with the pizza queue, and the time of the last successful read.
 * Only the status is announced by screen readers: the time changes at every read.
 */
export default function FeedStatusIndicator() {
  const { t, i18n } = useTranslation();
  const feed = usePendingFeed();
  if (feed.isHidden) return null; // the list says why
  return (
    <p className="feed-status" data-testid="feed-status">
      {t('orders.feed.connection')}:{' '}
      <span role="status">
        <span className={`entity-badge ${BADGE[feed.status] ?? 'is-inactive'}`}>
          {t(`orders.feed.status.${feed.status ?? 'connecting'}`)}
        </span>
      </span>{' '}
      <span className="entity-hint">
        {feed.lastSyncAt
          ? t('orders.feed.lastSync', {
              time: formatDateTime(feed.lastSyncAt, i18n.language),
            })
          : t('orders.feed.neverSynced')}
      </span>
    </p>
  );
}
