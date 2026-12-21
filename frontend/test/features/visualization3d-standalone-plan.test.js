import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  STANDALONE_ALGORITHM,
  STANDALONE_DISPENSER_INTERVAL,
  buildStandalonePlan,
} from '../../src/features/visualization3d/playback/standalone-plan.js';
import { validatePlan } from '../../src/features/visualization3d/playback/plan-validator.js';
import { createPizzaRegistry } from '../../src/features/visualization3d/playback/pizza-registry.js';

// Kitchen of the shared example: emp-1, emp-2, oven-1 (2 slots), oven-2 (1 slot).
const example = JSON.parse(
  readFileSync(
    new URL(
      '../../../ai-scheduling/fixtures/schedule-example.json',
      import.meta.url
    )
  )
);
const resources = example.snapshot.kitchenConfiguration.operationalResources;
const kitchen = { id: 'kc-demo', resourceConfigVersion: 3 };
const planOrigin = '2026-12-20T12:00:00.000Z';
const P1 = 'ord-0001-0-0';
const P2 = 'ord-0001-1-0';
const P3 = 'ord-0002-0-0';

const registry = () => {
  const r = createPizzaRegistry();
  r.upsert(structuredClone(example.snapshot.queue.pizzas));
  return r;
};
const build = (r, extra = {}) =>
  buildStandalonePlan({
    pizzas: r.inArrivalOrder(),
    resources,
    kitchen,
    planOrigin,
    ...extra,
  });
const row = (a) => [
  a.pizzaId,
  a.assembly.employeeId,
  a.assembly.startOffset,
  a.assembly.endOffset,
  `${a.cooking.ovenId}#${a.cooking.slot}`,
  a.cooking.startOffset,
  a.cooking.endOffset,
];

describe('standalone simulation plan (VIS08)', () => {
  it('processes pizzas in FIFO order with 10 s assembly, 5 s cooking and one dispenser', () => {
    const plan = build(registry());
    assert.deepEqual(plan.activities.map(row), [
      [P1, 'emp-1', 0, 10, 'oven-1#1', 10, 15],
      [P2, 'emp-2', 2.5, 12.5, 'oven-1#2', 12.5, 17.5], // dispenser interval
      [P3, 'emp-1', 10, 20, 'oven-1#1', 20, 25],
    ]);
    assert.deepEqual(plan.dispatchSequence, [P1, P2, P3]);
  });

  it('is marked as a simulation and passes the same validation as an AI plan', () => {
    const r = registry();
    const plan = build(r);
    assert.equal(plan.simulation, true);
    assert.equal(plan.algorithm.name, STANDALONE_ALGORITHM);
    assert.deepEqual(
      validatePlan(plan, {
        resources,
        knownPizzaIds: r.ids(),
        expectedVersions: {
          kitchenConfigurationId: kitchen.id,
          resourceConfigVersion: kitchen.resourceConfigVersion,
        },
      }),
      { ok: true, problems: [] }
    );
  });

  it('keeps strict FIFO order with a single assembly employee', () => {
    const r = createPizzaRegistry();
    r.upsert(
      [1, 2, 3, 4].map((n) => ({
        id: `sp-${n}`,
        groupId: 'sim',
        sizeId: 'size-m',
        special: true,
        components: [{ id: 'c-dough', role: 'DOUGH', stockUnits: 1 }],
      }))
    );
    const oneEmployee = resources.filter((x) => x.id !== 'emp-2');
    const plan = buildStandalonePlan({
      pizzas: r.inArrivalOrder(),
      resources: oneEmployee,
      kitchen,
      planOrigin,
    });
    assert.deepEqual(plan.activities.map(row), [
      ['sp-1', 'emp-1', 0, 10, 'oven-1#1', 10, 15],
      ['sp-2', 'emp-1', 10, 20, 'oven-1#1', 20, 25],
      ['sp-3', 'emp-1', 20, 30, 'oven-1#1', 30, 35],
      ['sp-4', 'emp-1', 30, 40, 'oven-1#1', 40, 45],
    ]);
  });

  it('replans from the current instant, keeping work that already started', () => {
    const r = registry();
    const first = build(r);
    r.upsert([
      {
        id: 'sp-1',
        groupId: 'sim',
        sizeId: 'size-m',
        special: true,
        components: [{ id: 'c-dough', role: 'DOUGH', stockUnits: 1 }],
      },
    ]);
    const second = build(r, { from: 12, previous: first });
    assert.deepEqual(second.activities.slice(0, 3), first.activities);
    // emp-2 is free at 12.5, after the new pizza exists (12 s).
    assert.deepEqual(row(second.activities[3]), [
      'sp-1',
      'emp-2',
      12.5,
      22.5,
      'oven-1#2',
      22.5,
      27.5,
    ]);
    assert.equal(second.activities[3].releaseOffset, 12);
    assert.equal(validatePlan(second, { resources }).ok, true);
  });

  it('starts consecutive assemblies one dispenser interval apart', () => {
    const plan = build(registry());
    const starts = plan.activities
      .map((a) => a.assembly.startOffset)
      .sort((a, b) => a - b);
    for (let i = 1; i < starts.length; i += 1) {
      assert.ok(starts[i] - starts[i - 1] >= STANDALONE_DISPENSER_INTERVAL);
    }
  });

  it('replans unstarted pizzas instead of keeping their old allocation', () => {
    const r = registry();
    const first = build(r);
    const second = build(r, { from: 5, previous: first });
    // P3 had not started at 5: it is planned again from 5 onwards.
    assert.deepEqual(row(second.activities[2]), [
      P3,
      'emp-1',
      10,
      20,
      'oven-1#1',
      20,
      25,
    ]);
    assert.equal(second.activities[2].releaseOffset, 5);
  });

  it('ignores unavailable resources', () => {
    const plan = build(registry(), {
      resources: resources.map((x) =>
        x.id === 'oven-1' ? { ...x, availability: false } : x
      ),
    });
    assert.ok(plan.activities.every((a) => a.cooking.ovenId === 'oven-2'));
  });

  it('is infeasible, not invented, when the kitchen has no employee or oven', () => {
    const plan = build(registry(), {
      resources: resources.filter((x) => x.type !== 'OVEN'),
    });
    assert.equal(plan.diagnostics.feasible, false);
    assert.deepEqual(plan.activities, []);
    assert.equal(validatePlan(plan, { resources }).ok, false);
  });

  it('finishes at once with no pending pizzas', () => {
    const plan = build(createPizzaRegistry());
    assert.deepEqual(plan.activities, []);
    assert.equal(plan.diagnostics.feasible, true);
  });
});
