import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Group, Object3D } from 'three';
import { createKitchenPlayback } from '../../src/features/visualization3d/playback/kitchen-playback.js';
import {
  beltSchedule,
  beltX,
} from '../../src/features/visualization3d/playback/belt-schedule.js';
import { lineAnchors } from '../../src/features/visualization3d/playback/line-geometry.js';
import {
  MAX_DIP,
  MIN_DIP,
  depositionSchedule,
} from '../../src/features/visualization3d/playback/deposition-schedule.js';
import { createPizzaActors } from '../../src/features/visualization3d/playback/animations/pizza-actors.js';
import { attachBeltAnimation } from '../../src/features/visualization3d/playback/animations/belt-animation.js';
import {
  DIP_ANGLE,
  PIECES_PER_TOPPING,
  attachArmAnimation,
  scatter,
} from '../../src/features/visualization3d/playback/animations/arm-animation.js';
import { waitingExample } from '../support/schedule-example.js';

const readJson = (path) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url)));
const example = waitingExample();
// VIS03 line: arm-01..arm-06 at x -2.5, -1.5, ..., 2.5 (sauce, cheese, toppings in pairs).
const line = {
  content: readJson(
    '../../../backend/test/domain/fixtures/assembly-line-configurations/valid-vis03-line.json'
  ),
};
const armX = new Map(
  line.content.elements
    .filter((e) => e.type === 'robotic-arm')
    .map((e) => [e.id, e.position.x])
);
const kitchen = {
  id: 'kc-demo',
  content: {
    resourceConfigVersion: 3,
    elements: [],
    operationalResources:
      example.snapshot.kitchenConfiguration.operationalResources.map((r) => ({
        ...r,
        elementId: r.type === 'OVEN' ? 'oven-01' : 'counter-01',
      })),
  },
};
const close = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const P1 = 'ord-0001-0-0'; // dough, tomato, mozzarella, ham, olives

const setup = ({ withArms = true } = {}) => {
  const playback = createKitchenPlayback({ kitchen, assemblyLine: line });
  const actors = createPizzaActors(new Group());
  const anchors = lineAnchors(line.content.elements, playback.mapping);
  const joints = new Map(
    [...armX.keys()].map((id) => [
      id,
      { shoulder: new Object3D(), elbow: new Object3D() },
    ])
  );
  attachBeltAnimation({ playback, actors, anchors });
  const detach = attachArmAnimation({
    playback,
    actors,
    anchors,
    armX,
    joints: (id) => (withArms ? joints.get(id) : null),
  });
  playback.upsertPizzas(structuredClone(example.snapshot.queue.pizzas));
  const schedules = beltSchedule(
    example.result.activities,
    example.result.dispatchSequence,
    anchors
  );
  const steps = depositionSchedule(
    schedules.get(P1),
    playback.pizzas.get(P1),
    playback.mapping.arms,
    armX,
    anchors
  );
  return { playback, actors, anchors, joints, detach, schedules, steps };
};
const playTo = (playback, simTime) => {
  playback.setSpeed(10);
  while (playback.simTime < simTime - 1e-9) {
    playback.frame(Math.min(0.01, (simTime - playback.simTime) / 10));
  }
};
const visibleIngredients = (actor) =>
  actor.children
    .filter((c) => c.name.startsWith('ingredient-') && c.visible)
    .map((c) => c.name);

describe('deposition schedule (VIS08)', () => {
  const { steps, schedules, anchors } = setup();

  it('deposits sauce, cheese and each topping once, in role order along the line', () => {
    assert.deepEqual(
      steps.map((s) => [s.componentId, s.armId]),
      [
        ['c-tomato', 'arm-01'],
        ['c-mozzarella', 'arm-03'],
        ['c-ham', 'arm-05'],
        ['c-olives', 'arm-06'],
      ]
    );
    for (let i = 1; i < steps.length; i += 1)
      assert.ok(steps[i].at > steps[i - 1].at);
  });

  it('deposits when the crust is right under the arm', () => {
    for (const step of steps) {
      assert.ok(
        close(beltX(schedules.get(P1), anchors, step.at), armX.get(step.armId))
      );
    }
  });

  it('dips for a bounded share of the time the crust is under the arm', () => {
    for (const step of steps)
      assert.ok(step.dip >= MIN_DIP && step.dip <= MAX_DIP);
  });

  it('uses only the arms a queued crust reaches before it stops', () => {
    // A crust stopping at x 2.0 never passes under arm-06 (x 2.5).
    const stopped = { ...schedules.get(P1), targetX: 2.0 };
    const queued = depositionSchedule(
      stopped,
      {
        components: [
          { id: 'a', role: 'TOPPING' },
          { id: 'b', role: 'TOPPING' },
        ],
      },
      new Map([['TOPPING', ['arm-05', 'arm-06']]]),
      armX,
      anchors
    );
    assert.deepEqual(
      queued.map((s) => s.armId),
      ['arm-05', 'arm-05']
    );
  });

  it('skips the dough, which comes from the dispenser', () => {
    assert.ok(steps.every((s) => s.role !== 'DOUGH'));
  });

  it('scatters toppings deterministically', () => {
    assert.equal(scatter('p:c', 3), scatter('p:c', 3));
    assert.notEqual(scatter('p:c', 3), scatter('p:c', 4));
  });
});

describe('arm animation (VIS08)', () => {
  it('dips the arm over the crust and puts the ingredient on it', () => {
    const { playback, actors, joints, steps } = setup();
    playback.loadPlan(structuredClone(example.result));
    const sauce = steps[0];
    const { shoulder, elbow } = joints.get(sauce.armId);
    playTo(playback, sauce.at - sauce.dip);
    assert.equal(shoulder.rotation.x, 0);
    assert.deepEqual(visibleIngredients(actors.get(P1)), []);
    playTo(playback, sauce.at);
    assert.ok(close(shoulder.rotation.x, DIP_ANGLE, 1e-3));
    assert.ok(close(elbow.rotation.x, -DIP_ANGLE, 1e-3)); // nozzle stays vertical
    playTo(playback, sauce.at + 0.01); // the nozzle has reached the crust
    assert.deepEqual(visibleIngredients(actors.get(P1)), [
      'ingredient-c-tomato',
    ]);
    playTo(playback, sauce.at + sauce.dip);
    assert.ok(close(shoulder.rotation.x, 0, 1e-3));
  });

  it('completes the pizza by the end of its assembly', () => {
    const { playback, actors } = setup();
    playback.loadPlan(structuredClone(example.result));
    playTo(playback, 54.9);
    const names = visibleIngredients(actors.get(P1));
    assert.equal(names.filter((n) => n === 'ingredient-c-tomato').length, 1);
    assert.equal(
      names.filter((n) => n === 'ingredient-c-mozzarella').length,
      1
    );
    assert.equal(
      names.filter((n) => n === 'ingredient-c-ham').length,
      PIECES_PER_TOPPING
    );
    assert.equal(
      names.filter((n) => n === 'ingredient-c-olives').length,
      PIECES_PER_TOPPING
    );
  });

  it('shows the ingredients already deposited when a plan is loaded mid-way', () => {
    const { playback, actors, steps } = setup();
    playback.loadPlan(structuredClone(example.result));
    playTo(playback, steps[1].at + 1); // sauce and cheese deposited
    playback.loadPlan(structuredClone(example.result));
    assert.deepEqual(visibleIngredients(actors.get(P1)).sort(), [
      'ingredient-c-mozzarella',
      'ingredient-c-tomato',
    ]);
  });

  it('still shows the ingredients when the arm models are not mounted', () => {
    const { playback, actors, steps } = setup({ withArms: false });
    playback.loadPlan(structuredClone(example.result));
    playTo(playback, steps[0].at + 0.1);
    assert.deepEqual(visibleIngredients(actors.get(P1)), [
      'ingredient-c-tomato',
    ]);
  });

  it('puts the arms back at rest on detach', () => {
    const { playback, joints, steps, detach } = setup();
    playback.loadPlan(structuredClone(example.result));
    playTo(playback, steps[0].at);
    detach();
    assert.equal(joints.get(steps[0].armId).shoulder.rotation.x, 0);
  });
});
