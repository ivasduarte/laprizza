import { Easing, Tween } from '@tweenjs/tween.js';
import { ViewerEventType } from '../kitchen-viewer-api.js';
import { AssemblyPhase, phaseWindow } from '../assembly-phases.js';
import { employeeSpot } from '../line-geometry.js';

/** How far (m) the dispenser chute moves down to release a crust. */
export const RELEASE_TRAVEL = 0.05;

/**
 * Crust dispenser animation (VIS08): when an assembly starts, one crust drops
 * from the dispenser chute onto the drop spot of the assigned employee, and
 * the chute pushes down and back. Tweens start at the planned instants, so a
 * plan loaded mid-way (or a speed change) shows each crust where it must be.
 *
 * @param options.playback KitchenViewer playback (tweens, plan, mapping, events).
 * @param options.actors   createPizzaActors(...) under the assembly line group.
 * @param options.anchors  lineAnchors(...) of the placed line.
 * @param options.release  "release" object of the dispenser model, or a function
 *   returning it (the model may mount after the animation is attached).
 * @returns detach function.
 */
export function attachDispenserAnimation({
  playback,
  actors,
  anchors,
  release = null,
}) {
  const chute = () => {
    const object = typeof release === 'function' ? release() : release;
    if (object && object.userData.restY === undefined) {
      object.userData.restY = object.position.y;
    }
    return object ?? null;
  };
  const employeeIndex = new Map(
    [...playback.mapping.employees.keys()].map((id, index) => [id, index])
  );

  const dropCrust = (activity) => {
    const { startMs, durationMs } = phaseWindow(
      activity.assembly,
      AssemblyPhase.DROP
    );
    const spot = employeeSpot(
      anchors,
      employeeIndex.get(activity.assembly.employeeId) ?? 0
    );
    const actor = actors.ensure(activity.pizzaId);
    actor.position.set(anchors.release.x, anchors.release.y, anchors.release.z);
    new Tween(actor.position, playback.tweens)
      .to({ x: spot.x, y: spot.y, z: spot.z }, durationMs)
      .easing(Easing.Quadratic.In)
      .start(startMs);
    const gate = chute();
    if (gate) {
      const restY = gate.userData.restY;
      gate.position.y = restY;
      new Tween(gate.position, playback.tweens)
        .to({ y: restY - RELEASE_TRAVEL }, durationMs / 2)
        .easing(Easing.Quadratic.Out)
        .yoyo(true)
        .repeat(1)
        .start(startMs);
    }
  };

  const activityOf = (pizzaId) =>
    playback.plan?.activities.find((a) => a.pizzaId === pizzaId) ?? null;

  return playback.onEvent((event) => {
    if (event.type === ViewerEventType.PLAN_LOADED) {
      // Resync: rebuild the drops of the assemblies already under way. Those
      // starting exactly now come as ASSEMBLY_STARTED events, like any other.
      actors.clear();
      const gate = chute();
      if (gate) gate.position.y = gate.userData.restY;
      for (const activity of event.plan.activities) {
        const { startOffset, endOffset } = activity.assembly;
        if (startOffset < event.simTime && event.simTime < endOffset) {
          dropCrust(activity);
        }
      }
    } else if (event.type === ViewerEventType.ASSEMBLY_STARTED) {
      const activity = activityOf(event.pizzaId);
      if (activity) dropCrust(activity);
    } else if (event.type === ViewerEventType.PIZZA_READY) {
      // Interim until the oven animation (VIS08.10) takes the pizza out.
      actors.remove(event.pizzaId);
    }
  });
}
