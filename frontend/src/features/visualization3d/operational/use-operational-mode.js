import { useCallback, useState } from 'react';
import { useGetKitchenConfigurationsActive } from '../../../api/generated/default/default';
import {
  useGetPreparationPlans,
  useGetPreparationPlansId,
} from '../../../api/generated/preparation-plans/preparation-plans';
import { useCan } from '../../../shared/auth/use-can.js';
import { QUEUE_REFRESH_MS } from '../../orders/order-views.js';
import {
  KitchenMode,
  isSceneOutdated,
  isSceneStale,
  unavailability,
} from './operational-mode.js';

/** The Active plan, read again while the page is open. `plan` is null when there is none. */
function useActivePlan(enabled) {
  const plans = useGetPreparationPlans(
    { status: 'ACTIVE' },
    { query: { enabled, refetchInterval: QUEUE_REFRESH_MS } }
  );
  const activePlanId = plans.data?.find((plan) => plan.active)?.id;
  const detail = useGetPreparationPlansId(activePlanId ?? '', {
    query: { enabled: enabled && Boolean(activePlanId) },
  });
  return {
    plan: (activePlanId && detail.data) || null,
    isPending: plans.isPending || (Boolean(activePlanId) && detail.isPending),
    isError: plans.isError || (Boolean(activePlanId) && detail.isError),
  };
}

/**
 * BCK17: mode of the 3D page. It lives only in this component, so leaving the page or reloading it
 * returns to demonstration mode. Entering the operational mode only reads data.
 *
 * The Active plan is always checked with the active configuration as it is now, whatever the page
 * shows (WEB10).
 *
 * @param {{enabled: boolean, kitchen: object|null, assemblyLine: object|null,
 *   planKitchenId: string|null}} scene - `planKitchenId`: kitchen of the chosen plan.
 */
export function useOperationalMode({
  enabled,
  kitchen,
  assemblyLine,
  planKitchenId,
}) {
  const canOperate = useCan('preparations:progress') && enabled;
  const [requested, setRequested] = useState(false);
  const activePlan = useActivePlan(canOperate);
  const activeKitchen = useGetKitchenConfigurationsActive({
    query: { enabled: canOperate, refetchInterval: QUEUE_REFRESH_MS },
  });
  // Losing the permission ends the mode; getting it back does not enter it again.
  if (requested && !canOperate) setRequested(false);

  const operational = requested && canOperate;
  const plan = operational ? activePlan.plan : null;
  const unavailable = canOperate
    ? unavailability(activePlan, activeKitchen, {
        kitchen,
        assemblyLine,
        planKitchenId,
      })
    : null;

  /** The viewer is ready to play: the operational mode loads the Active plan. */
  const onPlaybackReady = useCallback(
    (playback) => {
      if (!plan) return;
      playback.upsertPizzas(plan.input?.snapshot?.queue?.pizzas ?? []);
      playback.loadPlan(plan.result);
    },
    [plan]
  );

  return {
    canOperate,
    mode: operational ? KitchenMode.OPERATIONAL : KitchenMode.DEMONSTRATION,
    unavailable,
    plan,
    /**
     * The page has to load the active configuration again. Not while the plan does not fit it:
     * nothing can be recorded then, and an open confirmation keeps showing the reason.
     */
    mustReload:
      operational &&
      !unavailable &&
      isSceneOutdated(kitchen, activeKitchen.data),
    /** The active kitchen changed since it was loaded (only when no plan is shown). */
    sceneStale:
      Boolean(kitchen) &&
      !planKitchenId &&
      isSceneStale(kitchen, activeKitchen.data),
    /** Each mode, and each Active plan, has its own playback: nothing passes between them. */
    session: operational
      ? `${KitchenMode.OPERATIONAL}:${plan?.id ?? ''}`
      : KitchenMode.DEMONSTRATION,
    setMode: (mode) => setRequested(mode === KitchenMode.OPERATIONAL),
    onPlaybackReady,
  };
}
