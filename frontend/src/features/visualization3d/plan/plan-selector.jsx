import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import {
  isAbortError,
  normalizeError,
} from '../../../shared/api/error-normalizer.js';
import { errorMessage } from '../../../shared/api/error-text.js';
import { formatDateTime } from '../../orders/order-format.js';
import { PLAN_REFRESH_MS, planKeys, plansApi } from './plan-api.js';
import { planOptions } from './plan-model.js';

/** Chooses the preparation plan shown in the viewer. No plan is ever chosen by itself. */
export default function PlanSelector({ planId, onSelect, onRestart }) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const plans = useQuery({
    queryKey: planKeys.list,
    queryFn: ({ signal }) => plansApi.list(signal),
    refetchInterval: PLAN_REFRESH_MS,
  });
  const options = planOptions(plans.data);

  const label = (plan) =>
    [
      t(`ai.prep.plan.statuses.${plan.status}`, { defaultValue: plan.status }),
      plan.planVersion && `v${plan.planVersion}`,
      formatDateTime(plan.createdAt, i18n.language),
      t(`ai.prep.algorithms.${plan.algorithm?.name}`, {
        defaultValue: plan.algorithm?.name,
      }),
      !plan.feasible && t('ai.run.notFeasible'),
    ]
      .filter(Boolean)
      .join(' · ');

  return (
    <div className="viewer-plan-bar">
      <label htmlFor={id}>{t('viewerPlan.select')}</label>
      <select
        id={id}
        value={planId ?? ''}
        onChange={(event) => onSelect(event.target.value || null)}
      >
        <option value="">{t('viewerPlan.none')}</option>
        {planId && !options.some((plan) => plan.id === planId) && (
          <option value={planId}>{planId}</option>
        )}
        {options.map((plan) => (
          <option key={plan.id} value={plan.id}>
            {label(plan)}
          </option>
        ))}
      </select>
      {planId && (
        <button type="button" className="secondary" onClick={onRestart}>
          {t('viewerPlan.restart')}
        </button>
      )}
      {plans.error && !isAbortError(plans.error) && (
        <span role="alert" className="field-error">
          {errorMessage(t, normalizeError(plans.error))}
        </span>
      )}
    </div>
  );
}
