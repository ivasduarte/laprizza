import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useGetKitchenConfigurationsActive } from '../../../api/generated/default/default';
import {
  useGetPreparationExecutions,
  useGetPreparationExecutionsExecutionId,
} from '../../../api/generated/orders/orders';
import { useCan } from '../../../shared/auth/use-can.js';
import { fieldProps, makeIdFor } from '../../../shared/forms/field-props.js';
import { useMenuText } from '../../../shared/i18n/use-menu-text.js';
import Pagination from '../../../shared/ui/entity/pagination.jsx';
import QueryState from '../../../shared/ui/entity/query-state.jsx';
import { useEntityParams } from '../../../shared/ui/entity/use-entity-params.js';
import FieldError from '../../../shared/ui/feedback/field-error.jsx';
import OperationalBanner from '../operational-banner.jsx';
import { formatDateTime } from '../order-format.js';
import { activitiesOf, delayOf } from '../progress/pizza-progress.js';
import ExecutionDetails from './execution-details.jsx';
import {
  EMPTY_FILTERS,
  HISTORY_STATUSES,
  historyPagination,
  historyQuery,
} from './execution-history.js';
import { useDuration } from './use-duration.js';
import '../../../shared/ui/entity/entity.css';

const idFor = makeIdFor('execution-history');

/** Duration of an activity, with its delay against the plan. */
function ActivityCell({ activity, resource }) {
  const { t } = useTranslation();
  const duration = useDuration();
  const { differences } = activity;
  if (!activity.endedAt || !differences) {
    return activity.startedAt
      ? t('orders.tracking.activityStatus.IN_PROGRESS')
      : '—';
  }
  const { kind, minutes } = delayOf(differences.endDelaySeconds);
  return (
    <>
      {duration(differences.actualDurationSeconds)}
      <div className="entity-hint">{resource}</div>
      <div className="entity-hint">
        {t(`orders.progress.delay.ended.${kind}`, { minutes })}
      </div>
    </>
  );
}

/**
 * BCK18: searchable history of the real preparations, for the Manager (executions:read). It is
 * read-only, except for the correction of a completed preparation in its detail.
 */
export default function ExecutionHistoryPage() {
  const { t, i18n } = useTranslation();
  const mt = useMenuText();
  const duration = useDuration();
  const canReadOrders = useCan('orders:read');
  const { id, view, close } = useEntityParams();
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [applied, setApplied] = useState({ filters: EMPTY_FILTERS, page: 1 });
  const { errors } = historyQuery(filters);
  const { params } = historyQuery(applied.filters, applied.page);

  const history = useGetPreparationExecutions(params, {
    query: { enabled: !id },
  });
  const detail = useGetPreparationExecutionsExecutionId(id ?? '', {
    query: { enabled: Boolean(id) },
  });
  const kitchen = useGetKitchenConfigurationsActive();
  const resources = (kitchen.data?.content?.operationalResources ?? []).map(
    (resource) => resource.id
  );
  const items = history.data?.items ?? [];
  const field = (name) => ({
    ...fieldProps(name, errors, idFor),
    value: filters[name],
    onChange: (event) =>
      setFilters((previous) => ({ ...previous, [name]: event.target.value })),
  });

  function search(event) {
    event.preventDefault();
    if (Object.keys(errors).length === 0) setApplied({ filters, page: 1 });
  }

  return (
    <div className="entity-page">
      <header className="entity-header">
        <h1>{t('orders.history.title')}</h1>
        <Link to="/pizza-queue">{t('nav.pizzaQueue')}</Link>
      </header>
      <OperationalBanner textKey="orders.history.operational" />

      {id ? (
        <QueryState
          query={detail}
          unavailableText={t('orders.history.unavailable')}
          unavailableAction={
            <button type="button" className="secondary small" onClick={close}>
              {t('orders.backToList')}
            </button>
          }
        >
          {detail.data && (
            <ExecutionDetails
              key={detail.data.id}
              execution={detail.data}
              kitchen={kitchen.data}
              onClose={close}
            />
          )}
        </QueryState>
      ) : (
        <>
          <form className="entity-search" onSubmit={search} noValidate>
            <div>
              <label htmlFor={idFor('from')}>{t('orders.history.from')}</label>
              <input type="datetime-local" step="1" {...field('from')} />
            </div>
            <div>
              <label htmlFor={idFor('to')}>{t('orders.history.to')}</label>
              <input type="datetime-local" step="1" {...field('to')} />
              <FieldError id={`${idFor('to')}-error`} error={errors.to} />
            </div>
            <div>
              <label htmlFor={idFor('orderId')}>{t('orders.orderId')}</label>
              <input type="text" maxLength={24} {...field('orderId')} />
              <FieldError
                id={`${idFor('orderId')}-error`}
                error={errors.orderId}
              />
            </div>
            <div>
              <label htmlFor={idFor('resourceId')}>
                {t('orders.history.resource')}
              </label>
              {/* Free text with suggestions: an old resource may not be in the active kitchen. */}
              <input
                type="text"
                maxLength={100}
                list={idFor('resources')}
                placeholder={t('orders.history.allResources')}
                {...field('resourceId')}
              />
              <datalist id={idFor('resources')}>
                {resources.map((resource) => (
                  <option key={resource} value={resource} />
                ))}
              </datalist>
            </div>
            <div>
              <label htmlFor={idFor('status')}>{t('orders.status')}</label>
              <select {...field('status')}>
                <option value="">{t('orders.internal.allStatuses')}</option>
                {HISTORY_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {t(`orders.pizzaStatus.${status}`)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <button type="submit">{t('orders.history.search')}</button>
            </div>
          </form>

          <QueryState
            query={history}
            isEmpty={items.length === 0}
            emptyText={t('orders.history.empty')}
          >
            <div className="entity-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">{t('orders.pizza')}</th>
                    <th scope="col">{t('orders.delivery')}</th>
                    <th scope="col">{t('orders.history.startedAt')}</th>
                    <th scope="col">{t('orders.status')}</th>
                    <th scope="col">{t('orders.history.waiting')}</th>
                    <th scope="col">{t('orders.tracking.stage.assembly')}</th>
                    <th scope="col">{t('orders.tracking.stage.cooking')}</th>
                    <th scope="col">
                      <span className="visually-hidden">
                        {t('orders.actions')}
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((entry) => {
                    const { assembly, cooking } = activitiesOf(entry);
                    const pizzaId = <code>{entry.workItemId}</code>;
                    return (
                      <tr key={entry.id}>
                        <td>
                          <strong>{mt(entry.item.pizza)}</strong> —{' '}
                          {mt(entry.item.size)}
                          <div>
                            {canReadOrders ? (
                              <Link
                                to={`/orders?${new URLSearchParams({ id: entry.order.id, pizza: entry.workItemId })}`}
                                aria-label={`${t('orders.history.openOrder')}: ${entry.workItemId}`}
                              >
                                {pizzaId}
                              </Link>
                            ) : (
                              pizzaId
                            )}
                          </div>
                        </td>
                        <td>
                          {entry.order.markerAssignment?.code ??
                            t('orders.nonTable')}
                        </td>
                        <td>
                          {formatDateTime(assembly.startedAt, i18n.language)}
                        </td>
                        <td>
                          {t(`orders.pizzaStatus.${entry.status}`)}
                          <div className="entity-hint">
                            {t('orders.orderId')}:{' '}
                            {t(`orders.orderStatus.${entry.order.status}`)}
                          </div>
                          {entry.revision > 0 && (
                            <span className="entity-badge">
                              {t('orders.history.corrected')}
                            </span>
                          )}
                        </td>
                        <td>{duration(entry.waitingSeconds)}</td>
                        <td>
                          <ActivityCell
                            activity={assembly}
                            resource={assembly.resource?.employeeId}
                          />
                        </td>
                        <td>
                          <ActivityCell
                            activity={cooking}
                            resource={
                              cooking.resource &&
                              t('orders.progress.slot', {
                                oven: cooking.resource.ovenId,
                                slot: cooking.resource.slot,
                              })
                            }
                          />
                        </td>
                        <td>
                          <button
                            type="button"
                            className="secondary small"
                            onClick={() => view(entry.id)}
                            aria-label={`${t('orders.view')}: ${entry.workItemId}`}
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
            {history.data && (
              <Pagination
                pagination={historyPagination(history.data, (page) =>
                  setApplied((previous) => ({ ...previous, page }))
                )}
                nounKey="orders.history.noun"
              />
            )}
          </QueryState>
        </>
      )}
    </div>
  );
}
