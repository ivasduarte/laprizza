import { Easing, Tween } from '@tweenjs/tween.js';
import { ViewerEventType } from '../kitchen-viewer-api.js';
import { AssemblyPhase, phaseWindow } from '../assembly-phases.js';
import { employeeSpot } from '../line-geometry.js';

/** How far (m) the dispenser chute moves down to release a crust. */
export const RELEASE_TRAVEL = 0.05;

/**
 * Timing of the drop of employee `index` (of `count`) inside its drop window:
 * the window is cut into count + 1 slices; the crust falls onto the platform
 * during slice `index` and slides to the employee spot during slice index + 1.
 * Crusts of simultaneous assemblies therefore never share the platform.
 */
export function dropTiming(window, index, count) {
  const slice = window.durationMs / (count + 1);
  return {
    fallStartMs: window.startMs + index * slice,
    fallMs: slice,
    slideMs: slice,
  };
}

/**
 * Crust dispenser animation (VIS08): when an assembly starts, one crust falls
 * from the dispenser chute onto the receiving platform (the chute pushes down
 * and back) and slides onto the belt spot of the assigned employee. Tweens
 * start at the planned instants, so a plan loaded mid-way (or a speed change)
 * shows each crust where it must be.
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
  const employees = [...playback.mapping.employees.keys()];
  const employeeIndex = new Map(employees.map((id, index) => [id, index]));
  const chute = () => {
    const object = typeof release === 'function' ? release() : release;
    if (object && object.userData.restY === undefined) {
      object.userData.restY = object.position.y;
    }
    return object ?? null;
  };

  const dropCrust = (activity) => {
    const index = employeeIndex.get(activity.assembly.employeeId) ?? 0;
    const window = phaseWindow(activity.assembly, AssemblyPhase.DROP);
    const { fallStartMs, fallMs, slideMs } = dropTiming(
      window,
      index,
      Math.max(employees.length, 1)
    );
    const spot = employeeSpot(anchors, index);
    const { release: from, landing } = anchors;

    const actor = actors.ensure(activity.pizzaId);
    actor.visible = false; // appears when it starts falling
    actor.position.set(from.x, from.y, from.z);

    const slide = new Tween(actor.position, playback.tweens)
      .to({ x: spot.x, y: spot.y, z: spot.z }, slideMs)
      .easing(Easing.Quadratic.InOut);
    new Tween(actor.position, playback.tweens)
      .to({ x: landing.x, y: landing.y, z: landing.z }, fallMs)
      .easing(Easing.Quadratic.In)
      .onStart(() => {
        actor.visible = true;
      })
      .chain(slide) // starts from the landing point when the fall ends
      .start(fallStartMs);

    const gate = chute();
    if (gate) {
      // Down and back as two chained tweens: tween.js repeat/yoyo restarts at
      // the frame time, not at the planned instant, so it is not used here.
      const restY = gate.userData.restY;
      const back = new Tween(gate.position, playback.tweens)
        .to({ y: restY }, fallMs / 2)
        .easing(Easing.Quadratic.In);
      new Tween(gate.position, playback.tweens)
        .to({ y: restY - RELEASE_TRAVEL }, fallMs / 2)
        .easing(Easing.Quadratic.Out)
        .chain(back)
        .start(fallStartMs);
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
