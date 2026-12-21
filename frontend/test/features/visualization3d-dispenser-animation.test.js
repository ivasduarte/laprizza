import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Group, Object3D } from 'three';
import { createKitchenPlayback } from '../../src/features/visualization3d/playback/kitchen-playback.js';
import {
  AssemblyPhase,
  DROP_FRACTION,
  phaseWindow,
} from '../../src/features/visualization3d/playback/assembly-phases.js';
import {
  BELT_TOP_Y,
  CRUST_RADIUS,
  CRUST_THICKNESS,
  EMPLOYEE_SPOT_SPACING,
  employeeSpot,
  lineAnchors,
} from '../../src/features/visualization3d/playback/line-geometry.js';
import { createPizzaActors } from '../../src/features/visualization3d/playback/animations/pizza-actors.js';
import {
  RELEASE_TRAVEL,
  attachDispenserAnimation,
  dropTiming,
} from '../../src/features/visualization3d/playback/animations/dispenser-animation.js';

const readJson = (path) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url)));
const example = readJson(
  '../../../ai-scheduling/fixtures/schedule-example.json'
);
// VIS03 line: dispenser and platform at (-3.8, 0.9, 0.7).
const line = {
  content: readJson(
    '../../../backend/test/domain/fixtures/assembly-line-configurations/valid-vis03-line.json'
  ),
};
const ELEMENT_OF = {
  'emp-1': 'counter-01',
  'emp-2': 'counter-01',
  'oven-1': 'oven-01',
  'oven-2': 'oven-01',
};
const kitchen = {
  id: 'kc-demo',
  content: {
    resourceConfigVersion: 3,
    elements: [],
    operationalResources:
      example.snapshot.kitchenConfiguration.operationalResources.map((r) => ({
        ...r,
        elementId: ELEMENT_OF[r.id],
      })),
  },
};
const close = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

/** Playback + dispenser animation on a bare three.js line group. */
const setup = () => {
  const playback = createKitchenPlayback({ kitchen, assemblyLine: line });
  const lineGroup = new Group();
  const release = new Object3D();
  release.position.y = 1.475;
  const actors = createPizzaActors(lineGroup);
  const anchors = lineAnchors(line.content.elements, playback.mapping);
  const detach = attachDispenserAnimation({
    playback,
    actors,
    anchors,
    release,
  });
  playback.upsertPizzas(structuredClone(example.snapshot.queue.pizzas));
  return { playback, lineGroup, release, actors, anchors, detach };
};
/** Advances `seconds` of simulated time at normal speed. */
const advance = (playback, seconds) => {
  for (let i = 0; i < Math.round(seconds / 0.05); i += 1) playback.frame(0.05);
};

describe('assembly phases (VIS08)', () => {
  const assembly = { startOffset: 10, duration: 40, endOffset: 50 };

  it('drops the crust in the first part of the planned assembly', () => {
    assert.deepEqual(phaseWindow(assembly, AssemblyPhase.DROP), {
      startMs: 10000,
      endMs: 10000 + 40000 * DROP_FRACTION,
      durationMs: 40000 * DROP_FRACTION,
    });
  });

  it('conveys during the rest, ending exactly at the planned end', () => {
    const convey = phaseWindow(assembly, AssemblyPhase.CONVEY);
    assert.equal(
      convey.startMs,
      phaseWindow(assembly, AssemblyPhase.DROP).endMs
    );
    assert.equal(convey.endMs, 50000);
  });

  it('rejects an unknown phase', () => {
    assert.throws(() => phaseWindow(assembly, 'bake'), RangeError);
  });
});

describe('line geometry (VIS08)', () => {
  const { anchors } = setup();

  it('releases under the dispenser chute and lands on top of the platform', () => {
    assert.ok(close(anchors.release.x, -3.8) && close(anchors.release.z, 0.7));
    assert.ok(close(anchors.release.y, 0.9 + 1.275 - CRUST_THICKNESS / 2));
    assert.ok(close(anchors.landing.y, 0.9 + 0.08 + CRUST_THICKNESS / 2));
  });

  it('places each employee spot on top of the belt, after the platform', () => {
    // Conveyor at y 0.9: the crust lies on the slats, not inside the belt.
    assert.ok(close(anchors.beltY, 0.9 + BELT_TOP_Y + CRUST_THICKNESS / 2));
    assert.ok(close(employeeSpot(anchors, 0).x, -3.8 + EMPLOYEE_SPOT_SPACING));
    assert.ok(
      close(employeeSpot(anchors, 1).x, -3.8 + 2 * EMPLOYEE_SPOT_SPACING)
    );
    assert.ok(close(employeeSpot(anchors, 1).y, anchors.beltY));
    // Neighbouring crusts never touch.
    assert.ok(EMPLOYEE_SPOT_SPACING > 2 * CRUST_RADIUS);
  });
});

describe('drop timing (VIS08)', () => {
  const window = { startMs: 1000, durationMs: 9000 };

  it('cuts the drop window into one slice more than the employees', () => {
    assert.deepEqual(dropTiming(window, 0, 2), {
      fallStartMs: 1000,
      fallMs: 3000,
      slideMs: 3000,
    });
    assert.deepEqual(dropTiming(window, 1, 2), {
      fallStartMs: 4000,
      fallMs: 3000,
      slideMs: 3000,
    });
  });

  it('ends every slide inside the drop window', () => {
    for (const index of [0, 1, 2]) {
      const { fallStartMs, fallMs, slideMs } = dropTiming(window, index, 3);
      assert.ok(
        fallStartMs + fallMs + slideMs <=
          window.startMs + window.durationMs + 1e-9
      );
    }
  });
});

/** Instant (s) when employee `index` of 2 has finished its fall and slide. */
const settled = (assemblySeconds, index) => {
  const { fallStartMs, fallMs, slideMs } = dropTiming(
    { startMs: 0, durationMs: assemblySeconds * DROP_FRACTION * 1000 },
    index,
    2
  );
  return (fallStartMs + fallMs + slideMs) / 1000;
};

describe('dispenser animation (VIS08)', () => {
  it('drops each crust onto the platform, then slides it to its employee spot', () => {
    const { playback, actors, anchors } = setup();
    playback.loadPlan(structuredClone(example.result));
    playback.frame(0.05);
    // P1 (emp-1) and P2 (emp-2) start at 0: both actors exist, only P1 is falling.
    assert.equal(actors.size, 2);
    const p1 = actors.get('ord-0001-0-0');
    const p2 = actors.get('ord-0001-1-0');
    assert.equal(p1.visible, true);
    assert.equal(p2.visible, false); // waits until P1 has left the platform
    assert.ok(close(p1.position.x, anchors.release.x)); // falls straight down
    assert.ok(p1.position.y < anchors.release.y);

    advance(playback, settled(63, 1));
    assert.deepEqual(
      p1.position.toArray(),
      Object.values(employeeSpot(anchors, 0))
    );
    assert.deepEqual(
      p2.position.toArray(),
      Object.values(employeeSpot(anchors, 1))
    );
    assert.equal(p2.visible, true);
  });

  it('never has two crusts on the platform at the same time', () => {
    const { playback, actors, anchors } = setup();
    playback.loadPlan(structuredClone(example.result));
    for (let i = 0; i < 250; i += 1) {
      playback.frame(0.05);
      // A crust is on the platform when it is down there and within a diameter.
      const near = ['ord-0001-0-0', 'ord-0001-1-0']
        .map((id) => actors.get(id))
        .filter((a) => a.visible)
        .filter(
          (a) =>
            Math.abs(a.position.x - anchors.landing.x) < 2 * CRUST_RADIUS &&
            Math.abs(a.position.y - anchors.landing.y) < 0.1
        );
      assert.ok(near.length <= 1, `two crusts on the platform at frame ${i}`);
    }
  });

  it('falls with the planned timing at any playback speed', () => {
    const { playback, actors, anchors } = setup();
    playback.loadPlan(structuredClone(example.result));
    playback.setSpeed(10);
    playback.frame(0.05); // 0.5 s into P1's fall (slice of 55 x 0.15 / 3 s)
    const fraction = 0.5 / ((55 * DROP_FRACTION) / 3);
    const expected =
      anchors.release.y +
      (anchors.landing.y - anchors.release.y) * fraction * fraction;
    assert.ok(close(actors.get('ord-0001-0-0').position.y, expected));
  });

  it('pushes the chute down and back during each fall', () => {
    const { playback, release } = setup();
    playback.loadPlan(structuredClone(example.result));
    const fallSeconds = (55 * DROP_FRACTION) / 3;
    advance(playback, fallSeconds / 2);
    assert.ok(close(release.position.y, 1.475 - RELEASE_TRAVEL, 1e-3));
    advance(playback, fallSeconds / 2);
    assert.ok(close(release.position.y, 1.475, 1e-3));
  });

  it('shows a crust already on its spot when a plan is loaded after its drop', () => {
    const { playback, actors, anchors } = setup();
    playback.loadPlan(structuredClone(example.result));
    advance(playback, 20);
    playback.loadPlan(structuredClone(example.result)); // replanning at 20 s
    playback.frame(0.01);
    const p1 = actors.get('ord-0001-0-0');
    assert.deepEqual(
      p1.position.toArray(),
      Object.values(employeeSpot(anchors, 0))
    );
    assert.equal(p1.visible, true);
    assert.equal(actors.size, 2); // no duplicated crust
  });

  it('starts the next assembly of an employee with a new crust', () => {
    const { playback, actors } = setup();
    playback.loadPlan(structuredClone(example.result));
    advance(playback, 56); // P3 starts at 55 on emp-1
    assert.ok(actors.get('ord-0002-0-0'));
  });

  it('stops reacting once detached and frees the actors', () => {
    const { playback, actors, detach, lineGroup } = setup();
    detach();
    playback.loadPlan(structuredClone(example.result));
    advance(playback, 1);
    assert.equal(actors.size, 0);
    actors.ensure('x');
    actors.dispose();
    assert.equal(lineGroup.children.length, 0);
  });
});
