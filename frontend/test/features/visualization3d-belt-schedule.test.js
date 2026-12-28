import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  FALL_FRACTION,
  MIN_CONVEY_FRACTION,
  OVERTAKE_HEIGHT,
  OVERTAKE_RAMP,
  SLIDE_FRACTION,
  beltSchedule,
  beltX,
  overtakeLift,
  timeAtX,
} from '../../src/features/visualization3d/playback/belt-schedule.js';
import {
  BELT_TOP_Y,
  CRUST_DIAMETER,
  CRUST_THICKNESS,
  lineAnchors,
} from '../../src/features/visualization3d/playback/line-geometry.js';
import { buildSceneMapping } from '../../src/features/visualization3d/playback/scene-mapping.js';
import { waitingExample } from '../support/schedule-example.js';

const readJson = (path) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url)));
const example = waitingExample();
// VIS03 line: platform and dispenser at x -3.8, conveyor 6.4 m long centred on 0.
const lineElements = readJson(
  '../../../backend/test/domain/fixtures/assembly-line-configurations/valid-vis03-line.json'
).elements;
const anchors = lineAnchors(lineElements, buildSceneMapping({ lineElements }));
const close = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
/** Activity assembled from `start` for `duration`, cooking right after it. */
const assembly = (pizzaId, start, duration, employeeId = 'emp-1') => ({
  pizzaId,
  assembly: {
    employeeId,
    startOffset: start,
    endOffset: start + duration,
    duration,
  },
  cooking: { startOffset: start + duration },
});
/** Smallest distance between two crusts while both are on the belt. */
const minGap = (a, b) => {
  let gap = Infinity;
  const from = Math.max(a.conveyStart, b.conveyStart);
  const to = Math.min(a.leaveAt, b.leaveAt);
  for (let t = from; t <= to; t += 0.05) {
    gap = Math.min(gap, Math.abs(beltX(a, anchors, t) - beltX(b, anchors, t)));
  }
  return gap;
};
const schedule = (activities) =>
  beltSchedule(
    activities,
    activities.map((a) => a.pizzaId),
    anchors
  );

describe('line anchors (VIS08)', () => {
  it('puts the belt path between the conveyor ends, on top of the slats', () => {
    assert.ok(close(anchors.entryX, -3.2 + CRUST_DIAMETER / 2));
    assert.ok(close(anchors.endX, 3.2 - CRUST_DIAMETER / 2));
    assert.ok(close(anchors.beltY, 0.9 + BELT_TOP_Y + CRUST_THICKNESS / 2));
    assert.ok(close(anchors.landing.x, -3.8));
  });
});

describe('belt schedule (VIS08)', () => {
  const plan = schedule(example.result.activities);

  it('conveys every crust to the end of the belt exactly at its planned assembly end', () => {
    for (const activity of example.result.activities) {
      const s = plan.get(activity.pizzaId);
      assert.equal(s.conveyEnd, activity.assembly.endOffset);
      assert.ok(s.fallStart >= activity.assembly.startOffset);
      assert.ok(
        s.conveyEnd - s.conveyStart >=
          activity.assembly.duration * MIN_CONVEY_FRACTION
      );
    }
  });

  it('falls and slides in planned shares of the assembly when nothing is in the way', () => {
    const first = plan.get('ord-0001-0-0'); // 55 s
    assert.equal(first.fallStart, 0);
    assert.ok(close(first.fallEnd, 55 * FALL_FRACTION));
    assert.ok(close(first.slideEnd, 55 * (FALL_FRACTION + SLIDE_FRACTION)));
    assert.equal(first.conveyStart, first.slideEnd);
  });

  it('keeps parallel crusts apart: the second waits for the platform and the belt entry', () => {
    const first = plan.get('ord-0001-0-0');
    const second = plan.get('ord-0001-1-0'); // also starts at 0 (emp-2)
    assert.ok(second.fallStart >= first.slideEnd); // platform free
    // The first crust is a diameter into the belt when the second slides in.
    assert.ok(
      close(
        beltX(first, anchors, second.slideStart),
        anchors.entryX + CRUST_DIAMETER
      )
    );
  });

  it('never has two crusts on the platform at the same time', () => {
    const busy = [...plan.values()]
      .map((s) => [s.fallStart, s.slideEnd])
      .sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < busy.length; i += 1)
      assert.ok(busy[i][0] >= busy[i - 1][1] - 1e-9);
  });

  it('follows the dispatch sequence between assemblies starting together', () => {
    const activities = [assembly('a', 0, 40), assembly('b', 0, 40, 'emp-2')];
    const reversed = beltSchedule(activities, ['b', 'a'], anchors);
    assert.equal(reversed.get('b').entryOrder, 0);
    assert.equal(reversed.get('a').entryOrder, 1);
  });

  it('goes at once, without waiting, when waiting would leave too little belt time', () => {
    // b is short: waiting for a to clear the entry would squeeze its conveying.
    const quick = schedule([
      assembly('a', 0, 60),
      assembly('b', 0, 8, 'emp-2'),
    ]);
    assert.equal(quick.get('b').fallStart, 0);
    assert.equal(quick.get('b').conveyEnd, 8);
  });

  it('stops one diameter behind a crust that finishes at the same time', () => {
    // Standalone case: two 10 s assemblies starting together, both cooking at 10 s.
    const plan = schedule([
      assembly('a', 0, 10),
      assembly('b', 0, 10, 'emp-2'),
    ]);
    const a = plan.get('a');
    const b = plan.get('b');
    assert.equal(a.targetX, anchors.endX);
    assert.ok(close(b.targetX, anchors.endX - CRUST_DIAMETER));
    assert.ok(minGap(a, b) >= CRUST_DIAMETER - 1e-6); // never closer: no passing
  });

  it('stays behind a slower crust that is still on the belt when it finishes', () => {
    // a: 0-60 s; b: 2-32 s ends first but a is still on the belt at 32 s.
    const plan = schedule([
      assembly('a', 0, 60),
      assembly('b', 2, 30, 'emp-2'),
    ]);
    const a = plan.get('a');
    const b = plan.get('b');
    assert.ok(close(b.targetX, beltX(a, anchors, 32) - CRUST_DIAMETER));
    assert.ok(minGap(a, b) >= CRUST_DIAMETER - 1e-6);
  });

  it('goes to the end of the belt when the crusts ahead have left it', () => {
    // a cooks at 10 s; b finishes at 30 s: the end of the belt is free again.
    const plan = schedule([
      assembly('a', 0, 10),
      assembly('b', 5, 25, 'emp-2'),
    ]);
    assert.equal(plan.get('b').targetX, anchors.endX);
  });

  it('stays behind an earlier crust that leaves the belt before it finishes', () => {
    // a: 0-10 s, cooks at 10 s; b enters later and ends at 10.5 s. Going to
    // the end of the belt would catch up with a before a leaves.
    const plan = schedule([
      assembly('a', 0, 10),
      assembly('b', 0.5, 10, 'emp-2'),
    ]);
    const a = plan.get('a');
    const b = plan.get('b');
    assert.ok(b.targetX < anchors.endX);
    assert.ok(minGap(a, b) >= CRUST_DIAMETER - 1e-6);
  });

  it('keeps every pair of crusts of the shared example apart on the belt', () => {
    const all = [...plan.values()];
    for (let i = 0; i < all.length; i += 1) {
      for (let j = i + 1; j < all.length; j += 1) {
        assert.ok(minGap(all[i], all[j]) >= CRUST_DIAMETER - 1e-6);
      }
    }
  });

  it('places a crust along the belt by its own conveying progress', () => {
    const first = plan.get('ord-0001-0-0');
    assert.equal(beltX(first, anchors, 0), anchors.entryX);
    assert.ok(
      close(beltX(first, anchors, (first.conveyStart + first.conveyEnd) / 2), 0)
    );
    assert.equal(beltX(first, anchors, 1000), anchors.endX);
    assert.ok(
      close(
        timeAtX(first, anchors, 0),
        (first.conveyStart + first.conveyEnd) / 2
      )
    );
  });
});

describe('overtaking on the belt (VIS08)', () => {
  it('lifts the later crust fully when it is right over the earlier one', () => {
    const lift = overtakeLift([
      { pizzaId: 'a', entryOrder: 0, x: 1 },
      { pizzaId: 'b', entryOrder: 1, x: 1 },
    ]);
    assert.equal(lift.get('b'), OVERTAKE_HEIGHT);
    assert.equal(lift.has('a'), false);
  });

  it('does not lift crusts a diameter or more apart', () => {
    const lift = overtakeLift([
      { pizzaId: 'a', entryOrder: 0, x: 0 },
      { pizzaId: 'b', entryOrder: 1, x: CRUST_DIAMETER },
    ]);
    assert.equal(lift.size, 0);
  });

  it('rises quickly as the edges start to overlap, then stays up', () => {
    const at = (gap) =>
      overtakeLift([
        { pizzaId: 'a', entryOrder: 0, x: 0 },
        { pizzaId: 'b', entryOrder: 1, x: gap },
      ]).get('b');
    const edge = CRUST_DIAMETER;
    assert.ok(at(edge - 0.02) < at(edge - 0.05));
    assert.equal(at(edge - OVERTAKE_RAMP), OVERTAKE_HEIGHT);
    assert.equal(at(0.2), OVERTAKE_HEIGHT);
  });

  it('passes over only when a crust could not wait for the belt entry', () => {
    // b is too short to wait for a: it goes at once and rises over a.
    const plan = schedule([assembly('a', 0, 60), assembly('b', 0, 8, 'emp-2')]);
    const a = plan.get('a');
    const b = plan.get('b');
    const lift = overtakeLift([
      { pizzaId: 'a', entryOrder: a.entryOrder, x: beltX(a, anchors, 8) },
      { pizzaId: 'b', entryOrder: b.entryOrder, x: beltX(b, anchors, 8) },
    ]);
    assert.ok(lift.get('b') > 0);
  });
});
