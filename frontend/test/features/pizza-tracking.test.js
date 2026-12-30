import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import {
  isPizzaInPlan,
  selectedPizza,
  trackingRows,
} from '../../src/features/orders/tracking/pizza-tracking.js';
import { delayOf } from '../../src/features/orders/progress/pizza-progress.js';
import { waitingExample } from '../support/schedule-example.js';
import { attachSelectedPizza } from '../../src/features/visualization3d/playback/animations/selected-pizza.js';

const example = waitingExample();
// The first pizza: emp-1 from 0 to 55 s, then oven-1, slot 1, from 55 to 135 s.
const PIZZA = example.result.activities[0].pizzaId;
const plan = {
  planVersion: 3,
  planOrigin: '2026-12-10T10:00:00.000Z',
  result: example.result,
};
const at = (seconds) =>
  new Date(Date.parse(plan.planOrigin) + seconds * 1000).toISOString();
const execution = (assembly, cooking) => ({
  id: 'execution-1',
  workItemId: PIZZA,
  activities: [
    { stage: 'ASSEMBLY', ...assembly },
    { stage: 'COOKING', status: 'PLANNED', planVersion: null, ...cooking },
  ],
});

describe('Pizza of an order (WEB08)', () => {
  it('selects the requested pizza only when it is of the order', () => {
    const order = { pizzas: [{ id: 'a' }, { id: 'b' }] };
    assert.equal(selectedPizza(order, 'b').id, 'b');
    assert.equal(selectedPizza(order, 'of-another-order'), null);
    assert.equal(selectedPizza(order, null), null);
    assert.equal(selectedPizza({ pizzas: [{ id: 'a' }] }, null).id, 'a');
    assert.equal(selectedPizza(undefined, 'a'), null);
  });

  it('knows whether the plan has the pizza', () => {
    assert.equal(isPizzaInPlan(plan, PIZZA), true);
    assert.equal(isPizzaInPlan(plan, 'other'), false);
    assert.equal(isPizzaInPlan(null, PIZZA), false);
  });
});

describe('Plan and execution of a pizza (WEB08)', () => {
  it('shows the planned activities before the start', () => {
    const [assembly, cooking] = trackingRows(PIZZA, null, plan);
    assert.equal(assembly.status, 'PLANNED');
    assert.equal(assembly.planVersion, 3);
    assert.equal(assembly.planned.end.toISOString(), at(55));
    assert.deepEqual(assembly.planned.resource, { employeeId: 'emp-1' });
    assert.equal(cooking.planned.start.toISOString(), at(73));
    assert.deepEqual(cooking.planned.resource, { ovenId: 'oven-1', slot: 1 });
    assert.equal(cooking.startDelay, null);
  });

  it('invents nothing for a pizza without a plan', () => {
    for (const row of trackingRows('other', null, plan)) {
      assert.equal(row.status, null);
      assert.equal(row.planned, null);
      assert.equal(row.planVersion, null);
    }
  });

  it('compares an open assembly with the Active plan of its start', () => {
    const open = {
      status: 'IN_PROGRESS',
      startedAt: at(120),
      endedAt: null,
      planVersion: 3,
      differences: null,
    };
    const [assembly] = trackingRows(PIZZA, execution(open), plan);
    assert.equal(assembly.startDelay, 120);
    assert.equal(assembly.endDelay, null);

    const [older] = trackingRows(
      PIZZA,
      execution({ ...open, planVersion: 2 }),
      plan
    );
    assert.equal(older.planVersion, 2);
    assert.equal(older.planned, null);
    assert.equal(older.startDelay, null);
  });

  it('keeps the plan of a finished activity after another one is activated', () => {
    const ended = {
      status: 'COMPLETED',
      startedAt: at(60),
      endedAt: at(200),
      planVersion: 2,
      resource: { employeeId: 'emp-2' },
      differences: {
        startDelaySeconds: 60,
        endDelaySeconds: 145,
        plannedDurationSeconds: 55,
        actualDurationSeconds: 140,
        resources: ['DIFFERENT_EMPLOYEE'],
      },
    };
    for (const active of [plan, null]) {
      const [assembly] = trackingRows(PIZZA, execution(ended), active);
      assert.equal(assembly.planned.start.toISOString(), at(0));
      assert.equal(assembly.planned.end.toISOString(), at(55));
      assert.equal(assembly.endDelay, 145);
      assert.deepEqual(assembly.departures, ['DIFFERENT_EMPLOYEE']);
    }
  });

  it('gives whole minutes of delay', () => {
    assert.deepEqual(delayOf(59), { kind: 'onTime', minutes: 0 });
    assert.deepEqual(delayOf(125), { kind: 'late', minutes: 2 });
    assert.deepEqual(delayOf(-60), { kind: 'early', minutes: 1 });
  });
});

describe('Selected pizza in the 3D kitchen (WEB08)', () => {
  it('follows the actor of the selected pizza and leaves nothing behind', () => {
    const listeners = new Set();
    const playback = {
      onFrame(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    };
    const actors = new Map([
      ['a', new Group()],
      ['b', new Group()],
    ]);
    const ringed = () =>
      [...actors]
        .filter(([, actor]) => actor.getObjectByName('selected-pizza'))
        .map(([id]) => id);
    const frame = () => listeners.forEach((listener) => listener());
    let selected = 'a';
    const detach = attachSelectedPizza({
      playback,
      actors,
      pizzaId: () => selected,
    });

    frame();
    assert.deepEqual(ringed(), ['a']);
    selected = 'b';
    frame();
    assert.deepEqual(ringed(), ['b']);
    selected = null;
    frame();
    assert.deepEqual(ringed(), []);
    selected = 'b';
    frame();
    detach();
    assert.deepEqual(ringed(), []);
    assert.equal(listeners.size, 0);
  });
});
