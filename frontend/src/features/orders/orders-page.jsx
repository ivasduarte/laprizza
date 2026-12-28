import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import {
  useGetOrders,
  useGetOrdersId,
} from '../../api/generated/orders/orders';
import FieldError from '../../shared/ui/feedback/field-error.jsx';
import QueryState from '../../shared/ui/entity/query-state.jsx';
import { useEntityParams } from '../../shared/ui/entity/use-entity-params.js';
import { formatPrice } from '../products/use-product-references.js';
import { formatDateTime } from './order-format.js';
import OrderSummary from './order-summary.jsx';
import OperationalBanner from './operational-banner.jsx';
import PizzaTracking from './tracking/pizza-tracking.jsx';
import {
  ORDER_STATUSES,
  QUEUE_REFRESH_MS,
  orderListQuery,
  pizzaStatusCounts,
  sortBySubmission,
} from './order-views.js';
import '../../shared/ui/entity/entity.css';

/**
 * WEB08: internal order view for Restaurant Staff and Managers (orders:read). Read-only: the
 * client submission already confirmed each order. The detail links each pizza to its plan,
 * execution history and 3D viewer; the preparation is recorded in the pizza queue.
 */
export default function OrdersPage() {
  const { t, i18n } = useTranslation();
  const { id, view } = useEntityParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const close = () => setSearchParams({});
  const [filters, setFilters] = useState({ status: '', marker: '' });
  const [applied, setApplied] = useState({ status: '', marker: '' });
  const { params, errors } = orderListQuery(applied);
  const filterErrors = orderListQuery(filters).errors;

  const list = useGetOrders(params, {
    query: { enabled: !id && Object.keys(errors).length === 0 },
  });
  const detail = useGetOrdersId(id ?? '', {
    query: { enabled: Boolean(id), refetchInterval: QUEUE_REFRESH_MS },
  });
  const orders = sortBySubmission(list.data ?? []);

  function search(event) {
    event.preventDefault();
    if (Object.keys(filterErrors).length > 0) return;
    setApplied(filters);
  }

  return (
    <div className="entity-page">
      <header className="entity-header">
        <h1>{t('orders.internal.title')}</h1>
        <Link to="/pizza-queue">{t('nav.pizzaQueue')}</Link>
      </header>
      <OperationalBanner />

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
            <>
              <section className="entity-card" aria-label={t('orders.orderId')}>
                <OrderSummary order={detail.data} />
                <div className="entity-actions">
                  <button type="button" className="secondary" onClick={close}>
                    {t('orders.backToList')}
                  </button>
                </div>
              </section>
              <PizzaTracking
                order={detail.data}
                pizzaId={searchParams.get('pizza')}
              />
            </>
          )}
        </QueryState>
      ) : (
        <>
          <form className="entity-search" onSubmit={search} noValidate>
            <div>
              <label htmlFor="orders-filter-status">{t('orders.status')}</label>
              <select
                id="orders-filter-status"
                value={filters.status}
                onChange={(event) =>
                  setFilters((previous) => ({
                    ...previous,
                    status: event.target.value,
                  }))
                }
              >
                <option value="">{t('orders.internal.allStatuses')}</option>
                {ORDER_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {t(`orders.orderStatus.${status}`)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="orders-filter-marker">{t('orders.marker')}</label>
              <input
                id="orders-filter-marker"
                type="text"
                maxLength={3}
                placeholder="M07"
                value={filters.marker}
                aria-invalid={filterErrors.marker ? 'true' : undefined}
                aria-describedby={
                  filterErrors.marker ? 'orders-filter-marker-error' : undefined
                }
                onChange={(event) =>
                  setFilters((previous) => ({
                    ...previous,
                    marker: event.target.value,
                  }))
                }
              />
              <FieldError
                id="orders-filter-marker-error"
                error={filterErrors.marker}
              />
            </div>
            <div>
              <button type="submit">{t('orders.internal.search')}</button>
            </div>
          </form>

          <QueryState
            query={list}
            isEmpty={orders.length === 0}
            emptyText={t('orders.internal.empty')}
          >
            <div className="entity-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">{t('orders.orderId')}</th>
                    <th scope="col">{t('orders.submission')}</th>
                    <th scope="col">{t('orders.delivery')}</th>
                    <th scope="col">{t('orders.status')}</th>
                    <th scope="col">{t('orders.pizzas')}</th>
                    <th scope="col">{t('orders.total')}</th>
                    <th scope="col">
                      <span className="visually-hidden">
                        {t('orders.actions')}
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => {
                    const counts = pizzaStatusCounts(order);
                    return (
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
                        <td>
                          {Object.entries(counts)
                            .map(
                              ([status, count]) =>
                                `${count} ${t(`orders.pizzaStatus.${status}`, {
                                  defaultValue: status,
                                })}`
                            )
                            .join(', ')}
                        </td>
                        <td>{formatPrice(order.total, i18n.language)}</td>
                        <td>
                          <button
                            type="button"
                            className="secondary small"
                            onClick={() => view(order.id)}
                            aria-label={`${t('orders.view')}: ${order.id}`}
                          >
                            {t('orders.view')}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </QueryState>
        </>
      )}
    </div>
  );
}
