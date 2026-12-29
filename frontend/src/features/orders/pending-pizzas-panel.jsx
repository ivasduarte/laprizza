import { useTranslation } from 'react-i18next';
import { useMenuText } from '../../shared/i18n/use-menu-text.js';
import { formatDateTime } from './order-format.js';
import PendingFeedState from './pending-feed-state.jsx';
import ResyncButton from './resync-button.jsx';
import { usePendingFeed } from './use-pending-feed.js';
import './pending-pizzas-panel.css';

/**
 * WEB10: the pizzas still to start, by arrival, next to the 3D kitchen. Read-only: a new pizza is
 * only played when a plan includes it.
 */
export default function PendingPizzasPanel() {
  const { t, i18n } = useTranslation();
  const mt = useMenuText();
  const feed = usePendingFeed();
  const waiting = feed.pizzas.filter(({ status }) => status === 'QUEUED');

  return (
    <section
      className="pending-pizzas"
      aria-labelledby="pending-pizzas-title"
      data-testid="pending-pizzas"
    >
      <div className="pending-pizzas-header">
        <h2 id="pending-pizzas-title">{t('orders.feed.title')}</h2>
        <ResyncButton feed={feed} />
      </div>
      <p className="entity-hint">{t('orders.feed.hint')}</p>
      {feed.isTruncated && (
        <p className="message message-warning" role="status">
          {t('orders.feed.truncated')}
        </p>
      )}
      <PendingFeedState
        feed={feed}
        showResync={false}
        isEmpty={waiting.length === 0}
        emptyText={t('orders.feed.empty')}
      >
        <div className="entity-table-scroll pending-pizzas-list">
          <table>
            <thead>
              <tr>
                <th scope="col">{t('orders.queue.sequence')}</th>
                <th scope="col">{t('orders.pizza')}</th>
                <th scope="col">{t('orders.delivery')}</th>
                <th scope="col">{t('orders.queue.enqueuedAt')}</th>
              </tr>
            </thead>
            <tbody>
              {waiting.map((row) => (
                <tr key={row.workItemId}>
                  <td>{row.acceptanceSeq}</td>
                  <td>
                    <strong>{mt(row.item?.pizza?.name)}</strong> —{' '}
                    {mt(row.item?.size?.name)}
                    <div className="entity-hint">
                      <code>{row.workItemId}</code>
                    </div>
                  </td>
                  <td>{row.order?.deliveryMarker ?? t('orders.nonTable')}</td>
                  <td>{formatDateTime(row.enqueuedAt, i18n.language)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PendingFeedState>
    </section>
  );
}
