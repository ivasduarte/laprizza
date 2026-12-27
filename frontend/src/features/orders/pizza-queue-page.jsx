import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useGetPizzaQueue } from '../../api/generated/orders/orders';
import {
  useGetPreparationPlans,
  useGetPreparationPlansId,
} from '../../api/generated/preparation-plans/preparation-plans';
import { invalidateResource } from '../../shared/api/invalidate.js';
import { useCan } from '../../shared/auth/use-can.js';
import { feedbackStore } from '../../shared/feedback/feedback-store.js';
import QueryState from '../../shared/ui/entity/query-state.jsx';
import { useMenuText } from '../../shared/i18n/use-menu-text.js';
import { formatDateTime } from './order-format.js';
import OperationalBanner from './operational-banner.jsx';
import StartPizzaDialog from './start-pizza-dialog.jsx';
import { plannedEmployees } from './start-pizza.js';
import {
  QUEUE_REFRESH_MS,
  QUEUE_STATUSES,
  queueStatusParam,
} from './order-views.js';
import '../../shared/ui/entity/entity.css';

/**
 * WEB08: the authoritative pizza preparation feed (BCK12), one row per pizza by acceptance
 * sequence (arrival). The AI plan decides the processing order. No customer data.
 * BCK16: staff start a waiting pizza of the Active plan here; reading the queue never does.
 */
export default function PizzaQueuePage() {
  const { t, i18n } = useTranslation();
  const mt = useMenuText();
  const canReadOrders = useCan('orders:read');
  const canStart = useCan('preparations:start');
  const queryClient = useQueryClient();
  const titleRef = useRef(null);
  const [starting, setStarting] = useState(null);
  const [statuses, setStatuses] = useState(['QUEUED', 'IN_PROGRESS']);
  const queue = useGetPizzaQueue(
    { status: queueStatusParam(statuses) },
    { query: { refetchInterval: QUEUE_REFRESH_MS } }
  );
  const rows = queue.data ?? [];

  const activePlans = useGetPreparationPlans(
    { status: 'ACTIVE' },
    { query: { enabled: canStart, refetchInterval: QUEUE_REFRESH_MS } }
  );
  const activePlanId = activePlans.data?.find((plan) => plan.active)?.id;
  const activePlan = useGetPreparationPlansId(activePlanId ?? '', {
    query: { enabled: canStart && Boolean(activePlanId) },
  });
  const planned = plannedEmployees(activePlan.data);
  // Without the plan (loading or failed) the action stays available: the API decides.
  const outsidePlan = (row) =>
    activePlans.isSuccess &&
    (!activePlanId || (activePlan.isSuccess && !planned.has(row.workItemId)));

  const refresh = () =>
    invalidateResource(
      queryClient,
      '/pizza-queue',
      '/orders',
      '/stock',
      '/preparation-plans'
    );

  function onStarted() {
    refresh();
    feedbackStore.notify({
      type: 'success',
      messageKey: 'orders.start.started',
    });
    // The button that opened the dialog is about to disappear.
    titleRef.current?.focus({ preventScroll: true });
  }

  const toggle = (status, checked) =>
    setStatuses((previous) =>
      checked
        ? [...new Set([...previous, status])]
        : previous.filter((existing) => existing !== status)
    );

  return (
    <div className="entity-page">
      <header className="entity-header">
        <h1 ref={titleRef} tabIndex={-1}>
          {t('orders.queue.title')}
        </h1>
        {canReadOrders && <Link to="/orders">{t('nav.orders')}</Link>}
      </header>
      <OperationalBanner textKey="orders.queue.operational" />

      <fieldset className="entity-search">
        <legend>{t('orders.status')}</legend>
        {QUEUE_STATUSES.map((status) => (
          <label key={status}>
            <input
              type="checkbox"
              checked={statuses.includes(status)}
              onChange={(event) => toggle(status, event.target.checked)}
            />{' '}
            {t(`orders.pizzaStatus.${status}`)}
          </label>
        ))}
      </fieldset>
      <p className="entity-hint" role="status">
        {t('orders.queue.refreshed', {
          time: queue.dataUpdatedAt
            ? formatDateTime(queue.dataUpdatedAt, i18n.language)
            : '—',
        })}
      </p>

      <QueryState
        query={queue}
        isEmpty={rows.length === 0}
        emptyText={t('orders.queue.empty')}
      >
        <div className="entity-table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">{t('orders.queue.sequence')}</th>
                <th scope="col">{t('orders.queue.workItem')}</th>
                <th scope="col">{t('orders.orderId')}</th>
                <th scope="col">{t('orders.delivery')}</th>
                <th scope="col">{t('orders.pizza')}</th>
                <th scope="col">{t('orders.queue.enqueuedAt')}</th>
                <th scope="col">{t('orders.status')}</th>
                {canStart && <th scope="col">{t('orders.start.action')}</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.workItemId}>
                  <td>{row.acceptanceSeq}</td>
                  <td>
                    <code>{row.workItemId}</code>
                  </td>
                  <td>
                    {canReadOrders ? (
                      <Link
                        to={`/orders?id=${encodeURIComponent(row.order?.id)}`}
                      >
                        <code>{row.order?.id}</code>
                      </Link>
                    ) : (
                      <code>{row.order?.id}</code>
                    )}
                  </td>
                  <td>{row.order?.deliveryMarker ?? t('orders.nonTable')}</td>
                  <td>
                    <strong>{mt(row.item?.pizza?.name)}</strong> —{' '}
                    {mt(row.item?.size?.name)}{' '}
                    <span className="entity-badge">
                      {row.item?.kind === 'PERSONALIZED'
                        ? t('orders.personalized')
                        : t('orders.predefined')}
                    </span>
                    <div className="entity-hint">
                      {(row.item?.components ?? [])
                        .map((c) => mt(c.name))
                        .join(', ')}
                    </div>
                    {row.item?.allergens?.length > 0 && (
                      <div>
                        {t('orders.allergens')}:{' '}
                        {row.item.allergens.map((a) => mt(a.name)).join(', ')}
                      </div>
                    )}
                  </td>
                  <td>{formatDateTime(row.enqueuedAt, i18n.language)}</td>
                  <td>
                    {t(`orders.pizzaStatus.${row.status}`, {
                      defaultValue: row.status,
                    })}
                  </td>
                  {canStart && (
                    <td>
                      {row.status !== 'QUEUED' ? (
                        '—'
                      ) : outsidePlan(row) ? (
                        <span className="entity-hint">
                          {t('orders.start.outsidePlan')}
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="small"
                          aria-haspopup="dialog"
                          aria-label={t('orders.start.openFor', {
                            sequence: row.acceptanceSeq,
                            pizza: mt(row.item?.pizza?.name),
                          })}
                          onClick={() => setStarting(row)}
                        >
                          {t('orders.start.open')}
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </QueryState>

      {starting && (
        <StartPizzaDialog
          key={starting.workItemId}
          row={starting}
          plannedEmployeeId={planned.get(starting.workItemId)}
          onStarted={onStarted}
          onRefused={refresh}
          onClose={() => setStarting(null)}
        />
      )}
    </div>
  );
}
