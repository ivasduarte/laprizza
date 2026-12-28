import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useCan } from '../../../shared/auth/use-can.js';
import PlanDetails from './plan-details.jsx';
import { kitchenChanged } from './preparation-model.js';

/**
 * WEB11: the plan that was just generated, with its details. Saving and activating it belong to
 * WEB09.
 */
export default function GeneratedPlan({ plan, kitchen }) {
  const { t } = useTranslation();
  const canView3d = useCan('kitchen:read');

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
          {t(plan.feasible ? 'ai.p.feasible' : 'ai.run.notFeasible')}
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
      <PlanDetails plan={plan} />
      {canView3d && (
        <p>
          <Link to={`/visualization3d?plan=${encodeURIComponent(plan.id)}`}>
            {t('viewerPlan.open')}
          </Link>
        </p>
      )}
    </section>
  );
}
