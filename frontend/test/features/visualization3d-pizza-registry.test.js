import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  RejectReason,
  createPizzaRegistry,
} from '../../src/features/visualization3d/playback/pizza-registry.js';
import { waitingExample } from '../support/schedule-example.js';

const example = waitingExample();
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

  /** The first pizza of the feed with other stock units in the components of `role`. */
  const withUnits = (role, stockUnits) => {
    const pizza = feed()[0];
    for (const component of pizza.components)
      if (component.role === role) component.stockUnits = stockUnits;
    return pizza;
  };

  for (const role of ['SAUCE', 'CHEESE', 'TOPPING'])
    it(`accepts a ${role} without stock control, whose units are null`, () => {
      const registry = createPizzaRegistry();
      const outcome = registry.upsert([withUnits(role, null)]);
      assert.deepEqual(outcome.rejected, []);
      assert.deepEqual(outcome.added, ['ord-0001-0-0']);
      const units = registry
        .get('ord-0001-0-0')
        .components.filter((c) => c.role === role)
        .map((c) => c.stockUnits);
      assert.ok(units.length > 0 && units.every((value) => value === null));
    });

  it('refuses a dough without units: they are the size of the pizza', () => {
    const outcome = createPizzaRegistry().upsert([withUnits('DOUGH', null)]);
    assert.deepEqual(outcome.rejected, [
      { id: 'ord-0001-0-0', reason: RejectReason.INVALID_COMPONENTS },
    ]);
  });

  for (const role of ['DOUGH', 'SAUCE', 'CHEESE', 'TOPPING'])
    it(`refuses a ${role} with zero, negative, decimal or missing units`, () => {
      for (const units of [0, -1, 1.5, undefined])
        assert.deepEqual(
          createPizzaRegistry().upsert([withUnits(role, units)]).rejected,
          [{ id: 'ord-0001-0-0', reason: RejectReason.INVALID_COMPONENTS }],
          `units: ${units}`
        );
    });

  it('remembers why a pizza was rejected, until it is accepted', () => {
    const registry = createPizzaRegistry();
    registry.upsert([withUnits('TOPPING', 0)]);
    assert.deepEqual(
      registry.rejections(),
      new Map([['ord-0001-0-0', RejectReason.INVALID_COMPONENTS]])
    );
    registry.upsert(feed());
    assert.equal(registry.rejections().size, 0);
    registry.upsert([{ ...feed()[0], id: 'x-0', sizeId: '' }]);
    registry.clear();
    assert.equal(registry.rejections().size, 0);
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
