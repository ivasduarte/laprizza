import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  RejectReason,
  createPizzaRegistry,
} from '../../src/features/visualization3d/playback/pizza-registry.js';

const example = JSON.parse(
  readFileSync(
    new URL(
      '../../../ai-scheduling/fixtures/schedule-example.json',
      import.meta.url
    )
  )
);
const feed = () => structuredClone(example.snapshot.queue.pizzas);
const special = (id) => ({
  id,
  groupId: 'sim-special',
  sizeId: 'size-m',
  special: true,
  components: [
    { id: 'c-dough', role: 'DOUGH', stockUnits: 1 },
    { id: 'c-ham', role: 'TOPPING', stockUnits: 1 },
  ],
});

describe('pizza registry (VIS08)', () => {
  it('adds the pending pizzas of the feed, keeping their identifiers and BOM', () => {
    const registry = createPizzaRegistry();
    const outcome = registry.upsert(feed());
    assert.deepEqual(outcome.added, [
      'ord-0001-0-0',
      'ord-0001-1-0',
      'ord-0002-0-0',
    ]);
    const pizza = registry.get('ord-0001-0-0');
    assert.equal(pizza.groupId, 'grp-t01');
    assert.equal(pizza.sizeId, 'size-m');
    assert.equal(pizza.special, false);
    assert.deepEqual(
      pizza.components.map((c) => c.role),
      ['DOUGH', 'SAUCE', 'CHEESE', 'TOPPING', 'TOPPING']
    );
  });

  it('never creates a second pizza for the same work item on repeated updates', () => {
    const registry = createPizzaRegistry();
    registry.upsert(feed());
    const outcome = registry.upsert(feed());
    assert.equal(registry.size, 3);
    assert.deepEqual(outcome.added, []);
    assert.equal(outcome.updated.length, 3);
  });

  it('updates a known pizza but keeps its original arrival', () => {
    const registry = createPizzaRegistry();
    registry.upsert(feed());
    const changed = { ...feed()[0], status: 'IN_PROGRESS' };
    registry.upsert([changed]);
    const pizza = registry.get('ord-0001-0-0');
    assert.equal(pizza.status, 'IN_PROGRESS');
    assert.equal(pizza.arrival, 1);
  });

  it('orders by acceptance sequence, then by first arrival for specials', () => {
    const registry = createPizzaRegistry();
    registry.upsert([special('sp-1')]);
    registry.upsert(feed().reverse());
    registry.upsert([special('sp-2')]);
    assert.deepEqual(
      registry.inArrivalOrder().map((p) => p.id),
      ['ord-0001-0-0', 'ord-0001-1-0', 'ord-0002-0-0', 'sp-1', 'sp-2']
    );
  });

  it('exposes the known ids for the plan validator', () => {
    const registry = createPizzaRegistry();
    registry.upsert(feed());
    assert.deepEqual(
      registry.ids(),
      new Set(['ord-0001-0-0', 'ord-0001-1-0', 'ord-0002-0-0'])
    );
    assert.equal(registry.has('nope'), false);
    assert.equal(registry.get('nope'), null);
  });

  it('rejects invalid pizzas without dropping the valid ones', () => {
    const registry = createPizzaRegistry();
    const valid = feed()[0];
    const noDough = {
      ...valid,
      id: 'x-1',
      components: valid.components.slice(1),
    };
    const twoDoughs = {
      ...valid,
      id: 'x-2',
      components: [valid.components[0], valid.components[0]],
    };
    const badRole = {
      ...valid,
      id: 'x-3',
      components: [{ id: 'c', role: 'GLAZE', stockUnits: 1 }],
    };
    const zeroUnits = {
      ...valid,
      id: 'x-4',
      components: [{ ...valid.components[0], stockUnits: 0 }],
    };
    const outcome = registry.upsert([
      valid,
      { ...valid, id: '' },
      { ...valid, id: 'x-0', groupId: undefined },
      { ...valid, id: 'x-5', sizeId: '' },
      noDough,
      twoDoughs,
      badRole,
      zeroUnits,
      null,
    ]);
    assert.deepEqual(outcome.added, ['ord-0001-0-0']);
    assert.deepEqual(
      outcome.rejected.map((r) => r.reason),
      [
        RejectReason.INVALID_ID,
        RejectReason.INVALID_GROUP,
        RejectReason.INVALID_SIZE,
        RejectReason.INVALID_COMPONENTS,
        RejectReason.INVALID_COMPONENTS,
        RejectReason.INVALID_COMPONENTS,
        RejectReason.INVALID_COMPONENTS,
        RejectReason.INVALID_ID,
      ]
    );
  });

  it('refuses to turn a regular pizza into a special one under the same id', () => {
    const registry = createPizzaRegistry();
    registry.upsert(feed());
    const outcome = registry.upsert([{ ...feed()[0], special: true }]);
    assert.deepEqual(outcome.rejected, [
      { id: 'ord-0001-0-0', reason: RejectReason.KIND_CHANGED },
    ]);
    assert.equal(registry.get('ord-0001-0-0').special, false);
  });

  it('stores immutable copies, unaffected by later changes to the input', () => {
    const registry = createPizzaRegistry();
    const items = feed();
    registry.upsert(items);
    items[0].components[0].stockUnits = 99;
    const pizza = registry.get('ord-0001-0-0');
    assert.equal(pizza.components[0].stockUnits, 2);
    assert.ok(Object.isFrozen(pizza) && Object.isFrozen(pizza.components[0]));
  });

  it('rejects a feed that is not an array and empties on clear', () => {
    const registry = createPizzaRegistry();
    assert.throws(() => registry.upsert('pizzas'), TypeError);
    registry.upsert(feed());
    registry.clear();
    assert.equal(registry.size, 0);
  });
});
