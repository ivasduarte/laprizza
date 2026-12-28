import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  useGetPreparationPlans,
  useGetPreparationPlansId,
} from '../../../api/generated/preparation-plans/preparation-plans';
import { useCan } from '../../../shared/auth/use-can.js';
import { useMenuText } from '../../../shared/i18n/use-menu-text.js';
import QueryState from '../../../shared/ui/entity/query-state.jsx';
import { formatDateTime } from '../order-format.js';
import { QUEUE_REFRESH_MS } from '../order-views.js';
import { delayOf } from '../progress/pizza-progress.js';
import { executionQuery } from '../progress/use-pizza-progress.js';
import {
  isPizzaInPlan,
  selectedPizza,
  trackingRows,
} from './pizza-tracking.js';

function ActivityRow({ row }) {
  const { t, i18n } = useTranslation();
  const time = (value) => formatDateTime(value, i18n.language);
  const resourceText = (resource) =>
    resource?.employeeId ??
    (resource?.ovenId
      ? t('orders.progress.slot', {
          oven: resource.ovenId,
          slot: resource.slot,
        })
      : null);
  const interval = (start, end, resource) => (
    <>
      {time(start)} – {end ? time(end) : '…'}
      {resourceText(resource) && (
        <div className="entity-hint">{resourceText(resource)}</div>
      )}
    </>
  );
  const delays = [
    ['started', row.startDelay],
    ['ended', row.endDelay],
  ].filter(([, seconds]) => seconds !== null);

  return (
    <tr>
      <th scope="row">{t(`orders.tracking.stage.${row.stage}`)}</th>
      <td>
        {row.status ? t(`orders.tracking.activityStatus.${row.status}`) : '—'}
      </td>
      <td>{row.planVersion ?? '—'}</td>
      <td>
        {row.planned
          ? interval(row.planned.start, row.planned.end, row.planned.resource)
          : '—'}
      </td>
      <td>
        {row.startedAt
          ? interval(row.startedAt, row.endedAt, row.resource)
          : '—'}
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
        {row.departures.map((departure) => (
          <div key={departure}>
            {t(`orders.tracking.departure.${departure}`, {
              defaultValue: departure,
            })}
          </div>
        ))}
      </td>
    </tr>
  );
}

/** Plan, execution history and viewer link of one pizza. */
function PizzaDetails({ pizza }) {
  const { t } = useTranslation();
  const canReadPlans = useCan('plans:read');
  const canReadExecution = useCan('orders:queue:read');
  const canView = useCan('kitchen:read');
  const started = pizza.status !== 'QUEUED';

  const execution = useQuery({
    ...executionQuery(pizza.id),
    enabled: started && canReadExecution,
  });
  const plans = useGetPreparationPlans(
    { status: 'ACTIVE' },
    { query: { enabled: canReadPlans, refetchInterval: QUEUE_REFRESH_MS } }
  );
  const activePlanId = plans.data?.find((plan) => plan.active)?.id;
  const activePlan = useGetPreparationPlansId(activePlanId ?? '', {
    query: { enabled: Boolean(activePlanId) },
  });
  const plan = (activePlanId && activePlan.data) || null;
  const planFailed = plans.isError || activePlan.isError;
  const planLoading =
    canReadPlans &&
    !planFailed &&
    (plans.isPending || (Boolean(activePlanId) && activePlan.isPending));
  const inPlan = isPizzaInPlan(plan, pizza.id);

  const details = () => (
    <>
      <dl className="entity-fields">
        <dt>{t('orders.queue.workItem')}</dt>
        <dd>
          <code>{pizza.id}</code>
        </dd>
        <dt>{t('orders.tracking.execution')}</dt>
        <dd>
          {execution.data ? (
            <code>{execution.data.id}</code>
          ) : started ? (
            '—'
          ) : (
            t('orders.tracking.notStarted')
          )}
        </dd>
      </dl>
      {planFailed && (
        <p className="message message-warning" role="status">
          {t('orders.tracking.planFailed')}
        </p>
      )}
      <div className="entity-table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">{t('orders.tracking.activity')}</th>
              <th scope="col">{t('orders.status')}</th>
              <th scope="col">{t('orders.tracking.planVersion')}</th>
              <th scope="col">{t('orders.tracking.planned')}</th>
              <th scope="col">{t('orders.tracking.actual')}</th>
              <th scope="col">{t('orders.tracking.difference')}</th>
            </tr>
          </thead>
          <tbody>
            {trackingRows(pizza.id, execution.data ?? null, plan).map((row) => (
              <ActivityRow key={row.stage} row={row} />
            ))}
          </tbody>
        </table>
      </div>
      {inPlan && canView && (
        <p>
          <Link
            to={`/visualization3d?${new URLSearchParams({ plan: plan.id, pizza: pizza.id })}`}
          >
            {t('orders.tracking.openViewer')}
          </Link>
        </p>
      )}
      {!inPlan && canReadPlans && !planFailed && !planLoading && (
        <p className="entity-hint">{t('orders.tracking.notInActivePlan')}</p>
      )}
    </>
  );

  if (planLoading) return <QueryState query={{ isPending: true }} />;
  return started && canReadExecution ? (
    <QueryState query={execution}>{details()}</QueryState>
  ) : (
    details()
  );
}

/**
 * WEB08: links a pizza of the order to its plan, execution history and place in the 3D viewer.
 * Read-only: the preparation is recorded in the pizza queue.
 *
 * @param {{order: object, pizzaId: string|null}} props - Order and pizza of the address.
 */
export default function PizzaTracking({ order, pizzaId }) {
  const { t } = useTranslation();
  const mt = useMenuText();
  const pizza = selectedPizza(order, pizzaId);
  const nameOf = ({ itemIndex }) => mt(order.items?.[itemIndex]?.pizza?.name);

  return (
    <section
      className="entity-card"
      aria-labelledby="pizza-tracking-title"
      data-testid="pizza-tracking"
    >
      <h2 id="pizza-tracking-title">{t('orders.tracking.title')}</h2>
      {order.pizzas?.length > 1 && (
        <nav aria-label={t('orders.tracking.choose')}>
          <ul>
            {order.pizzas.map((option) => (
              <li key={option.id}>
                <Link
                  to={`/orders?${new URLSearchParams({ id: order.id, pizza: option.id })}`}
                  aria-current={option.id === pizza?.id ? 'true' : undefined}
                >
                  {option.id === pizza?.id ? (
                    <strong>{nameOf(option)}</strong>
                  ) : (
                    nameOf(option)
                  )}{' '}
                  (<code>{option.id}</code>)
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {pizza ? (
        <>
          <h3>{nameOf(pizza)}</h3>
          <PizzaDetails key={pizza.id} pizza={pizza} />
        </>
      ) : (
        <p className="entity-hint">{t('orders.tracking.choose')}</p>
      )}
    </section>
  );
}
