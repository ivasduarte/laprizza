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
  CRUST_THICKNESS,
  EMPLOYEE_SPOT_SPACING,
  employeeSpot,
  lineAnchors,
} from '../../src/features/visualization3d/playback/line-geometry.js';
import { createPizzaActors } from '../../src/features/visualization3d/playback/animations/pizza-actors.js';
import {
  RELEASE_TRAVEL,
  attachDispenserAnimation,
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

  it('gives each assembly employee its own spot along the line', () => {
    assert.ok(close(employeeSpot(anchors, 0).x, -3.8));
    assert.ok(close(employeeSpot(anchors, 1).x, -3.8 + EMPLOYEE_SPOT_SPACING));
  });
});

describe('dispenser animation (VIS08)', () => {
  it('drops one crust per started assembly onto the employee spot', () => {
    const { playback, actors, anchors } = setup();
    playback.loadPlan(structuredClone(example.result));
    // P1 (emp-1, 55 s) and P2 (emp-2, 63 s) start at 0: two crusts, in parallel.
    advance(playback, 0.05);
    assert.equal(actors.size, 2);
    const p1 = actors.get('ord-0001-0-0');
    assert.ok(p1.position.y > anchors.landing.y); // still falling
    advance(playback, 55 * DROP_FRACTION);
    assert.ok(close(p1.position.y, anchors.landing.y));
    assert.ok(close(p1.position.x, employeeSpot(anchors, 0).x));
    advance(playback, (63 - 55) * DROP_FRACTION); // P2's drop is longer (63 s)
    const p2 = actors.get('ord-0001-1-0');
    assert.ok(close(p2.position.x, employeeSpot(anchors, 1).x)); // never overlaps P1
  });

  it('falls with the planned timing at any playback speed', () => {
    const { playback, actors, anchors } = setup();
    playback.loadPlan(structuredClone(example.result));
    playback.setSpeed(10);
    playback.frame(0.05); // 0.5 s of the 8.25 s drop of P1
    const fraction = 0.5 / (55 * DROP_FRACTION);
    const expected =
      anchors.release.y +
      (anchors.landing.y - anchors.release.y) * fraction * fraction;
    assert.ok(close(actors.get('ord-0001-0-0').position.y, expected));
  });

  it('pushes the chute down and back during each drop', () => {
    const { playback, release } = setup();
    playback.loadPlan(structuredClone(example.result));
    advance(playback, (55 * DROP_FRACTION) / 2);
    assert.ok(close(release.position.y, 1.475 - RELEASE_TRAVEL, 1e-3));
    advance(playback, 55 * DROP_FRACTION);
    assert.ok(close(release.position.y, 1.475));
  });

  it('shows a crust already on its spot when a plan is loaded after its drop', () => {
    const { playback, actors, anchors } = setup();
    playback.loadPlan(structuredClone(example.result));
    advance(playback, 20);
    playback.loadPlan(structuredClone(example.result)); // replanning at 20 s
    playback.frame(0.01);
    const p1 = actors.get('ord-0001-0-0');
    assert.ok(close(p1.position.y, anchors.landing.y));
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
