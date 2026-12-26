import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useCan } from '../../../shared/auth/use-can.js';
import { dash, useFormat } from '../shared/ai-format.js';
import LeftOutOrders from './left-out-orders.jsx';
import { kitchenChanged, splitWarnings } from './preparation-model.js';

/**
 * WEB11: the plan that was just generated: identifiers, versions of the snapshot it used,
 * validity and what was left out. Saving and activating it belong to WEB09.
 */
export default function GeneratedPlan({ plan, kitchen }) {
  const { t } = useTranslation();
  const f = useFormat();
  const canView3d = useCan('kitchen:read');
  const { leftOut, others } = splitWarnings(plan.result?.diagnostics?.warnings);
  const versions = plan.inputVersions ?? {};
  const parameters = Object.entries(plan.algorithm?.parameters ?? {});

  return (
    <section className="ai-card" aria-labelledby="prep-plan">
      <div className="ai-row">
        <h2 id="prep-plan">{t('ai.prep.plan.title')}</h2>
        <span className="ai-tag">
          {t(`ai.prep.plan.statuses.${plan.status}`, {
            defaultValue: plan.status,
          })}
        </span>
        <span
          className={`ai-tag ${plan.feasible ? 'ai-tag-ok' : 'ai-tag-warn'}`}
        >
          {t(plan.feasible ? 'ai.p.feasible' : 'ai.p.notFeasible')}
        </span>
      </div>
      <p className="message message-success" role="status">
        {t('ai.prep.plan.created', {
          count: plan.result?.dispatchSequence?.length ?? 0,
        })}
      </p>
      {kitchenChanged(plan, kitchen) && (
        <p className="message message-warning">
          {t('ai.prep.plan.kitchenChanged')}
        </p>
      )}
      <dl className="ai-meta">
        <div>
          <dt>{t('ai.prep.plan.id')}</dt>
          <dd>
            <code>{plan.id}</code>
          </dd>
        </div>
        <div>
          <dt>{t('ai.prep.plan.snapshot')}</dt>
          <dd>
            <code>{dash(versions.snapshotId)}</code>
            <br />
            {f.at(plan.snapshotAt)}
          </dd>
        </div>
        <div>
          <dt>{t('ai.prep.plan.versions')}</dt>
          <dd>
            {t('ai.prep.plan.versionsValue', {
              resources: dash(versions.resourceConfigVersion),
              rules: dash(versions.ruleVersion),
            })}
          </dd>
        </div>
        <div>
          <dt>{t('ai.prep.algorithm')}</dt>
          <dd>
            {t(`ai.prep.algorithms.${plan.algorithm?.name}`, {
              defaultValue: plan.algorithm?.name,
            })}
            {parameters.map(([name, value]) => (
              <div key={name}>
                {t(`ai.prep.parameters.${name}`, { defaultValue: name })}:{' '}
                {f.n(value)}
              </div>
            ))}
          </dd>
        </div>
        <div>
          <dt>{t('ai.prep.plan.validUntil')}</dt>
          <dd>{f.at(plan.validUntil)}</dd>
        </div>
      </dl>
      {canView3d && (
        <p>
          <Link to={`/visualization3d?plan=${encodeURIComponent(plan.id)}`}>
            {t('viewerPlan.open')}
          </Link>
        </p>
      )}
      <LeftOutOrders orders={leftOut} />
      {others.length > 0 && (
        <div className="message message-warning">
          <strong>{t('ai.prep.warnings.title')}</strong>
          <ul>
            {others.map((warning, index) => (
              <li key={`${warning.code}-${index}`}>
                {t(`ai.prep.warnings.${warning.code}`, {
                  ...warning,
                  defaultValue: warning.code,
                })}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
