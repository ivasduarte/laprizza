import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { normalizeError } from '../../shared/api/error-normalizer.js';
import { errorMessage } from '../../shared/api/error-text.js';
import { useCan } from '../../shared/auth/use-can.js';
import Loading from '../../shared/ui/feedback/loading.jsx';
import PlanDetails from '../ai/preparation/plan-details.jsx';
import FeedStatusIndicator from '../orders/feed-status-indicator.jsx';
import { formatDateTime } from '../orders/order-format.js';
import PendingPizzasPanel from '../orders/pending-pizzas-panel.jsx';
import KitchenViewer from '../kitchen-configuration/kitchen-viewer.jsx';
import { PLAN_REFRESH_MS, planKeys, plansApi } from './plan/plan-api.js';
import { kitchenOf, lastCheckedAt, refreshFailed } from './plan/plan-model.js';
import PlanSelector from './plan/plan-selector.jsx';
import { useSceneTextures } from './use-scene-textures.js';
import SpecialPizzaForm from './plan/special-pizza-form.jsx';
import SpecialPizzaOverlay from './plan/special-pizza-overlay.jsx';
import { clearSelection } from './plan/special-pizza-selection.js';
import { useSpecialPizza } from './plan/use-special-pizza.js';

/**
 * Animated kitchen (VIS08) with the preparation plan of `?plan=<id>` (WEB11.5), so a plan can be
 * linked and reloaded. Without one the viewer shows the active kitchen and no plan. A special pizza
 * simulation (WEB11.7) takes the place of the plan until it is left; it is never stored.
 * Its size and ingredients can be chosen on top of the scene (VIS09); the choice and its request
 * are kept while the page is open. `?pizza=<id>` highlights the pizza chosen in its order (WEB08). The pizzas still to start are
 * listed below, whatever the viewer shows (WEB10).
 */
export default function Visualization3dPage() {
  const { t, i18n } = useTranslation();
  const canReadPlans = useCan('plans:read');
  const canSimulate = useCan('plans:generate');
  const simulation = useSpecialPizza();
  const [selection, setSelection] = useState(clearSelection);
  const [orderKey, setOrderKey] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const planId = canReadPlans ? searchParams.get('plan') : null;
  const [run, setRun] = useState(0);
  useSceneTextures();

  const plan = useQuery({
    queryKey: planKeys.plan(planId),
    queryFn: ({ signal }) => plansApi.get(planId, signal),
    enabled: Boolean(planId),
    refetchInterval: PLAN_REFRESH_MS,
  });
  const selected = planId ? (plan.data ?? null) : null;
  const shown = simulation.plan ?? selected;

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
      <FeedStatusIndicator />

      {canReadPlans && (
        <PlanSelector
          planId={planId}
          onSelect={(id) => {
            simulation.clear();
            setSearchParams(id ? { plan: id } : {});
          }}
          onRestart={() => setRun((count) => count + 1)}
        />
      )}

      {canSimulate && <SpecialPizzaForm simulation={simulation} />}

      {planId && !shown && plan.isPending && <Loading />}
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
        ((!simulation.plan && refreshFailed(plan)) ||
          kitchen.isError ||
          refreshFailed(kitchen)) && (
          <div className="message message-warning" role="alert">
            {t('viewerPlan.refreshFailed')}{' '}
            {t('viewerPlan.lastChecked', {
              time: formatDateTime(
                lastCheckedAt(simulation.plan ? [kitchen] : [plan, kitchen]),
                i18n.language
              ),
            })}
          </div>
        )}

      {/* A new viewer for each plan: its clock, pizzas and kitchen never mix with another plan. */}
      {(!planId || shown) && (
        <KitchenViewer
          key={`${simulation.plan?.specialPizza?.pizzaId ?? planId ?? 'none'}-${run}`}
          withPlayback
          plan={shown}
          latestKitchen={kitchen.data ?? null}
          pizzaId={searchParams.get('pizza')}
          specialPizza={
            canSimulate && (
              <SpecialPizzaOverlay
                selection={selection}
                onChange={setSelection}
                orderKey={orderKey}
                onOrder={setOrderKey}
              />
            )
          }
          planDetails={
            shown && (
              <details className="viewer-plan-details">
                <summary>{t('viewerPlan.details')}</summary>
                <PlanDetails plan={shown} />
              </details>
            )
          }
        />
      )}

      <PendingPizzasPanel />
    </div>
  );
}
