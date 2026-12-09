import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  useGetOrdersId,
  useGetOrdersMine,
} from '../../api/generated/orders/orders';
import { useSession } from '../../shared/auth/use-session.js';
import QueryState from '../../shared/ui/entity/query-state.jsx';
import { useEntityParams } from '../../shared/ui/entity/use-entity-params.js';
import { formatPrice } from '../products/use-product-references.js';
import { guestOrderTokens } from './guest-order-tokens.js';
import { formatDateTime } from './order-format.js';
import OrderSummary from './order-summary.jsx';
import { sortBySubmission } from './order-views.js';
import '../../shared/ui/entity/entity.css';

/** Status refresh of an open order (its pizzas move through the kitchen). */
const DETAIL_REFRESH_MS = 15_000;

/**
 * WEB08/AA08: a client follows their own orders. Accounts list GET /orders/mine; a Guest only
 * reaches the orders submitted in this browser tab, with the order token (X-Order-Token).
 * The delivery marker is never used to find an order.
 */
export default function MyOrdersPage() {
  const { t, i18n } = useTranslation();
  const { status } = useSession();
  const authenticated = status === 'authenticated';
  const { id, view, close } = useEntityParams();

  const mine = useGetOrdersMine({ query: { enabled: authenticated } });
  const token = id ? guestOrderTokens.get(id) : null;
  const detail = useGetOrdersId(id ?? '', {
    query: { enabled: Boolean(id), refetchInterval: DETAIL_REFRESH_MS },
    request: token ? { headers: { 'X-Order-Token': token } } : undefined,
  });

  const accountOrders = authenticated ? sortBySubmission(mine.data ?? []) : [];
  const accountIds = new Set(accountOrders.map((order) => order.id));
  const guestEntries = guestOrderTokens
    .list()
    .filter((entry) => !accountIds.has(entry.orderId));

  const viewButton = (orderId) => (
    <button
      type="button"
      className="secondary small"
      onClick={() => view(orderId)}
      aria-label={`${t('orders.view')}: ${orderId}`}
    >
      {t('orders.view')}
    </button>
  );

  return (
    <div className="entity-page">
      <header className="entity-header">
        <h1>{t('orders.mineTitle')}</h1>
        <Link to="/order">{t('orders.ack.newOrder')}</Link>
      </header>

      {id ? (
        <QueryState
          query={detail}
          unavailableText={t('orders.unavailable')}
          unavailableAction={
            <button type="button" className="secondary small" onClick={close}>
              {t('orders.backToList')}
            </button>
          }
        >
          {detail.data && (
            <section className="entity-card" aria-label={t('orders.orderId')}>
              <OrderSummary order={detail.data} />
              <div className="entity-actions">
                <button type="button" className="secondary" onClick={close}>
                  {t('orders.backToList')}
                </button>
              </div>
            </section>
          )}
        </QueryState>
      ) : (
        <>
          {authenticated && (
            <QueryState
              query={mine}
              isEmpty={accountOrders.length === 0}
              emptyText={t('orders.mineEmpty')}
            >
              <div className="entity-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">{t('orders.orderId')}</th>
                      <th scope="col">{t('orders.submission')}</th>
                      <th scope="col">{t('orders.delivery')}</th>
                      <th scope="col">{t('orders.status')}</th>
                      <th scope="col">{t('orders.total')}</th>
                      <th scope="col">
                        <span className="visually-hidden">
                          {t('orders.actions')}
                        </span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {accountOrders.map((order) => (
                      <tr key={order.id}>
                        <td>
                          <code>{order.id}</code>
                        </td>
                        <td>
                          {formatDateTime(
                            order.submission?.submittedAt,
                            i18n.language
                          )}
                        </td>
                        <td>{order.deliveryMarker ?? t('orders.nonTable')}</td>
                        <td>
                          {t(`orders.orderStatus.${order.status}`, {
                            defaultValue: order.status,
                          })}
                        </td>
                        <td>{formatPrice(order.total, i18n.language)}</td>
                        <td>{viewButton(order.id)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </QueryState>
          )}

          {guestEntries.length > 0 && (
            <section aria-labelledby="guest-orders-title">
              <h2 id="guest-orders-title">{t('orders.guestOrdersTitle')}</h2>
              <p className="entity-hint">{t('orders.ack.guestHint')}</p>
              <ul>
                {guestEntries.map((entry) => (
                  <li key={entry.orderId}>
                    <code>{entry.orderId}</code> —{' '}
                    {formatDateTime(entry.submittedAt, i18n.language)}{' '}
                    {viewButton(entry.orderId)}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {!authenticated && guestEntries.length === 0 && (
            <p className="message" role="status">
              {t('orders.guestNoOrders')}
            </p>
          )}
        </>
      )}
    </div>
  );
}
