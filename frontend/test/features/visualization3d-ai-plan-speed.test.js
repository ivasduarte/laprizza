import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Tween } from '@tweenjs/tween.js';
import { createFrameStepper } from '../../src/features/visualization3d/playback/frame-stepper.js';
import { createKitchenPlayback } from '../../src/features/visualization3d/playback/kitchen-playback.js';
import {
  ViewerEventType as E,
  ViewerStatus,
} from '../../src/features/visualization3d/playback/kitchen-viewer-api.js';
import { SPEED_PRESETS } from '../../src/features/visualization3d/playback/simulation-clock.js';
import { sharedExample } from '../support/schedule-example.js';

/** WEB11.6: the shared clock and the speed factor with the AI plan of the shared example. */

const line = JSON.parse(
  readFileSync(
    new URL(
      '../../../backend/test/domain/fixtures/assembly-line-configurations/valid-vis03-line.json',
      import.meta.url
    )
  )
);
const ELEMENT_OF = {
  'emp-1': 'counter-01',
  'emp-2': 'platform-01',
  'oven-1': 'oven-01',
  'oven-2': 'oven-02',
};
const FRAME = 1 / 60;
const WORK = new Set([
  E.ASSEMBLY_STARTED,
  E.ASSEMBLY_FINISHED,
  E.COOKING_STARTED,
  E.PIZZA_READY,
]);

function playing() {
  const example = sharedExample();
  const { kitchenConfiguration, queue } = example.snapshot;
  const viewer = createKitchenPlayback({
    kitchen: {
      id: kitchenConfiguration.id,
      content: {
        resourceConfigVersion: kitchenConfiguration.resourceConfigVersion,
        elements: [{ id: 'oven-02', type: 'equipment' }],
        operationalResources: kitchenConfiguration.operationalResources.map(
          (resource) => ({ ...resource, elementId: ELEMENT_OF[resource.id] })
        ),
      },
    },
    assemblyLine: { content: line },
  });
  const work = [];
  viewer.onEvent((event) => WORK.has(event.type) && work.push(event));
  viewer.upsertPizzas(queue.pizzas);
  assert.equal(viewer.loadPlan(example.result).ok, true);
  return { viewer, work, example };
}

/** Real seconds until `done()`, drawing 60 frames per second. */
function realSecondsUntil(viewer, done) {
  let frames = 0;
  while (!done()) {
    viewer.frame(FRAME);
    frames += 1;
    assert.ok(frames < 100_000, 'the playback never got there');
  }
  return frames * FRAME;
}

describe('AI plan playback speed (WEB11)', () => {
  it('shows a planned 60 s bake in 6 real seconds at 10x', () => {
    const { viewer, example } = playing();
    const { cooking } = example.result.activities.find(
      ({ pizzaId }) => pizzaId === 'ord-0002-0-0'
    );
    assert.equal(cooking.duration, 60);
    viewer.setSpeed(10);
    realSecondsUntil(viewer, () => viewer.simTime >= cooking.startOffset);
    const bake = realSecondsUntil(
      viewer,
      () => viewer.simTime >= cooking.endOffset
    );
    assert.ok(Math.abs(bake - 6) <= 2 * FRAME, `${bake} s`);
  });

  it('plays the same work at the same planned instants at every speed', () => {
    const runs = SPEED_PRESETS.map((speed) => {
      const { viewer, work } = playing();
      viewer.setSpeed(speed);
      const real = realSecondsUntil(
        viewer,
        () => viewer.getState().status === ViewerStatus.FINISHED
      );
      assert.ok(Math.abs(real * speed - 156) <= speed * 2 * FRAME);
      return work;
    });
    assert.ok(runs[0].length > 0);
    for (const run of runs) assert.deepEqual(run, runs[0]);
  });

  it('keeps the work when the speed changes and the playback pauses on the way', () => {
    const steady = playing();
    realSecondsUntil(
      steady.viewer,
      () => steady.viewer.getState().status === ViewerStatus.FINISHED
    );
    const { viewer, work } = playing();
    for (const speed of [20, 1, 5, 60, 2, 10]) {
      viewer.setSpeed(speed);
      const from = viewer.simTime;
      viewer.pause();
      viewer.frame(FRAME);
      assert.equal(viewer.simTime, from);
      viewer.resume();
      for (let i = 0; i < 30; i += 1) viewer.frame(FRAME);
    }
    realSecondsUntil(
      viewer,
      () => viewer.getState().status === ViewerStatus.FINISHED
    );
    assert.deepEqual(work, steady.work);
  });

  it('moves everything with one clock: activities in parallel keep their distance', () => {
    const { viewer } = playing();
    const seen = [];
    for (const [duration, target] of [
      [55, {}],
      [63, {}],
    ]) {
      target.progress = 0;
      seen.push([duration, target]);
      viewer.tweens.add(
        new Tween(target).to({ progress: 1 }, duration * 1000).start(0)
      );
    }
    viewer.setSpeed(20);
    for (let i = 0; i < 90; i += 1) viewer.frame(FRAME);
    for (const [duration, { progress }] of seen)
      assert.ok(Math.abs(progress - viewer.simTime / duration) < 1e-9);
  });

  it('never changes the plan: times, units, objective and inputs stay as received', () => {
    const { viewer, example } = playing();
    viewer.setSpeed(20);
    realSecondsUntil(
      viewer,
      () => viewer.getState().status === ViewerStatus.FINISHED
    );
    assert.deepEqual(example, sharedExample());
    assert.equal(viewer.plan, example.result);
  });
});

describe('frame stepper (WEB11)', () => {
  it('starts and resumes at the exact instant, however long nothing was drawn', () => {
    const { viewer } = playing();
    const step = createFrameStepper(viewer);
    viewer.setSpeed(20);
    assert.equal(step(30), true); // the models took 30 s to load
    assert.equal(viewer.simTime, 0);
    step(FRAME);
    const at = viewer.simTime;
    assert.ok(at > 0);

    viewer.pause();
    assert.equal(step(FRAME), false);
    viewer.resume();
    assert.equal(step(60), true); // paused for a minute
    assert.equal(viewer.simTime, at);
    step(FRAME);
    assert.ok(Math.abs(viewer.simTime - at - 20 * FRAME) < 1e-9);
  });
});
