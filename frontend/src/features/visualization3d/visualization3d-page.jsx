import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { normalizeError } from '../../shared/api/error-normalizer.js';
import { errorMessage } from '../../shared/api/error-text.js';
import { useCan } from '../../shared/auth/use-can.js';
import Loading from '../../shared/ui/feedback/loading.jsx';
import PlanDetails from '../ai/preparation/plan-details.jsx';
import KitchenViewer from '../kitchen-configuration/kitchen-viewer.jsx';
import { PLAN_REFRESH_MS, planKeys, plansApi } from './plan/plan-api.js';
import { kitchenOf, refreshFailed } from './plan/plan-model.js';
import PlanSelector from './plan/plan-selector.jsx';

/**
 * Animated kitchen (VIS08) with the preparation plan of `?plan=<id>` (WEB11.5), so a plan can be
 * linked and reloaded. Without one the viewer shows the active kitchen and no plan.
 */
export default function Visualization3dPage() {
  const { t } = useTranslation();
  const canReadPlans = useCan('plans:read');
  const [searchParams, setSearchParams] = useSearchParams();
  const planId = canReadPlans ? searchParams.get('plan') : null;
  const [run, setRun] = useState(0);

  const plan = useQuery({
    queryKey: planKeys.plan(planId),
    queryFn: ({ signal }) => plansApi.get(planId, signal),
    enabled: Boolean(planId),
    refetchInterval: PLAN_REFRESH_MS,
  });
  const shown = planId ? (plan.data ?? null) : null;

  // The plan and its kitchen are read again while the page is open, so it never goes stale unseen.
  const kitchenId = kitchenOf(shown);
  const kitchen = useQuery({
    queryKey: planKeys.kitchen(kitchenId),
    queryFn: ({ signal }) => plansApi.getKitchen(kitchenId, signal),
    enabled: Boolean(kitchenId),
    refetchInterval: PLAN_REFRESH_MS,
  });

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
        height: '100%',
      }}
    >
      <h1>{t('nav.visualization3d')}</h1>

      {canReadPlans && (
        <PlanSelector
          planId={planId}
          onSelect={(id) => setSearchParams(id ? { plan: id } : {})}
          onRestart={() => setRun((count) => count + 1)}
        />
      )}

      {planId && plan.isPending && <Loading />}
      {planId && plan.error && !shown && (
        <div className="message message-error" role="alert">
          {plan.error.status === 404 || plan.error.status === 400
            ? t('viewerPlan.notFound')
            : errorMessage(t, normalizeError(plan.error))}{' '}
          <button
            type="button"
            className="secondary"
            onClick={() => plan.refetch()}
          >
            {t('feedback.retry')}
          </button>
        </div>
      )}

      {shown &&
        (refreshFailed(plan) || kitchen.isError || refreshFailed(kitchen)) && (
          <div className="message message-warning" role="alert">
            {t('viewerPlan.refreshFailed')}
          </div>
        )}

      {/* A new viewer for each plan: its clock, pizzas and kitchen never mix with another plan. */}
      {(!planId || shown) && (
        <KitchenViewer
          key={`${planId ?? 'none'}-${run}`}
          withPlayback
          plan={shown}
          latestKitchen={kitchen.data ?? null}
        />
      )}

      {shown && (
        <details className="viewer-plan-details">
          <summary>{t('viewerPlan.details')}</summary>
          <PlanDetails plan={shown} />
        </details>
      )}
    </div>
  );
}
