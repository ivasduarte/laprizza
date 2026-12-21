import { Easing, Tween } from '@tweenjs/tween.js';
import {
  CircleGeometry,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RingGeometry,
} from 'three';
import { ViewerEventType } from '../kitchen-viewer-api.js';
import { beltSchedule } from '../belt-schedule.js';

/** Longest transfer from the belt into the oven (simulated seconds). */
export const MAX_TRANSFER = 1.5;
/** Share of the cooking time used by the transfer, when shorter. */
export const TRANSFER_FRACTION = 0.2;
/** Height of the arc over the belt (passes over crusts ahead). */
export const TRANSFER_ARC = 0.35;
/** Arc height of a transfer to an oven elsewhere in the kitchen, per metre. */
export const OFF_LINE_ARC_SHARE = 0.3;
const RAW = new Color('#e3c48d');
const BAKED = new Color('#a0521d');
const ms = (seconds) => seconds * 1000;

/** Transfer window inside the cooking activity (the plan gives transfers no time). */
export function transferWindow(cooking) {
  const duration = Math.min(MAX_TRANSFER, cooking.duration * TRANSFER_FRACTION);
  return { start: cooking.startOffset, duration };
}

/** Point of the transfer arc from `from` to `to` at progress `t` (0..1). */
export function arcPoint(from, to, t, height = TRANSFER_ARC) {
  return {
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t + height * 4 * t * (1 - t),
    z: from.z + (to.z - from.z) * t,
  };
}

/**
 * Path of a crust from where it stopped on the belt to the oven mouth. An
 * oven in line with the belt is reached in one arc (over any crust ahead).
 * An oven beside it is reached along the branch belt: arc to the end of the
 * main belt, then along the branch to the oven, then into the mouth.
 */
export function transferPath(from, anchors, mouth, offLine = false) {
  if (offLine) {
    // Oven elsewhere in the kitchen: one high arc, clearing what is in between.
    const distance = Math.hypot(mouth.x - from.x, mouth.z - from.z);
    const height = Math.max(TRANSFER_ARC, OFF_LINE_ARC_SHARE * distance);
    return [{ from, to: mouth, arc: true, height }];
  }
  if (Math.abs(mouth.z - anchors.beltZ) < 1e-6)
    return [{ from, to: mouth, arc: true }];
  const junction = { x: anchors.endX, y: anchors.beltY, z: anchors.beltZ };
  const branchEnd = { x: anchors.endX, y: anchors.beltY, z: mouth.z };
  return [
    { from, to: junction, arc: Math.abs(junction.x - from.x) > 1e-6 },
    { from: junction, to: branchEnd, arc: false },
    { from: branchEnd, to: mouth, arc: false },
  ];
}

const legLength = ({ from, to }) =>
  Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);

/** Point of a transfer path at progress `t` (0..1), legs paced by length. */
export function pathPoint(path, t) {
  const lengths = path.map(legLength);
  const total = lengths.reduce((sum, length) => sum + length, 0);
  let travelled = t * total;
  for (let i = 0; i < path.length; i += 1) {
    const leg = path[i];
    if (travelled <= lengths[i] || i === path.length - 1) {
      const u = lengths[i] > 0 ? Math.min(1, travelled / lengths[i]) : 1;
      if (leg.arc) return arcPoint(leg.from, leg.to, u, leg.height);
      return {
        x: leg.from.x + (leg.to.x - leg.from.x) * u,
        y: leg.from.y + (leg.to.y - leg.from.y) * u,
        z: leg.from.z + (leg.to.z - leg.from.z) * u,
      };
    }
    travelled -= lengths[i];
  }
  return { ...path[path.length - 1].to };
}

/**
 * Oven animation (VIS08): at its planned cooking start each crust is carried
 * from the belt (in an arc over any crust ahead, then along the branch belt
 * for an oven beside the line, see transferPath) into the oven and slot
 * assigned by the AI. Above each oven, one indicator per slot shows the pizza
 * cooking, its colour moving from raw to baked and a bar filling over the AI
 * cooking duration; several slots cook at once up to the oven capacity.
 * Baking completion (PIZZA_READY) ends the pizza's workflow in the scene.
 *
 * @param options.ovens Map oven id -> ovenAnchors(...) for an oven in the line,
 *   kitchenOvenAnchors(...) for one elsewhere in the kitchen (crust carried
 *   over in a high arc and put in from the top), or null when its element is
 *   not found (the crust leaves the belt at cooking start).
 * @param options.panel three.js group (line-local) for the slot indicators.
 * @returns detach function.
 */
export function attachOvenAnimation({
  playback,
  actors,
  anchors,
  ovens,
  panel,
}) {
  const frameGeometry = new RingGeometry(0.11, 0.13, 32);
  const pizzaGeometry = new CircleGeometry(0.1, 24);
  const barGeometry = new PlaneGeometry(0.24, 0.03);
  const frameMaterial = new MeshBasicMaterial({ color: '#2a1512' });
  const barBack = new MeshBasicMaterial({ color: '#3a2a22' });
  const barFill = new MeshBasicMaterial({ color: '#f6b92a' });
  const tweens = [];
  const add = (tween) => {
    tweens.push(tween);
    return tween;
  };

  // Slot indicators: built once per oven of the line.
  const indicators = new Map(); // `${ovenId}#${slot}` -> { pizza, fill }
  for (const [ovenId, oven] of ovens) {
    if (!oven) continue;
    oven.slots.forEach((point, index) => {
      const slot = new Group();
      slot.name = `oven-slot-${ovenId}-${index + 1}`;
      slot.position.set(point.x, point.y, point.z);
      slot.add(new Mesh(frameGeometry, frameMaterial));
      const pizza = new Mesh(
        pizzaGeometry,
        new MeshStandardMaterial({ color: RAW.clone(), roughness: 0.8 })
      );
      pizza.name = 'slot-pizza';
      pizza.visible = false;
      slot.add(pizza);
      const back = new Mesh(barGeometry, barBack);
      back.position.y = -0.18;
      const fill = new Mesh(barGeometry, barFill);
      fill.name = 'slot-progress';
      fill.position.set(0, -0.18, 0.001);
      fill.scale.x = 0;
      fill.visible = false;
      slot.add(back, fill);
      panel.add(slot);
      indicators.set(`${ovenId}#${index + 1}`, { pizza, fill });
    });
  }

  const showProgress = (indicator, progress) => {
    indicator.pizza.visible = true;
    indicator.fill.visible = true;
    indicator.pizza.material.color.copy(RAW).lerp(BAKED, progress);
    // The bar grows from its left end.
    indicator.fill.scale.x = Math.max(progress, 1e-3);
    indicator.fill.position.x = -0.12 * (1 - progress);
  };
  const emptySlot = (indicator) => {
    indicator.pizza.visible = false;
    indicator.fill.visible = false;
  };

  const buildCooking = (activity, schedule) => {
    const { pizzaId, cooking } = activity;
    const oven = ovens.get(cooking.ovenId);
    const indicator = indicators.get(`${cooking.ovenId}#${cooking.slot}`);

    // Transfer: belt -> (arc) -> oven mouth, then out of sight inside.
    const actor = actors.get(pizzaId);
    if (actor) {
      const { start, duration } = transferWindow(cooking);
      const from = { x: schedule.targetX, y: anchors.beltY, z: anchors.beltZ };
      const path = oven
        ? transferPath(from, anchors, oven.mouth, oven.offLine)
        : null;
      if (!oven) {
        // Oven element not found: the crust leaves the belt.
        add(
          new Tween({}, playback.tweens)
            .to({}, 0)
            .onComplete(() => (actor.visible = false))
            .start(ms(start))
        );
      } else {
        add(
          new Tween({ t: 0 }, playback.tweens)
            .to({ t: 1 }, ms(duration))
            .easing(Easing.Quadratic.InOut)
            .onUpdate(({ t }) => {
              const point = pathPoint(path, t);
              actor.position.set(point.x, point.y, point.z);
            })
            .onComplete(() => {
              actor.position.set(oven.inside.x, oven.inside.y, oven.inside.z);
              actor.visible = false; // in the oven
            })
            .start(ms(start))
        );
      }
    }

    // Slot indicator over the whole AI cooking duration.
    if (indicator) {
      add(
        new Tween({ p: 0 }, playback.tweens)
          .to({ p: 1 }, ms(cooking.duration))
          .onUpdate(({ p }) => showProgress(indicator, p))
          // Baking completion empties the slot (after the tween's last update).
          .onComplete(() => emptySlot(indicator))
          .start(ms(cooking.startOffset))
      );
    }
  };

  const clear = () => {
    for (const tween of tweens) playback.tweens.remove(tween);
    tweens.length = 0;
    for (const indicator of indicators.values()) emptySlot(indicator);
  };

  const off = playback.onEvent((event) => {
    if (event.type === ViewerEventType.PLAN_LOADED) {
      clear();
      const { plan, simTime } = event;
      const schedules = beltSchedule(
        plan.activities,
        plan.dispatchSequence,
        anchors
      );
      for (const activity of plan.activities) {
        if (activity.cooking.endOffset <= simTime) continue; // already ready
        buildCooking(activity, schedules.get(activity.pizzaId));
      }
    } else if (event.type === ViewerEventType.PIZZA_READY) {
      // Baking completion ends the pizza's planned workflow in the scene.
      actors.remove(event.pizzaId);
    }
  });

  return () => {
    off();
    clear();
    for (const indicator of indicators.values())
      indicator.pizza.material.dispose();
    panel.clear();
    for (const resource of [
      frameGeometry,
      pizzaGeometry,
      barGeometry,
      frameMaterial,
      barBack,
      barFill,
    ]) {
      resource.dispose();
    }
  };
}
