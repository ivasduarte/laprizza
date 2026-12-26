import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Group, Mesh, Object3D } from 'three';
import { createKitchenPlayback } from '../../src/features/visualization3d/playback/kitchen-playback.js';
import { beltSchedule } from '../../src/features/visualization3d/playback/belt-schedule.js';
import { lineAnchors } from '../../src/features/visualization3d/playback/line-geometry.js';
import { attachOvenAnimation } from '../../src/features/visualization3d/playback/animations/oven-animation.js';
import { ovenAnchors } from '../../src/features/visualization3d/playback/oven-geometry.js';
import { createSimulatedPizza } from '../../src/features/visualization3d/playback/simulated-pizzas.js';
import { createPizzaActors } from '../../src/features/visualization3d/playback/animations/pizza-actors.js';
import {
  RELEASE_TRAVEL,
  SLAT_SPACING,
  attachBeltAnimation,
  runningIntervals,
} from '../../src/features/visualization3d/playback/animations/belt-animation.js';
import { waitingExample } from '../support/schedule-example.js';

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
const close = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const P1 = 'ord-0001-0-0';
const P2 = 'ord-0001-1-0';

const setup = () => {
  const playback = createKitchenPlayback({ kitchen, assemblyLine: line });
  const lineGroup = new Group();
  const release = new Object3D();
  release.position.y = 1.475;
  const belt = new Object3D();
  belt.position.x = 0.5;
  const rollers = new Object3D();
  rollers.add(new Mesh(), new Mesh());
  const actors = createPizzaActors(lineGroup);
  const anchors = lineAnchors(line.content.elements, playback.mapping);
  const detach = attachBeltAnimation({
    playback,
    actors,
    anchors,
    parts: { release: () => release, belt: () => belt, rollers: () => rollers },
  });
  playback.upsertPizzas(structuredClone(example.snapshot.queue.pizzas));
  const schedules = beltSchedule(
    example.result.activities,
    example.result.dispatchSequence,
    anchors
  );
  return {
    playback,
    lineGroup,
    release,
    belt,
    rollers,
    actors,
    anchors,
    detach,
    schedules,
  };
};
/** Plays at 10x until `simTime` (0.01 s real frames = 0.1 s simulated). */
const playTo = (playback, simTime) => {
  playback.setSpeed(10);
  while (playback.simTime < simTime - 1e-9)
    playback.frame(Math.min(0.01, (simTime - playback.simTime) / 10));
};

describe('belt animation (VIS08)', () => {
  it('builds every crust of the plan, hidden until its fall starts', () => {
    const { playback, actors } = setup();
    playback.loadPlan(structuredClone(example.result));
    assert.equal(actors.size, 3);
    assert.equal(actors.get(P1).visible, true); // falls from 0
    assert.equal(actors.get(P2).visible, false); // waits for the platform
  });

  it('falls onto the platform, slides onto the belt and reaches its end on time', () => {
    const { playback, actors, anchors, schedules } = setup();
    playback.loadPlan(structuredClone(example.result));
    const s = schedules.get(P1);
    playTo(playback, s.fallEnd);
    assert.ok(close(actors.get(P1).position.y, anchors.landing.y));
    playTo(playback, s.slideEnd);
    assert.ok(close(actors.get(P1).position.x, anchors.entryX));
    assert.ok(close(actors.get(P1).position.y, anchors.beltY));
    playTo(playback, 30);
    const x = actors.get(P1).position.x;
    assert.ok(x > anchors.entryX && x < anchors.endX); // on its way
    playTo(playback, 54.99); // cooking starts at 55 s
    assert.ok(close(actors.get(P1).position.x, anchors.endX, 0.01));
    playTo(playback, 56);
    // Without the oven animation the crust stays where the belt left it.
    assert.ok(close(actors.get(P1).position.x, anchors.endX));
  });

  it('keeps the second crust behind the first, never through it', () => {
    const { playback, actors } = setup();
    playback.loadPlan(structuredClone(example.result));
    // Until P1 leaves the belt at 55 s, when its cooking starts.
    for (let t = 0; t < 55; t += 0.5) {
      playTo(playback, t);
      const a = actors.get(P1);
      const b = actors.get(P2);
      if (a.visible && b.visible) {
        const apart = Math.abs(a.position.x - b.position.x) >= 0.7 - 0.02;
        const over = b.position.y > a.position.y + 0.02;
        assert.ok(apart || over, `crusts overlap at ${t} s`);
      }
    }
  });

  it('shows the same scene when a plan is loaded in the middle', () => {
    const { playback, actors } = setup();
    playback.loadPlan(structuredClone(example.result));
    playTo(playback, 30);
    const before = actors.get(P1).position.toArray();
    playback.loadPlan(structuredClone(example.result)); // replanning at 30 s
    assert.deepEqual(actors.get(P1).position.toArray(), before);
    assert.equal(actors.size, 3);
  });

  it('pushes the chute down and back for every fall', () => {
    const { playback, release, schedules } = setup();
    playback.loadPlan(structuredClone(example.result));
    const s = schedules.get(P1);
    playTo(playback, (s.fallStart + s.fallEnd) / 2);
    assert.ok(close(release.position.y, 1.475 - RELEASE_TRAVEL, 1e-3));
    playTo(playback, s.fallEnd);
    assert.ok(close(release.position.y, 1.475, 1e-3));
  });

  it('moves the belt slats only while crusts are conveyed', () => {
    const { playback, belt, rollers, schedules } = setup();
    playback.loadPlan(structuredClone(example.result));
    const s = schedules.get(P1);
    playTo(playback, s.conveyStart - 0.5);
    assert.equal(belt.position.x, 0.5);
    playTo(playback, s.conveyStart + 0.5);
    assert.ok(belt.position.x > 0.5 && belt.position.x < 0.5 + SLAT_SPACING);
    assert.notEqual(rollers.children[0].rotation.y, 0);
  });

  it('never overlaps crusts in a standalone run with quick successive clicks', () => {
    // Standalone kitchen of the browser test: 2 employees, one oven with 3 slots.
    const playback = createKitchenPlayback({
      kitchen: {
        id: 'k',
        content: {
          elements: [],
          operationalResources: [
            {
              id: 'emp-1',
              type: 'ASSEMBLY_EMPLOYEE',
              capacity: 1,
              availability: true,
              elementId: 'platform-01',
            },
            {
              id: 'emp-2',
              type: 'ASSEMBLY_EMPLOYEE',
              capacity: 1,
              availability: true,
              elementId: 'counter-01',
            },
            {
              id: 'oven-1',
              type: 'OVEN',
              capacity: 3,
              availability: true,
              elementId: 'oven-01',
            },
          ],
        },
      },
      assemblyLine: line,
    });
    const actors = createPizzaActors(new Group());
    const anchors = lineAnchors(line.content.elements, playback.mapping);
    attachBeltAnimation({ playback, actors, anchors });
    attachOvenAnimation({
      playback,
      actors,
      anchors,
      ovens: new Map(
        [...playback.mapping.ovens].map(([id, oven]) => [
          id,
          ovenAnchors(oven, line.content.elements),
        ])
      ),
      panel: new Group(),
    });
    playback.startStandalone();
    const clicks = [0.5, 1, 1.5, 2, 6, 6.2, 12];
    let next = 1;
    for (let frame = 0; frame < 1000; frame += 1) {
      while (clicks.length && frame * 0.05 >= clicks[0]) {
        clicks.shift();
        playback.upsertPizzas([createSimulatedPizza(next, () => 0.5)]);
        next += 1;
      }
      playback.frame(0.05);
      const visible = Array.from({ length: next - 1 }, (_, i) =>
        actors.get(`sim-${i + 1}`)
      ).filter((actor) => actor?.visible);
      for (let i = 0; i < visible.length; i += 1) {
        for (let j = i + 1; j < visible.length; j += 1) {
          const dx = Math.abs(visible[i].position.x - visible[j].position.x);
          const dy = Math.abs(visible[i].position.y - visible[j].position.y);
          assert.ok(
            dx >= 0.7 - 0.02 || dy > 0.5,
            `crusts overlap at frame ${frame}`
          );
        }
      }
    }
  });

  it('merges the conveying intervals of the crusts', () => {
    assert.deepEqual(
      runningIntervals([
        { conveyStart: 5, conveyEnd: 50 },
        { conveyStart: 10, conveyEnd: 60 },
        { conveyStart: 70, conveyEnd: 80 },
      ]),
      [
        [5, 60],
        [70, 80],
      ]
    );
  });

  it('cleans up the crusts on detach', () => {
    const { playback, actors, detach, lineGroup } = setup();
    playback.loadPlan(structuredClone(example.result));
    playTo(playback, 30);
    detach();
    assert.equal(actors.size, 0);
    assert.equal(lineGroup.children.length, 0);
  });
});
