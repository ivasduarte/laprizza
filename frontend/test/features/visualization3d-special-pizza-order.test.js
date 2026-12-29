import { afterEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { resolveBom } from '../../src/features/visualization3d/plan/special-pizza-bom.js';
import { toSpecialPizzaOptions } from '../../src/features/visualization3d/plan/special-pizza-options.js';
import {
  orderKeyOf,
  specialOrderOf,
} from '../../src/features/visualization3d/plan/special-pizza-order.js';
import {
  clearSelection,
  prefillSelection,
  selectSize,
  toggleIngredient,
} from '../../src/features/visualization3d/plan/special-pizza-selection.js';
import { plansApi } from '../../src/features/visualization3d/plan/plan-api.js';
import { messages } from '../../src/shared/i18n/message.js';

const component = (id, typeId) => ({
  id,
  name: id,
  typeId,
  prices: [
    { sizeId: 'm', stockUnits: 1 },
    { sizeId: 'l', stockUnits: 2 },
  ],
});
const pizza = (productId, ...sizeIds) => ({
  productId,
  name: productId,
  defaultComponentIds: ['thin', 'olives'],
  sizes: sizeIds.map((sizeId) => ({ sizeId, name: `Size ${sizeId}` })),
});
const OPTIONS = toSpecialPizzaOptions({
  pizzas: [
    pizza('only-m', 'm'),
    pizza('first-l', 'm', 'l'),
    pizza('other', 'm', 'l'),
  ],
  componentTypes: [
    { id: 't1', name: 'Dough', preparationRole: 'DOUGH' },
    { id: 't4', name: 'Topping', preparationRole: 'TOPPING' },
  ],
  components: [component('olives', 't4'), component('thin', 't1')],
});
const sizeRule = (pizzaSizeId) => ({
  pizzaSizeId,
  assemblyRule: {
    doughBaseSeconds: 20,
    doughPerUnitSeconds: 5,
    sauceBaseSeconds: 10,
    saucePerDoughUnitSeconds: 3,
    perToppingOrCheeseEntrySeconds: 3,
  },
  cookingRule: {
    baseDurationSeconds: 60,
    perDoughUnitSeconds: 10,
    perToppingEntrySeconds: 5,
  },
});
const TIMING = { hasKitchen: true, sizeRules: [sizeRule('m'), sizeRule('l')] };

const findIngredient = (id) => OPTIONS.ingredients.find((one) => one.id === id);
const startFrom = (productId, sizeId) =>
  prefillSelection(
    OPTIONS.pizzas.find((one) => one.productId === productId),
    { findIngredient, sizeId }
  ).selection;
const ids = () => {
  let count = 0;
  return mock.fn(() => `id-${(count += 1)}`);
};
const orderOf = (selection, key = { selection, requestId: 'id-1' }) =>
  specialOrderOf(
    OPTIONS,
    key,
    selection,
    resolveBom(OPTIONS, selection, TIMING)
  );

describe('special pizza order (VIS09)', () => {
  afterEach(() => mock.restoreAll());

  it('is a simulation in its own group, ready for the AI', () => {
    const order = orderOf(startFrom('other', 'l'));
    const { bom, ...rest } = order;
    assert.equal(bom.doughUnits, 2);
    assert.deepEqual(rest, {
      pizzaId: 'special-id-1',
      groupId: 'special-group-id-1',
      simulated: true,
      deliveryMarker: null,
      body: {
        requestId: 'id-1',
        pizza: {
          kind: 'PERSONALIZED',
          pizzaProductId: 'other',
          sizeId: 'l',
          componentIds: ['thin', 'olives'],
        },
      },
    });
  });

  it('uses a pizza that is offered in the size when the selection has none', () => {
    const base = (selection) => orderOf(selection).body.pizza.pizzaProductId;
    const byHand = toggleIngredient(
      selectSize(clearSelection(), 'l'),
      findIngredient('thin')
    );
    assert.equal(base(byHand), 'first-l');
    assert.equal(base(selectSize(startFrom('only-m', 'm'), 'l')), 'first-l');
    assert.equal(base(startFrom('only-m', 'm')), 'only-m');
  });

  it('keeps its id while the selection is the same', () => {
    const newId = ids();
    const selection = startFrom('other', 'm');
    const first = orderKeyOf(null, selection, newId);
    assert.equal(orderKeyOf(first, selection, newId), first);
    assert.equal(newId.mock.callCount(), 1);

    const changed = selectSize(selection, 'l');
    assert.equal(orderOf(changed, first), null);
    assert.equal(orderKeyOf(first, changed, newId).requestId, 'id-2');
  });

  it('does not exist before it is ordered or while the selection is not valid', () => {
    const selection = startFrom('other', 'm');
    assert.equal(orderOf(selection, null), null);
    assert.equal(orderOf(selectSize(selection, null)), null);
  });

  it('calls nothing when it is created, and only the simulation when it is sent', async () => {
    const send = mock.method(globalThis, 'fetch', async () =>
      Response.json({ simulated: true })
    );
    const selection = startFrom('other', 'm');
    const { body } = orderOf(selection, orderKeyOf(null, selection, ids()));
    assert.equal(send.mock.callCount(), 0);

    await plansApi.simulate(body);
    assert.equal(send.mock.callCount(), 1);
    const [url, init] = send.mock.calls[0].arguments;
    assert.match(
      String(url),
      /\/preparation-plans\/special-pizza-simulations$/
    );
    assert.equal(init.method, 'POST');
    assert.deepEqual(JSON.parse(init.body), body);
  });

  it('has its texts in every language', () => {
    for (const language of ['en', 'pt']) {
      const { overlay } =
        messages[language].translation?.viewerPlan.special ??
        messages[language].viewerPlan.special;
      for (const key of ['order', 'orderHint', 'ordered', 'orderedHint'])
        assert.ok(overlay[key], `${language} ${key}`);
    }
  });
});
