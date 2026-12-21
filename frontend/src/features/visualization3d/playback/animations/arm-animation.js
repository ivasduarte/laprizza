import { Easing, Tween } from '@tweenjs/tween.js';
import {
  CylinderGeometry,
  MeshStandardMaterial,
  Mesh,
  SphereGeometry,
} from 'three';
import { ViewerEventType } from '../kitchen-viewer-api.js';
import { ComponentRole } from '../plan-contract.js';
import { beltSchedule } from '../belt-schedule.js';
import { depositionSchedule } from '../deposition-schedule.js';
import { CRUST_THICKNESS } from '../line-geometry.js';

/** Shoulder tilt (rad) that lowers the nozzle about 15 cm over the belt. */
export const DIP_ANGLE = 0.27;
/** Topping pieces scattered on the crust per topping BOM entry. */
export const PIECES_PER_TOPPING = 6;

const TOPPING_COLOURS = [
  '#b5352b',
  '#6b4f3a',
  '#3f6e2a',
  '#2c2c2c',
  '#d9822b',
  '#c9b18a',
];
const ms = (seconds) => seconds * 1000;

/** Deterministic pseudo-random number in [0, 1) from a text and an index. */
export function scatter(text, index) {
  let hash = 2166136261;
  for (const char of `${text}#${index}`) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}

/**
 * Robotic arm animation (VIS08): when a crust passes under an arm of the
 * role of one of its BOM entries, the arm dips (shoulder down, elbow keeping
 * the nozzle vertical) and the ingredient appears on the crust: sauce, then
 * cheese, then toppings. Built from the whole plan on PLAN_LOADED, with
 * tweens at the planned instants, like the belt animation (attach it after
 * the belt animation, which creates the crusts).
 *
 * @param options.armX  Map arm id -> x along the line.
 * @param options.joints arm id -> { shoulder, elbow } objects, or null.
 * @returns detach function.
 */
export function attachArmAnimation({
  playback,
  actors,
  anchors,
  armX,
  joints,
}) {
  const sauce = new MeshStandardMaterial({ color: '#b8321f', roughness: 0.7 });
  const cheese = new MeshStandardMaterial({ color: '#f1d98a', roughness: 0.6 });
  const toppingMaterials = TOPPING_COLOURS.map(
    (color) => new MeshStandardMaterial({ color, roughness: 0.6 })
  );
  const sauceDisc = new CylinderGeometry(0.31, 0.31, 0.006, 32);
  const cheeseDisc = new CylinderGeometry(0.27, 0.27, 0.006, 24);
  const piece = new SphereGeometry(0.035, 10, 8);
  const tweens = [];
  const add = (tween) => {
    tweens.push(tween);
    return tween;
  };
  const top = CRUST_THICKNESS / 2;

  const armJoints = (armId) => {
    const found = joints(armId);
    if (!found?.shoulder || !found?.elbow) return null;
    for (const joint of [found.shoulder, found.elbow]) {
      if (joint.userData.restX === undefined)
        joint.userData.restX = joint.rotation.x;
    }
    return found;
  };

  /** Hidden ingredient meshes of one BOM entry, on the crust. */
  const ingredient = (actor, pizzaId, step, toppingIndex) => {
    const meshes = [];
    if (step.role === ComponentRole.SAUCE) {
      meshes.push(new Mesh(sauceDisc, sauce));
      meshes[0].position.y = top + 0.003;
    } else if (step.role === ComponentRole.CHEESE) {
      meshes.push(new Mesh(cheeseDisc, cheese));
      meshes[0].position.y = top + 0.008;
    } else {
      const material = toppingMaterials[toppingIndex % toppingMaterials.length];
      for (let i = 0; i < PIECES_PER_TOPPING; i += 1) {
        const angle =
          scatter(`${pizzaId}:${step.componentId}`, i) * Math.PI * 2;
        const radius =
          0.05 + scatter(`${pizzaId}:${step.componentId}:r`, i) * 0.2;
        const mesh = new Mesh(piece, material);
        mesh.position.set(
          Math.cos(angle) * radius,
          top + 0.02,
          Math.sin(angle) * radius
        );
        mesh.scale.y = 0.5;
        meshes.push(mesh);
      }
    }
    for (const mesh of meshes) {
      mesh.name = `ingredient-${step.componentId}`;
      mesh.visible = false;
      mesh.castShadow = true;
      actor.add(mesh);
    }
    return meshes;
  };

  const buildSteps = (schedule, simTime) => {
    const pizza = playback.pizzas.get(schedule.pizzaId);
    const actor = actors.get(schedule.pizzaId);
    if (!pizza || !actor) return;
    let toppingIndex = 0;
    for (const step of depositionSchedule(
      schedule,
      pizza,
      playback.mapping.arms,
      armX,
      anchors
    )) {
      const meshes = ingredient(
        actor,
        schedule.pizzaId,
        step,
        step.role === ComponentRole.TOPPING ? toppingIndex++ : 0
      );
      const show = () => meshes.forEach((mesh) => (mesh.visible = true));
      const found = armJoints(step.armId);
      const half = ms(step.dip / 2);
      if (!found) {
        // No arm model mounted: the ingredient still appears at its instant.
        if (step.at <= simTime) show();
        else
          add(
            new Tween({}, playback.tweens)
              .to({}, 0)
              .onComplete(show)
              .start(ms(step.at))
          );
        continue;
      }
      const { shoulder, elbow } = found;
      const restS = shoulder.userData.restX;
      const restE = elbow.userData.restX;
      const up = add(
        new Tween({ t: 1 }, playback.tweens)
          .to({ t: 0 }, half)
          .easing(Easing.Quadratic.InOut)
          .onUpdate(({ t }) => {
            shoulder.rotation.x = restS + DIP_ANGLE * t;
            elbow.rotation.x = restE - DIP_ANGLE * t;
          })
      );
      add(
        new Tween({ t: 0 }, playback.tweens)
          .to({ t: 1 }, half)
          .easing(Easing.Quadratic.InOut)
          .onUpdate(({ t }) => {
            shoulder.rotation.x = restS + DIP_ANGLE * t;
            elbow.rotation.x = restE - DIP_ANGLE * t;
          })
          .onComplete(show) // the nozzle is down: the ingredient is on the crust
          .chain(up)
          .start(ms(step.at) - half)
      );
    }
  };

  const clear = () => {
    for (const tween of tweens) playback.tweens.remove(tween);
    tweens.length = 0;
    for (const armId of armX.keys()) {
      const found = armJoints(armId);
      if (found) {
        found.shoulder.rotation.x = found.shoulder.userData.restX;
        found.elbow.rotation.x = found.elbow.userData.restX;
      }
    }
  };

  const off = playback.onEvent((event) => {
    if (event.type !== ViewerEventType.PLAN_LOADED) return;
    clear();
    const { plan, simTime } = event;
    for (const schedule of beltSchedule(
      plan.activities,
      plan.dispatchSequence,
      anchors
    ).values()) {
      buildSteps(schedule, simTime);
    }
  });

  return () => {
    off();
    clear();
    for (const resource of [
      sauce,
      cheese,
      ...toppingMaterials,
      sauceDisc,
      cheeseDisc,
      piece,
    ]) {
      resource.dispose();
    }
  };
}
