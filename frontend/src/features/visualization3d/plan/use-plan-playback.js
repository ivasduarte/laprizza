import { useEffect, useMemo } from 'react';
import { toViewerInput } from './plan-model.js';

/**
 * Plays a preparation plan in the kitchen viewer (WEB11.5) once its 3D scene is ready. The viewer
 * checks the plan first and shows why it is blocked. Refreshing the plan (status, validity)
 * does not restart it: only another input or result does.
 *
 * @param playback - createKitchenPlayback(...) or null while the kitchen loads.
 * @param plan - Plan of the back end, or null.
 */
export function usePlanPlayback(playback, plan) {
  const { result, input, queue, specialPizza } = plan ?? {};
  const viewerInput = useMemo(
    () => toViewerInput({ result, input, queue, specialPizza }),
    [result, input, queue, specialPizza]
  );

  useEffect(() => {
    if (!playback || !viewerInput) return undefined;
    return playback.whenSceneReady(() => {
      // The pizzas first: the viewer rejects a plan with pizzas it does not know.
      playback.upsertPizzas(viewerInput.pizzas);
      playback.loadPlan(viewerInput.result);
    });
  }, [playback, viewerInput]);
}
