import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Group } from 'three';
import { createKitchenPlayback } from '../../src/features/visualization3d/playback/kitchen-playback.js';
import { beltSchedule } from '../../src/features/visualization3d/playback/belt-schedule.js';
import {
  CRUST_RADIUS,
  lineAnchors,
} from '../../src/features/visualization3d/playback/line-geometry.js';
import {
  OFF_LINE_SLOT_HEIGHT,
  OVEN_MOUTH_X,
  SLOT_SPACING,
  kitchenOvenAnchors,
  kitchenToLine,
  ovenAnchors,
} from '../../src/features/visualization3d/playback/oven-geometry.js';
import { buildSceneMapping } from '../../src/features/visualization3d/playback/scene-mapping.js';
import { createPizzaActors } from '../../src/features/visualization3d/playback/animations/pizza-actors.js';
import { attachBeltAnimation } from '../../src/features/visualization3d/playback/animations/belt-animation.js';
import {
  MAX_TRANSFER,
  OFF_LINE_ARC_SHARE,
  TRANSFER_ARC,
  arcPoint,
  attachOvenAnimation,
  pathPoint,
  transferPath,
  transferWindow,
} from '../../src/features/visualization3d/playback/animations/oven-animation.js';
import { waitingExample } from '../support/schedule-example.js';

const readJson = (path) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url)));
const example = waitingExample();
// VIS03 line: oven-01 at (3.9, 0.9, 0.7), mouth facing the belt.
const line = {
  content: readJson(
    '../../../backend/test/domain/fixtures/assembly-line-configurations/valid-vis03-line.json'
  ),
};
// Example plan: P1 oven-1#1 73-153, P2 oven-1#2 63-153, P3 oven-2#1 96-156.
const P1 = 'ord-0001-0-0';
const P2 = 'ord-0001-1-0';
const P3 = 'ord-0002-0-0';
/** oven-1 is the line oven; oven-2 is placed elsewhere in the kitchen. */
const kitchen = {
  id: 'kc-demo',
  content: {
    resourceConfigVersion: 3,
    elements: [{ id: 'stone-oven-01', type: 'equipment' }],
    operationalResources:
      example.snapshot.kitchenConfiguration.operationalResources.map((r) => ({
        ...r,
        elementId:
          { 'oven-1': 'oven-01', 'oven-2': 'stone-oven-01' }[r.id] ??
          'counter-01',
      })),
  },
};
const close = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

const setup = () => {
  const playback = createKitchenPlayback({ kitchen, assemblyLine: line });
  const actors = createPizzaActors(new Group());
  const anchors = lineAnchors(line.content.elements, playback.mapping);
  const ovens = new Map(
    [...playback.mapping.ovens].map(([id, oven]) => [
      id,
      ovenAnchors(oven, line.content.elements),
    ])
  );
  const panel = new Group();
  attachBeltAnimation({ playback, actors, anchors });
  const detach = attachOvenAnimation({
    playback,
    actors,
    anchors,
    ovens,
    panel,
  });
  playback.upsertPizzas(structuredClone(example.snapshot.queue.pizzas));
  const schedules = beltSchedule(
    example.result.activities,
    example.result.dispatchSequence,
    anchors
  );
  const slot = (oven, n) => panel.getObjectByName(`oven-slot-${oven}-${n}`);
  return { playback, actors, anchors, ovens, panel, detach, schedules, slot };
};
const playTo = (playback, simTime) => {
  playback.setSpeed(20);
  while (playback.simTime < simTime - 1e-9) {
    playback.frame(Math.min(0.01, (simTime - playback.simTime) / 20));
  }
};
const progressOf = (slot) => {
  const fill = slot.getObjectByName('slot-progress');
  return fill.visible ? fill.scale.x : 0;
};

describe('oven geometry (VIS08)', () => {
  const { ovens } = setup();
  const oven = ovens.get('oven-1');

  it('puts the transfer target right in front of the oven mouth', () => {
    assert.ok(close(oven.mouth.x, 3.9 + OVEN_MOUTH_X - CRUST_RADIUS));
    assert.ok(close(oven.mouth.z, 0.7));
    assert.ok(oven.mouth.y > 0.9 + 0.4); // above the stone base
  });

  it('has one indicator per slot, centred over the oven', () => {
    assert.equal(oven.slots.length, 2);
    assert.ok(close(oven.slots[1].x - oven.slots[0].x, SLOT_SPACING));
    assert.ok(close((oven.slots[0].x + oven.slots[1].x) / 2, 3.9));
  });

  it('leaves ovens placed outside the line to VIS08.10b', () => {
    assert.equal(ovens.get('oven-2'), null);
  });
});

describe('transfer into the oven (VIS08)', () => {
  it('takes a short share of the cooking time, at most MAX_TRANSFER seconds', () => {
    assert.deepEqual(transferWindow({ startOffset: 10, duration: 5 }), {
      start: 10,
      duration: 1,
    });
    assert.equal(
      transferWindow({ startOffset: 55, duration: 80 }).duration,
      MAX_TRANSFER
    );
  });

  it('arcs over the belt between its ends', () => {
    const from = { x: 0, y: 1, z: 0 };
    const to = { x: 2, y: 1, z: 0 };
    assert.deepEqual(arcPoint(from, to, 0), from);
    assert.deepEqual(arcPoint(from, to, 1), to);
    assert.ok(close(arcPoint(from, to, 0.5).y, 1 + TRANSFER_ARC));
  });

  it('carries the crust from the belt into its oven at the planned cooking start', () => {
    const { playback, actors, ovens } = setup();
    playback.loadPlan(structuredClone(example.result));
    const oven = ovens.get('oven-1');
    playTo(playback, 73 + MAX_TRANSFER / 2);
    const p1 = actors.get(P1);
    assert.equal(p1.visible, true);
    assert.ok(p1.position.y > oven.mouth.y); // on its arc
    playTo(playback, 73 + MAX_TRANSFER + 0.1);
    assert.equal(p1.visible, false); // inside the oven
    assert.ok(close(p1.position.x, oven.inside.x));
  });

  it('takes a crust off the belt for an oven placed outside the line', () => {
    const { playback, actors } = setup();
    playback.loadPlan(structuredClone(example.result));
    playTo(playback, 96.1); // P3 cooks in oven-2 from 96 s
    assert.equal(actors.get(P3).visible, false);
  });
});

describe('transfer path to an oven beside the line (VIS08)', () => {
  // Line with a second oven beside the first and a branch belt to it.
  const sideLine = [
    ...line.content.elements,
    {
      id: 'conveyor-02',
      type: 'conveyor-belt',
      position: { x: 2.85, y: 0.9, z: 1.7 },
      rotation: { x: 0, y: 90, z: 0 },
      scale: { x: 1.4, y: 1, z: 1 },
    },
    {
      id: 'oven-02',
      type: 'wood-fired-oven',
      position: { x: 3.9, y: 0.9, z: 2.05 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    },
  ];
  const mapping = buildSceneMapping({ lineElements: sideLine });
  const anchors = lineAnchors(sideLine, mapping);
  const side = ovenAnchors({ elementId: 'oven-02', capacity: 2 }, sideLine);
  const inLine = ovenAnchors({ elementId: 'oven-01', capacity: 2 }, sideLine);
  const from = { x: 1.5, y: anchors.beltY, z: anchors.beltZ };

  it('keeps the longest belt as the main belt, not the branch', () => {
    assert.equal(mapping.line.conveyor, 'conveyor-01');
  });

  it('reaches an oven in line with the belt in one arc', () => {
    const path = transferPath(from, anchors, inLine.mouth);
    assert.equal(path.length, 1);
    assert.equal(path[0].arc, true);
  });

  it('goes to the end of the belt, along the branch, then into the mouth', () => {
    const path = transferPath(from, anchors, side.mouth);
    assert.deepEqual(
      path.map((leg) => [leg.to.x, leg.to.z, leg.arc]),
      [
        [anchors.endX, anchors.beltZ, true],
        [anchors.endX, side.mouth.z, false],
        [side.mouth.x, side.mouth.z, false],
      ]
    );
  });

  it('moves continuously from the belt to the mouth, flat on the branch', () => {
    const path = transferPath(from, anchors, side.mouth);
    assert.deepEqual(pathPoint(path, 0), from);
    const end = pathPoint(path, 1);
    assert.ok(close(end.x, side.mouth.x) && close(end.z, side.mouth.z));
    let previous = pathPoint(path, 0);
    for (let t = 0.01; t <= 1; t += 0.01) {
      const point = pathPoint(path, t);
      const step = Math.hypot(point.x - previous.x, point.z - previous.z);
      assert.ok(step < 0.2, `jump at ${t}`);
      if (point.z > anchors.beltZ + 0.05 && point.x < anchors.endX + 1e-6) {
        assert.ok(close(point.y, anchors.beltY)); // on the branch belt
      }
      previous = point;
    }
  });
});

describe('oven placed elsewhere in the kitchen (VIS08)', () => {
  // The kitchen of the browser test places the line at z -7.5 (no rotation).
  const placement = {
    position: { x: 0, y: 0, z: -7.5 },
    rotation: { x: 0, y: 0, z: 0 },
  };
  const stone = {
    id: 'stone-oven-01',
    type: 'equipment',
    position: { x: 3.8, y: 0, z: -4.3 },
    scale: { x: 1, y: 1, z: 1 },
  };

  it('converts kitchen points into the line frame', () => {
    const point = kitchenToLine({ x: 3.8, y: 2, z: -4.3 }, placement);
    assert.ok(close(point.x, 3.8) && close(point.y, 2) && close(point.z, 3.2));
  });

  it('takes the line rotation into account', () => {
    // Line turned 90 degrees around y: kitchen +x is line +z.
    const turned = {
      position: { x: 1, y: 0, z: 0 },
      rotation: { x: 0, y: 90, z: 0 },
    };
    const point = kitchenToLine({ x: 1, y: 0, z: -2 }, turned);
    assert.ok(close(point.x, 2) && close(point.z, 0), JSON.stringify(point));
  });

  it('puts the crust on top of the oven and the slots above it', () => {
    const oven = kitchenOvenAnchors(
      { elementId: stone.id, capacity: 2 },
      stone,
      placement,
      2
    );
    assert.equal(oven.offLine, true);
    assert.ok(close(oven.mouth.z, 3.2) && oven.mouth.y > 2);
    assert.equal(oven.slots.length, 2);
    assert.ok(close(oven.slots[0].y, 2 + OFF_LINE_SLOT_HEIGHT));
  });

  it('uses the unit-size convention when the model top is unknown', () => {
    const oven = kitchenOvenAnchors(
      { elementId: stone.id, capacity: 1 },
      stone,
      placement
    );
    assert.ok(oven.mouth.y > 1 && oven.mouth.y < 1.1);
  });

  it('returns null when the oven element does not exist', () => {
    assert.equal(
      kitchenOvenAnchors({ elementId: 'x', capacity: 1 }, undefined, placement),
      null
    );
  });

  it('carries the crust in one high arc that grows with the distance', () => {
    const from = { x: 2.85, y: 1.05, z: 0.7 };
    const oven = kitchenOvenAnchors(
      { elementId: stone.id, capacity: 1 },
      stone,
      placement,
      2
    );
    const path = transferPath(
      from,
      { beltZ: 0.7, endX: 2.85, beltY: 1.05 },
      oven.mouth,
      true
    );
    assert.equal(path.length, 1);
    const distance = Math.hypot(oven.mouth.x - from.x, oven.mouth.z - from.z);
    assert.ok(
      close(
        path[0].height,
        Math.max(TRANSFER_ARC, OFF_LINE_ARC_SHARE * distance)
      )
    );
    assert.deepEqual(pathPoint(path, 1), { ...oven.mouth });
  });

  it('animates the transfer and the slots of an oven elsewhere in the kitchen', () => {
    // oven-2 (P3, 96-156 s) is the stone oven of the kitchen.
    const playback = createKitchenPlayback({ kitchen, assemblyLine: line });
    const actors = createPizzaActors(new Group());
    const anchors = lineAnchors(line.content.elements, playback.mapping);
    const panel = new Group();
    const ovens = new Map([
      [
        'oven-1',
        ovenAnchors(
          playback.mapping.ovens.get('oven-1'),
          line.content.elements
        ),
      ],
      [
        'oven-2',
        kitchenOvenAnchors(
          { elementId: stone.id, capacity: 1 },
          stone,
          placement,
          2
        ),
      ],
    ]);
    attachBeltAnimation({ playback, actors, anchors });
    attachOvenAnimation({ playback, actors, anchors, ovens, panel });
    playback.upsertPizzas(structuredClone(example.snapshot.queue.pizzas));
    playback.loadPlan(structuredClone(example.result));
    playTo(playback, 96 + MAX_TRANSFER / 2);
    const p3 = actors.get(P3);
    assert.equal(p3.visible, true);
    assert.ok(p3.position.y > 2); // over what lies between
    playTo(playback, 126); // half of 96-156
    assert.equal(p3.visible, false);
    assert.ok(
      close(progressOf(panel.getObjectByName('oven-slot-oven-2-1')), 0.5, 1e-3)
    );
  });
});

describe('oven slots (VIS08)', () => {
  it('fills the AI slot over the AI cooking duration', () => {
    const { playback, slot } = setup();
    playback.loadPlan(structuredClone(example.result));
    playTo(playback, 72);
    assert.equal(progressOf(slot('oven-1', 1)), 0);
    playTo(playback, 113); // half of 73-153
    assert.ok(close(progressOf(slot('oven-1', 1)), 0.5, 1e-3));
  });

  it('cooks two pizzas at the same time in one oven, each in its slot', () => {
    const { playback, slot } = setup();
    playback.loadPlan(structuredClone(example.result));
    playTo(playback, 100);
    assert.ok(progressOf(slot('oven-1', 1)) > 0); // P1
    assert.ok(progressOf(slot('oven-1', 2)) > 0); // P2, in parallel
  });

  it('empties the slot and ends the pizza when baking completes', () => {
    const { playback, actors, slot } = setup();
    playback.loadPlan(structuredClone(example.result));
    playTo(playback, 152);
    assert.ok(progressOf(slot('oven-1', 1)) > 0);
    playTo(playback, 154);
    assert.equal(progressOf(slot('oven-1', 1)), 0);
    assert.equal(actors.get(P1), null);
    assert.notEqual(actors.get(P3), null); // still cooking until 156
  });

  it('shows the cooking progress at once when a plan is loaded mid-way', () => {
    const { playback, slot } = setup();
    playback.loadPlan(structuredClone(example.result));
    playTo(playback, 113);
    playback.loadPlan(structuredClone(example.result));
    assert.ok(close(progressOf(slot('oven-1', 1)), 0.5, 1e-3));
  });

  it('removes the indicators on detach', () => {
    const { detach, panel } = setup();
    assert.equal(panel.children.length, 2);
    detach();
    assert.equal(panel.children.length, 0);
  });
});
