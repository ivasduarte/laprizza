import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_SIMULATED_TOPPINGS,
  SIMULATED_GROUP_ID,
  createSimulatedPizza,
  formatSimTime,
} from '../../src/features/visualization3d/playback/simulated-pizzas.js';
import { createPizzaRegistry } from '../../src/features/visualization3d/playback/pizza-registry.js';
import { messages } from '../../src/shared/i18n/message.js';

/** Deterministic random source cycling through `values`. */
const sequence = (...values) => {
  let i = 0;
  return () => values[i++ % values.length];
};

describe('simulated pizzas of the standalone mode (VIS08)', () => {
  it('builds a valid pizza with a stable synthetic id and simulated group', () => {
    const pizza = createSimulatedPizza(7, sequence(0.5));
    assert.equal(pizza.id, 'sim-7');
    assert.equal(pizza.groupId, SIMULATED_GROUP_ID);
    assert.equal(pizza.simulated, true);
    const registry = createPizzaRegistry();
    assert.deepEqual(registry.upsert([pizza]).added, ['sim-7']);
  });

  it('uses 1 to 3 dough units, sauce, cheese and up to 3 different toppings', () => {
    const smallest = createSimulatedPizza(1, sequence(0));
    assert.equal(smallest.components[0].stockUnits, 1);
    assert.equal(
      smallest.components.filter((c) => c.role === 'TOPPING').length,
      0
    );

    const largest = createSimulatedPizza(2, sequence(0.999));
    const toppings = largest.components.filter((c) => c.role === 'TOPPING');
    assert.equal(largest.components[0].stockUnits, 3);
    assert.equal(toppings.length, MAX_SIMULATED_TOPPINGS);
    assert.equal(new Set(toppings.map((c) => c.id)).size, toppings.length);
    assert.deepEqual(
      largest.components.slice(0, 3).map((c) => c.role),
      ['DOUGH', 'SAUCE', 'CHEESE']
    );
  });

  it('formats the simulated time as minutes and seconds', () => {
    assert.equal(formatSimTime(0), '00:00');
    assert.equal(formatSimTime(65.9), '01:05');
    assert.equal(formatSimTime(3725), '62:05');
    assert.equal(formatSimTime(-3), '00:00');
  });

  it('has every playback text in English and Portuguese', () => {
    const keys = (object, prefix = '') =>
      Object.entries(object).flatMap(([key, value]) =>
        typeof value === 'object'
          ? keys(value, `${prefix}${key}.`)
          : [`${prefix}${key}`]
      );
    const en = keys(messages.en.kitchenConfig.viewer.playback);
    const pt = keys(messages.pt.kitchenConfig.viewer.playback);
    assert.ok(en.length > 0);
    assert.deepEqual(pt, en);
  });
});
