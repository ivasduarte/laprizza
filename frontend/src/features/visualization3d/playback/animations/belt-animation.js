import { Easing, Tween } from '@tweenjs/tween.js';
import { ViewerEventType } from '../kitchen-viewer-api.js';
import { beltSchedule, beltX, overtakeLift } from '../belt-schedule.js';

/** How far (m) the dispenser chute moves down to release a crust. */
export const RELEASE_TRAVEL = 0.05;
/** Visual belt speed (m per simulated second) while any crust is conveyed. */
export const BELT_SPEED = 0.12;
/** Spacing of the slats and radius of the end rollers (ConveyorBeltModel). */
export const SLAT_SPACING = 0.12;
export const ROLLER_RADIUS = 0.07;

const ms = (seconds) => seconds * 1000;

/** Maximal intervals [start, end] covered by at least one conveying crust. */
export function runningIntervals(schedules) {
  const intervals = [...schedules]
    .map((s) => [s.conveyStart, s.conveyEnd])
    .filter(([start, end]) => end > start)
    .sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const [start, end] of intervals) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

/**
 * Assembly-line queue animation (VIS08): crusts fall from the dispenser (the
 * chute pushes down and back), wait on the platform if needed, slide onto the
 * belt and are conveyed to its end at the planned assembly end; the belt
 * slats and rollers move while crusts are conveyed. Everything is built from
 * the whole plan when it is loaded: tweens start at the planned instants, so
 * any speed or replanning instant shows the same scene.
 *
 * @param options.playback kitchen playback (tweens, events, onFrame).
 * @param options.actors   createPizzaActors(...) under the line group.
 * @param options.anchors  lineAnchors(...) of the placed line.
 * @param options.parts    { release(), belt(), rollers() } model parts, looked
 *   up when needed (the models may mount after the animation is attached).
 * @returns detach function.
 */
export function attachBeltAnimation({ playback, actors, anchors, parts = {} }) {
  const part = (name) => {
    const object = parts[name]?.() ?? null;
    if (object && object.userData.rest === undefined) {
      object.userData.rest = object.position.clone();
      object.userData.restRotation = object.rotation.clone();
    }
    return object;
  };
  let schedules = new Map();
  const tweens = [];
  const add = (tween) => {
    tweens.push(tween);
    return tween;
  };

  const buildCrust = (schedule) => {
    const { release, landing, beltY, beltZ, entryX } = anchors;
    const actor = actors.ensure(schedule.pizzaId);
    actor.visible = false; // appears when it starts falling
    actor.position.set(release.x, release.y, release.z);

    const convey = add(
      new Tween(actor.position, playback.tweens).to(
        { x: schedule.targetX, y: beltY, z: beltZ },
        ms(schedule.conveyEnd - schedule.conveyStart)
      )
    ); // linear: the belt moves at a constant speed
    const slide = add(
      new Tween(actor.position, playback.tweens)
        .to(
          { x: entryX, y: beltY, z: beltZ },
          ms(schedule.slideEnd - schedule.slideStart)
        )
        .delay(ms(schedule.slideStart - schedule.fallEnd)) // waiting on the platform
        .easing(Easing.Quadratic.InOut)
        .chain(convey)
    );
    add(
      new Tween(actor.position, playback.tweens)
        .to(
          { x: landing.x, y: landing.y, z: landing.z },
          ms(schedule.fallEnd - schedule.fallStart)
        )
        .easing(Easing.Quadratic.In)
        .onStart(() => {
          actor.visible = true;
        })
        .chain(slide)
        .start(ms(schedule.fallStart))
    );

    const gate = part('release');
    if (gate) {
      // Down and back as two chained tweens: tween.js repeat/yoyo restarts at
      // the frame time, not at the planned instant.
      const half = ms(schedule.fallEnd - schedule.fallStart) / 2;
      const restY = gate.userData.rest.y;
      const back = add(
        new Tween(gate.position, playback.tweens)
          .to({ y: restY }, half)
          .easing(Easing.Quadratic.In)
      );
      add(
        new Tween(gate.position, playback.tweens)
          .to({ y: restY - RELEASE_TRAVEL }, half)
          .easing(Easing.Quadratic.Out)
          .chain(back)
          .start(ms(schedule.fallStart))
      );
    }
  };

  /** Crust already conveyed (waiting for the oven): at its place on the belt. */
  const parkCrust = (schedule) => {
    const actor = actors.ensure(schedule.pizzaId);
    actor.position.set(schedule.targetX, anchors.beltY, anchors.beltZ);
    actor.visible = true;
  };

  const buildBelt = () => {
    const belt = part('belt');
    const rollers = part('rollers');
    if (!belt && !rollers) return;
    let travelled = 0; // belt length moved before each interval
    for (const [start, end] of runningIntervals(schedules.values())) {
      const state = { travelled };
      const length = BELT_SPEED * (end - start);
      add(
        new Tween(state, playback.tweens)
          .to({ travelled: travelled + length }, ms(end - start))
          .onUpdate(() => {
            if (belt) {
              belt.position.x =
                belt.userData.rest.x + (state.travelled % SLAT_SPACING);
            }
            if (rollers) {
              for (const roller of rollers.children) {
                roller.rotation.y = -state.travelled / ROLLER_RADIUS;
              }
            }
          })
          .start(ms(start))
      );
      travelled += length;
    }
  };

  const clear = () => {
    for (const tween of tweens) playback.tweens.remove(tween);
    tweens.length = 0;
    actors.clear();
    const gate = part('release');
    if (gate) gate.position.y = gate.userData.rest.y;
  };

  const offEvents = playback.onEvent((event) => {
    if (event.type === ViewerEventType.PLAN_LOADED) {
      clear();
      const { plan, simTime } = event;
      schedules = beltSchedule(plan.activities, plan.dispatchSequence, anchors);
      for (const activity of plan.activities) {
        // Interim until the oven animation (VIS08.10): a crust leaves the scene
        // when its cooking starts.
        if (activity.cooking.startOffset <= simTime) continue;
        const schedule = schedules.get(activity.pizzaId);
        if (schedule.conveyEnd <= simTime) parkCrust(schedule);
        else buildCrust(schedule);
      }
      buildBelt();
    } else if (event.type === ViewerEventType.COOKING_STARTED) {
      // Interim until the oven animation (VIS08.10) takes the crust in.
      actors.remove(event.pizzaId);
    }
  });

  // A crust passing a slower one goes over it (computed after the tweens).
  const offFrame = playback.onFrame((simTime) => {
    const onBelt = [];
    for (const schedule of schedules.values()) {
      const actor = actors.get(schedule.pizzaId);
      if (actor?.visible && simTime >= schedule.conveyStart) {
        onBelt.push({
          pizzaId: schedule.pizzaId,
          entryOrder: schedule.entryOrder,
          x: beltX(schedule, anchors, simTime),
        });
      }
    }
    const lift = overtakeLift(onBelt);
    for (const { pizzaId } of onBelt) {
      actors.get(pizzaId).position.y = anchors.beltY + (lift.get(pizzaId) ?? 0);
    }
  });

  return () => {
    offEvents();
    offFrame();
    clear();
  };
}
