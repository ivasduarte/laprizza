import { useTranslation } from 'react-i18next';
import { useMenuText } from '../../../shared/i18n/use-menu-text.js';
import Loading from '../../../shared/ui/feedback/loading.jsx';
import { dash, useFormat } from '../shared/ai-format.js';
import { LoadError } from '../shared/ai-ui.jsx';
import { LeftOutReason } from './left-out-orders.jsx';
import { currentOverrides, queueGroups } from './preparation-model.js';

/**
 * WEB11: the data the next plan will use, read from the back end: waiting pizzas by order and the
 * active kitchen with its versions. Read-only: this page does not own any of it.
 */
export default function PlanningInputs({
  queue,
  missingWork,
  kitchen,
  onRefresh,
}) {
  const { t } = useTranslation();
  const f = useFormat();
  const fetching = [queue, missingWork, kitchen].some((q) => q.isFetching);

  return (
    <section className="ai-card" aria-labelledby="prep-inputs">
      <div className="ai-row">
        <h2 id="prep-inputs">{t('ai.prep.inputs.title')}</h2>
        <button
          type="button"
          className="secondary"
          onClick={onRefresh}
          disabled={fetching}
        >
          {t('ai.prep.inputs.refresh')}
        </button>
      </div>
      <p>{t('ai.prep.inputs.intro')}</p>
      <p className="entity-hint">
        {t('ai.prep.inputs.readAt', {
          time: f.at(queue.dataUpdatedAt || null),
        })}
      </p>
      <WaitingOrders queue={queue} missingWork={missingWork} />
      <Kitchen kitchen={kitchen} />
    </section>
  );
}

function WaitingOrders({ queue, missingWork }) {
  const { t } = useTranslation();
  const f = useFormat();
  const mt = useMenuText();
  if (queue.isPending) return <Loading />;
  if (queue.error)
    return <LoadError error={queue.error} onRetry={queue.refetch} />;

  const groups = queueGroups(queue.data, missingWork.data?.items);
  const pizzas = groups.reduce((sum, group) => sum + group.pizzas.length, 0);

  return (
    <>
      <h3>{t('ai.prep.queue.title', { orders: groups.length, pizzas })}</h3>
      {missingWork.error && (
        <p className="message message-warning">
          {t('ai.prep.queue.statusUnavailable')}
        </p>
      )}
      {groups.length === 0 ? (
        <p>{t('ai.prep.queue.empty')}</p>
      ) : (
        <div className="ai-scroll">
          <table className="ai-table">
            <thead>
              <tr>
                <th scope="col">{t('ai.prep.queue.order')}</th>
                <th scope="col">{t('ai.prep.queue.confirmedAt')}</th>
                <th scope="col">{t('ai.prep.queue.pizzas')}</th>
                <th scope="col">{t('ai.prep.queue.status')}</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <tr key={group.id}>
                  <td>
                    <strong>
                      {group.deliveryMarker ?? t('orders.nonTable')}
                    </strong>
                    <br />
                    <code>{group.orderId}</code>
                  </td>
                  <td>{f.at(group.confirmedAt)}</td>
                  <td>
                    <ul className="ai-plain-list">
                      {group.pizzas.map((pizza) => (
                        <li key={pizza.id}>
                          <strong>{mt(pizza.name)}</strong> — {mt(pizza.size)} ·{' '}
                          {t('ai.prep.queue.doughUnits', {
                            count: pizza.doughUnits,
                          })}
                          <div className="entity-hint">
                            <code>{pizza.id}</code> ·{' '}
                            {t('ai.prep.queue.release', {
                              time: f.at(pizza.releaseAt),
                            })}
                            <br />
                            {pizza.components.map((c) => mt(c.name)).join(', ')}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td>{missingWork.data && <GroupStatus group={group} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {missingWork.data?.truncated && (
        <p className="message message-warning">
          {t('ai.prep.warnings.queue_truncated', {
            maxOrders: missingWork.data.maxOrders,
          })}
        </p>
      )}
    </>
  );
}

function GroupStatus({ group }) {
  const { t } = useTranslation();
  if (group.blocked) {
    return (
      <>
        <span className="ai-tag ai-tag-warn">
          {t('ai.prep.queue.notPlannable')}
        </span>
        <div className="entity-hint">
          <LeftOutReason {...group.blocked} />
        </div>
      </>
    );
  }
  return (
    <span className="ai-tag ai-tag-ok">
      {t(
        group.inActivePlan
          ? 'ai.prep.queue.inActivePlan'
          : 'ai.prep.queue.plannable'
      )}
    </span>
  );
}

function Kitchen({ kitchen }) {
  const { t } = useTranslation();
  const f = useFormat();
  if (kitchen.isPending) return <Loading />;
  if (kitchen.error)
    return <LoadError error={kitchen.error} onRetry={kitchen.refetch} />;
  if (!kitchen.data) {
    return (
      <>
        <h3>{t('ai.prep.kitchen.title')}</h3>
        <p className="message message-error" role="alert">
          {t('ai.prep.state.KITCHEN_CONFIGURATION_NOT_ACTIVE')}
        </p>
      </>
    );
  }

  const { name, id, resourceConfigVersion, activeRuleVersion } = kitchen.data;
  const resources = kitchen.data.operationalResources ?? [];
  const overrides = currentOverrides(
    kitchen.data.resourceAvailabilityOverrides
  );

  return (
    <>
      <h3>{t('ai.prep.kitchen.title')}</h3>
      <dl className="ai-meta">
        <div>
          <dt>{t('ai.prep.kitchen.configuration')}</dt>
          <dd>
            {dash(name)}
            <br />
            <code>{id}</code>
          </dd>
        </div>
        <div>
          <dt>{t('ai.prep.kitchen.resourceVersion')}</dt>
          <dd>v{dash(resourceConfigVersion)}</dd>
        </div>
        <div>
          <dt>{t('ai.prep.kitchen.ruleVersion')}</dt>
          <dd>
            {activeRuleVersion
              ? `v${activeRuleVersion.version}`
              : t('ai.prep.kitchen.noRules')}
          </dd>
        </div>
      </dl>
      {resources.length === 0 ? (
        <p className="message message-warning">
          {t('ai.prep.kitchen.noResources')}
        </p>
      ) : (
        <div className="ai-scroll">
          <table className="ai-table">
            <thead>
              <tr>
                <th scope="col">{t('ai.prep.kitchen.resource')}</th>
                <th scope="col">{t('ai.prep.kitchen.type')}</th>
                <th scope="col">{t('ai.prep.kitchen.capacity')}</th>
                <th scope="col">{t('ai.prep.kitchen.availability')}</th>
              </tr>
            </thead>
            <tbody>
              {resources.map((resource) => (
                <tr key={resource.id}>
                  <td>
                    <code>{resource.id}</code>
                  </td>
                  <td>
                    {t(`ai.prep.kitchen.types.${resource.type}`, {
                      defaultValue: resource.type,
                    })}
                  </td>
                  <td>{f.n(resource.capacity)}</td>
                  <td>
                    {t(
                      resource.availability
                        ? 'ai.prep.kitchen.available'
                        : 'ai.prep.kitchen.unavailable'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {overrides.length > 0 && (
        <>
          <h4>{t('ai.prep.kitchen.overrides')}</h4>
          <ul>
            {overrides.map((override, index) => (
              <li key={override.id ?? index}>
                <code>{override.resourceId}</code>:{' '}
                {t(
                  override.available
                    ? 'ai.prep.kitchen.available'
                    : 'ai.prep.kitchen.unavailable'
                )}{' '}
                ({f.at(override.startAt ?? override.effectiveAt)}
                {override.endAt && <> → {f.at(override.endAt)}</>})
                {override.reason && <> — {override.reason}</>}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
