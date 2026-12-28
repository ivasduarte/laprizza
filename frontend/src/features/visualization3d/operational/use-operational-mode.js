import { useCallback, useState } from 'react';
import {
  useGetPreparationPlans,
  useGetPreparationPlansId,
} from '../../../api/generated/preparation-plans/preparation-plans';
import { useCan } from '../../../shared/auth/use-can.js';
import { QUEUE_REFRESH_MS } from '../../orders/order-views.js';
import { KitchenMode, unavailability } from './operational-mode.js';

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
 * @param {{enabled: boolean, kitchen: object|null, assemblyLine: object|null}} scene
 */
export function useOperationalMode({ enabled, kitchen, assemblyLine }) {
  const canOperate = useCan('preparations:progress') && enabled;
  const [requested, setRequested] = useState(false);
  const activePlan = useActivePlan(canOperate);
  // Losing the permission ends the mode; getting it back does not enter it again.
  if (requested && !canOperate) setRequested(false);

  const operational = requested && canOperate;
  const plan = operational ? activePlan.plan : null;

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
    unavailable: canOperate
      ? unavailability(activePlan, { kitchen, assemblyLine })
      : null,
    plan,
    /** Each mode, and each Active plan, has its own playback: nothing passes between them. */
    session: operational
      ? `${KitchenMode.OPERATIONAL}:${plan?.id ?? ''}`
      : KitchenMode.DEMONSTRATION,
    setMode: (mode) => setRequested(mode === KitchenMode.OPERATIONAL),
    onPlaybackReady,
  };
}
