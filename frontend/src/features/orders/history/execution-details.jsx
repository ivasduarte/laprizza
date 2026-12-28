import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useCan } from '../../../shared/auth/use-can.js';
import { useMenuText } from '../../../shared/i18n/use-menu-text.js';
import { formatDateTime } from '../order-format.js';
import { activitiesOf, delayOf } from '../progress/pizza-progress.js';
import CorrectionForm from './correction-form.jsx';
import { useDuration } from './use-duration.js';

function ActivityRow({ stage, activity }) {
  const { t, i18n } = useTranslation();
  const duration = useDuration();
  const { differences, resource } = activity;
  const time = (value) => formatDateTime(value, i18n.language);
  const delays = [
    ['started', differences?.startDelaySeconds],
    ['ended', differences?.endDelaySeconds],
  ].filter(([, seconds]) => Number.isFinite(seconds));

  return (
    <tr>
      <th scope="row">{t(`orders.tracking.stage.${stage}`)}</th>
      <td>
        {resource?.employeeId ??
          (resource
            ? t('orders.progress.slot', {
                oven: resource.ovenId,
                slot: resource.slot,
              })
            : '—')}
      </td>
      <td>
        {time(activity.startedAt)} – {time(activity.endedAt)}
      </td>
      <td>
        {duration(differences?.actualDurationSeconds)}
        {differences && (
          <div className="entity-hint">
            {t('orders.history.planned', {
              duration: duration(differences.plannedDurationSeconds),
            })}
          </div>
        )}
      </td>
      <td>
        {delays.length === 0 && '—'}
        {delays.map(([event, seconds]) => {
          const { kind, minutes } = delayOf(seconds);
          return (
            <div key={event}>
              {t(`orders.progress.delay.${event}.${kind}`, { minutes })}
            </div>
          );
        })}
        {(differences?.resources ?? []).map((departure) => (
          <div key={departure}>
            {t(`orders.tracking.departure.${departure}`)}
          </div>
        ))}
      </td>
    </tr>
  );
}

function Corrections({ corrections }) {
  const { t, i18n } = useTranslation();
  const time = (value) => formatDateTime(value, i18n.language);
  const text = (field, value) =>
    field.endsWith('At') ? time(value) : String(value);
  if (corrections.length === 0) {
    return <p className="entity-hint">{t('orders.history.noCorrections')}</p>;
  }
  return (
    <ol>
      {corrections.map(({ correctedAt, correctedBy, reason, changes }) => (
        <li key={correctedAt}>
          <strong>{reason}</strong>
          <div className="entity-hint">
            {t('orders.history.correctedBy', {
              time: time(correctedAt),
              user: correctedBy,
            })}
          </div>
          <div className="entity-table-scroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">{t('orders.history.field')}</th>
                  <th scope="col">{t('orders.history.previous')}</th>
                  <th scope="col">{t('orders.history.current')}</th>
                </tr>
              </thead>
              <tbody>
                {changes.map(({ field, from, to }) => (
                  <tr key={field}>
                    <th scope="row">{t(`orders.history.fields.${field}`)}</th>
                    <td>{text(field, from)}</td>
                    <td>{text(field, to)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </li>
      ))}
    </ol>
  );
}

/**
 * BCK18: one preparation of the history, its corrections and the form to add another.
 * @param {{execution: object, kitchen?: object, onClose: () => void}} props
 */
export default function ExecutionDetails({ execution, kitchen, onClose }) {
  const { t, i18n } = useTranslation();
  const mt = useMenuText();
  const duration = useDuration();
  const canCorrect = useCan('executions:correct');
  const canReadOrders = useCan('orders:read');
  const time = (value) => formatDateTime(value, i18n.language);
  const { item, order } = execution;
  const activities = activitiesOf(execution);
  const marker = order.markerAssignment;

  return (
    <>
      <section className="entity-card" aria-labelledby="execution-title">
        <h2 id="execution-title">
          {mt(item.pizza)} — {mt(item.size)}
        </h2>
        <dl className="entity-fields">
          <dt>{t('orders.queue.workItem')}</dt>
          <dd>
            <code>{execution.workItemId}</code>
          </dd>
          <dt>{t('orders.tracking.execution')}</dt>
          <dd>
            <code>{execution.id}</code>
          </dd>
          <dt>{t('orders.status')}</dt>
          <dd>{t(`orders.pizzaStatus.${execution.status}`)}</dd>
          <dt>{t('orders.history.completedAt')}</dt>
          <dd>{time(execution.completedAt)}</dd>
          <dt>{t('orders.history.waiting')}</dt>
          <dd>{duration(execution.waitingSeconds)}</dd>
          <dt>{t('orders.history.queued')}</dt>
          <dd>{duration(execution.queuedSeconds)}</dd>
          <dt>{t('orders.orderId')}</dt>
          <dd>
            <code>{order.id}</code> ({t(`orders.orderStatus.${order.status}`)})
          </dd>
          <dt>{t('orders.history.orderWaiting')}</dt>
          <dd>{duration(order.waitingSeconds)}</dd>
          <dt>{t('orders.marker')}</dt>
          <dd>
            {!marker && t('orders.nonTable')}
            {marker &&
              t(
                marker.releasedAt
                  ? 'orders.history.markerReleased'
                  : 'orders.history.markerAssigned',
                { marker: marker.code, time: time(marker.releasedAt) }
              )}
          </dd>
          {execution.departureReason && (
            <>
              <dt>{t('orders.history.departureReason')}</dt>
              <dd>{execution.departureReason}</dd>
            </>
          )}
        </dl>
        <div className="entity-table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">{t('orders.tracking.activity')}</th>
                <th scope="col">{t('orders.history.resource')}</th>
                <th scope="col">{t('orders.tracking.actual')}</th>
                <th scope="col">{t('orders.history.duration')}</th>
                <th scope="col">{t('orders.tracking.difference')}</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(activities).map(([stage, activity]) => (
                <ActivityRow key={stage} stage={stage} activity={activity} />
              ))}
            </tbody>
          </table>
        </div>
        <div className="entity-actions">
          <button type="button" className="secondary" onClick={onClose}>
            {t('orders.backToList')}
          </button>
          {canReadOrders && (
            <Link
              to={`/orders?${new URLSearchParams({ id: order.id, pizza: execution.workItemId })}`}
            >
              {t('orders.history.openOrder')}
            </Link>
          )}
        </div>
      </section>

      <section className="entity-card" aria-labelledby="corrections-title">
        <h2 id="corrections-title">{t('orders.history.corrections')}</h2>
        <Corrections corrections={execution.corrections} />
        {canCorrect && execution.status === 'COMPLETED' && (
          // A new revision starts from its own values.
          <CorrectionForm
            key={execution.revision}
            execution={execution}
            kitchen={kitchen}
          />
        )}
      </section>
    </>
  );
}
