import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Group } from 'three';
import { createKitchenPlayback } from '../../src/features/visualization3d/playback/kitchen-playback.js';
import { lineAnchors } from '../../src/features/visualization3d/playback/line-geometry.js';
import { createPizzaActors } from '../../src/features/visualization3d/playback/animations/pizza-actors.js';
import { attachBeltAnimation } from '../../src/features/visualization3d/playback/animations/belt-animation.js';
import {
  MARKER_HEIGHT,
  MARKER_ROWS,
  MARKER_SIZE,
  attachEmployeeMarkers,
  canvasLabel,
  labelOffsets,
} from '../../src/features/visualization3d/playback/animations/employee-markers.js';
import {
  EMPLOYEE_COLOURS,
  buildTimeline,
  shortPizzaId,
  timelineShare,
} from '../../src/features/visualization3d/playback/timeline-model.js';
import {
  assembledExample,
  waitingExample,
} from '../support/schedule-example.js';

const readJson = (path) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url)));
const example = waitingExample();
const line = {
  content: readJson(
    '../../../backend/test/domain/fixtures/assembly-line-configurations/valid-vis03-line.json'
  ),
};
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
// Example: emp-1 P1 0-55, P3 55-96; emp-2 P2 0-63; oven-1#1 P1, oven-1#2 P2, oven-2#1 P3.
const P1 = 'ord-0001-0-0';
const P2 = 'ord-0001-1-0';
const P3 = 'ord-0002-0-0';

const setup = () => {
  const playback = createKitchenPlayback({ kitchen, assemblyLine: line });
  const actors = createPizzaActors(new Group());
  attachBeltAnimation({
    playback,
    actors,
    anchors: lineAnchors(line.content.elements, playback.mapping),
  });
  const labels = [];
  const detach = attachEmployeeMarkers({
    playback,
    actors,
    makeLabel: (text, colour) => {
      labels.push([text, colour]);
      return null;
    },
  });
  playback.upsertPizzas(structuredClone(example.snapshot.queue.pizzas));
  return { playback, actors, labels, detach };
};
const playTo = (playback, simTime) => {
  playback.setSpeed(20);
  while (playback.simTime < simTime - 1e-9) {
    playback.frame(Math.min(0.01, (simTime - playback.simTime) / 20));
  }
};
const marker = (actors, pizzaId) =>
  actors.get(pizzaId)?.children.find((c) => c.name.startsWith('employee-')) ??
  null;

describe('timeline model (VIS08)', () => {
  const { playback } = setup();
  const timeline = buildTimeline(
    example.result,
    playback.mapping,
    (id) => id === P3
  );

  it('has one row per employee and per oven slot, in configuration order', () => {
    assert.deepEqual(
      timeline.rows.map((r) => r.id),
      ['emp-1', 'emp-2', 'oven-1#1', 'oven-1#2', 'oven-2#1']
    );
    assert.equal(timeline.rows[0].colour, EMPLOYEE_COLOURS[0]);
    assert.equal(timeline.rows[2].colour, null);
  });

  it('places the AI activity intervals on the rows of their resources', () => {
    const bars = (id) =>
      timeline.rows
        .find((r) => r.id === id)
        .bars.map((b) => [b.label, b.start, b.end]);
    assert.deepEqual(bars('emp-1'), [
      ['0001-0-0', 0, 55],
      ['0002-0-0', 55, 96],
    ]);
    assert.deepEqual(bars('oven-1#2'), [['0001-1-0', 63, 153]]);
    assert.equal(timeline.end, 156);
  });

  it('starts at the plan origin: earlier work is cut or left out (WEB11)', () => {
    const plan = structuredClone(example.result);
    Object.assign(plan.activities[0].assembly, {
      startOffset: -60,
      endOffset: -5,
      state: 'completed',
    });
    Object.assign(plan.activities[0].cooking, {
      startOffset: -5,
      endOffset: 75,
      state: 'in_progress',
    });
    const { rows } = buildTimeline(plan, playback.mapping);
    const bars = (id) =>
      rows.find((r) => r.id === id).bars.map((b) => [b.label, b.start, b.end]);
    assert.deepEqual(bars('emp-1'), [['0002-0-0', 55, 96]]);
    assert.deepEqual(bars('oven-1#1'), [['0001-0-0', 0, 75]]);
  });

  it('marks special pizzas', () => {
    const p3 = timeline.rows.find((r) => r.id === 'oven-2#1').bars[0];
    assert.equal(p3.special, true);
  });

  it('places the cursor proportionally and within the timeline', () => {
    assert.equal(timelineShare(78, 156), 0.5);
    assert.equal(timelineShare(500, 156), 1);
    assert.equal(timelineShare(5, 0), 0);
    assert.equal(shortPizzaId('ord-0001-0-0'), '0001-0-0');
    assert.equal(shortPizzaId('sim-3'), 'sim-3');
  });

  it('is empty without a plan', () => {
    assert.deepEqual(buildTimeline(null, playback.mapping).end, 0);
  });
});

describe('employee markers (VIS08)', () => {
  it('shows the employee over the crust only during its planned assembly', () => {
    const { playback, actors } = setup();
    playback.loadPlan(structuredClone(example.result));
    playTo(playback, 1);
    const m1 = marker(actors, P1);
    assert.equal(m1.name, 'employee-emp-1');
    assert.equal(m1.visible, true);
    assert.equal(m1.position.y, MARKER_HEIGHT);
    assert.equal(marker(actors, P3).visible, false); // starts at 55
    playTo(playback, 56);
    assert.equal(m1.visible, false);
    assert.equal(marker(actors, P3).visible, true); // same employee, next pizza
  });

  it('shows parallel employees at the same time', () => {
    const { playback, actors } = setup();
    playback.loadPlan(structuredClone(example.result));
    playTo(playback, 30);
    assert.equal(marker(actors, P1).visible, true);
    assert.equal(marker(actors, P2).visible, true);
    assert.equal(marker(actors, P2).name, 'employee-emp-2');
  });

  it('uses one label per employee, in the timeline colour', () => {
    const { playback, labels } = setup();
    playback.loadPlan(structuredClone(example.result));
    assert.deepEqual(labels, [
      ['emp-1', EMPLOYEE_COLOURS[0]],
      ['emp-2', EMPLOYEE_COLOURS[1]],
    ]);
  });

  it('removes the markers on detach and has no canvas label outside a browser', () => {
    const { playback, actors, detach } = setup();
    playback.loadPlan(structuredClone(example.result));
    detach();
    assert.equal(marker(actors, P1), null);
    assert.equal(canvasLabel('emp-1', '#fff', class {}), null);
  });

  it('keeps both labels apart when the belt is full and the crusts share the entry', () => {
    const { playback, actors } = setup();
    const { snapshot, result } = assembledExample(9);
    playback.upsertPizzas(snapshot.queue.pizzas);
    assert.equal(playback.loadPlan(result).ok, true);
    playTo(playback, 25);
    const [a, b] = [P1, P2].map((id) => actors.get(id).position);
    assert.deepEqual([a.x, a.y], [b.x, b.y]); // both wait at the belt entry
    const [m1, m2] = [P1, P2].map((id) => marker(actors, id));
    assert.equal(m1.visible && m2.visible, true);
    assert.equal(m1.position.y, MARKER_HEIGHT);
    assert.ok(m2.position.y - m1.position.y >= MARKER_SIZE.height);
  });

  it('puts a label back over its crust when it no longer covers another', () => {
    const apart = labelOffsets([
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ]);
    assert.deepEqual(apart, Array(2).fill({ x: 0, y: MARKER_HEIGHT }));
  });

  it('places any number of labels at one point without covering, in a few rows', () => {
    const offsets = labelOffsets(Array(10).fill({ x: 0, y: 1 }));
    offsets.forEach((a, i) =>
      offsets
        .slice(i + 1)
        .forEach((b) =>
          assert.ok(
            Math.abs(a.x - b.x) >= MARKER_SIZE.width ||
              Math.abs(a.y - b.y) >= MARKER_SIZE.height
          )
        )
    );
    assert.equal(new Set(offsets.map(({ y }) => y)).size, MARKER_ROWS);
  });
});
