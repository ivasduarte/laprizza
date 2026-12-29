import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOrderMenu } from '../../src/domain/orders/order-menu.domain.js';
import { IDS as I, PIZZAS, buildCatalogue } from './fixtures/order-catalogue.js';

const pizzaOf = (menu, productId) => menu.pizzas.find((p) => p.productId === productId);

test('menu lists only orderable pizzas, sorted by name', () => {
  const menu = buildOrderMenu(buildCatalogue());
  assert.deepEqual(
    menu.pizzas.map((p) => p.name),
    ['Margherita', 'Prosciutto'],
  );
  assert.equal(pizzaOf(menu, I.INACTIVE_PIZZA), undefined);
  assert.equal(menu.currency, 'EUR');
});

test('predefined price per size = sum of the default component prices (ADR-0060)', () => {
  const menu = buildOrderMenu(buildCatalogue());
  assert.deepEqual(pizzaOf(menu, I.MARGHERITA).sizes, [
    { sizeId: I.SMALL, name: 'Small', price: 3.5 },
    { sizeId: I.MEDIUM, name: 'Medium', price: 5.25 },
    { sizeId: I.LARGE, name: 'Large', price: 7 },
  ]);
  assert.deepEqual(pizzaOf(menu, I.PROSCIUTTO).sizes, [
    { sizeId: I.MEDIUM, name: 'Medium', price: 6.75 },
  ]);
});

test('base recipe and its allergens are exposed for personalization', () => {
  const margherita = pizzaOf(buildOrderMenu(buildCatalogue()), I.MARGHERITA);
  assert.deepEqual(margherita.defaultComponentIds, [I.DOUGH, I.SAUCE, I.MOZZARELLA]);
  assert.deepEqual(
    margherita.allergens.map((a) => a.name),
    ['Gluten', 'Lactose'],
  );
});

test('a size without a price for a default component is listed with a null price', () => {
  const catalogue = buildCatalogue();
  const id = 'aaaaaaaaaaaaaaaaaaaa0010';
  catalogue.pizzasByProductId.set(id, {
    ...PIZZAS[0],
    productId: id,
    name: 'Truffle',
    sizeIds: [I.SMALL, I.LARGE],
    componentIds: [I.DOUGH, I.NO_LARGE],
  });
  assert.deepEqual(
    pizzaOf(buildOrderMenu(catalogue), id).sizes.map((s) => [s.name, s.price]),
    [
      ['Small', 5],
      ['Large', null],
    ],
  );
});

test('inactive sizes are left out, and so are pizzas without any active size', () => {
  const catalogue = buildCatalogue();
  catalogue.sizesById.set(I.MEDIUM, { id: I.MEDIUM, name: 'Medium', isActive: false });
  const menu = buildOrderMenu(catalogue);
  assert.deepEqual(
    pizzaOf(menu, I.MARGHERITA).sizes.map((s) => s.name),
    ['Small', 'Large'],
  );
  assert.equal(pizzaOf(menu, I.PROSCIUTTO), undefined);
  assert.deepEqual(
    menu.components.find((c) => c.id === I.DOUGH).prices.map((p) => p.sizeId),
    [I.SMALL, I.LARGE],
  );
});

test('components: active and typed, with per-size prices; types by assembly order', () => {
  const catalogue = buildCatalogue();
  catalogue.componentsById.set(I.OLIVES, {
    ...catalogue.componentsById.get(I.OLIVES),
    isActive: false,
  });
  const menu = buildOrderMenu(catalogue);
  assert.equal(
    menu.components.some((c) => c.id === I.OLIVES),
    false,
  );
  const truffle = menu.components.find((c) => c.id === I.NO_LARGE);
  assert.deepEqual(truffle.prices, [{ sizeId: I.SMALL, price: 3, stockUnits: 1 }]);
  assert.equal(truffle.typeId, I.T_TOPPING);
  assert.deepEqual(
    menu.componentTypes.map((t) => [t.name, t.minQuantity, t.maxQuantity]),
    [
      ['Base Dough', 1, 1],
      ['Base Sauce', 0, 1],
      ['Cheese', 0, 1],
      ['Topping', 0, null],
    ],
  );
});

test('component types carry their preparation role, null without preparation rules (VIS09)', () => {
  const catalogue = buildCatalogue();
  const id = 'dddddddddddddddddddd0009';
  catalogue.componentTypes = [
    ...catalogue.componentTypes,
    { id, name: 'Dip', assemblyOrder: 5, minQuantity: 0, maxQuantity: 1 },
  ];
  catalogue.componentsById.set(I.OLIVES, {
    ...catalogue.componentsById.get(I.OLIVES),
    componentTypeId: id,
  });
  assert.deepEqual(
    buildOrderMenu(catalogue).componentTypes.map((t) => [t.name, t.preparationRole]),
    [
      ['Base Dough', 'DOUGH'],
      ['Base Sauce', 'SAUCE'],
      ['Cheese', 'CHEESE'],
      ['Topping', 'TOPPING'],
      ['Dip', null],
    ],
  );
});

test('prices carry the stock units of the size, null when not defined (VIS09)', () => {
  const catalogue = buildCatalogue();
  const unitsOf = () =>
    buildOrderMenu(catalogue)
      .components.find((c) => c.id === I.DOUGH)
      .prices.map((p) => p.stockUnits);
  assert.deepEqual(unitsOf(), [1, 2, 3]);

  const dough = catalogue.componentsById.get(I.DOUGH);
  catalogue.componentsById.set(I.DOUGH, {
    ...dough,
    sizeConfigurations: dough.sizeConfigurations.map((c) => ({ ...c, stockUnitsConsumed: null })),
  });
  assert.deepEqual(unitsOf(), [null, null, null]);
});

test('a recipe names its unavailable components, without offering them (VIS09)', () => {
  const catalogue = buildCatalogue();
  const unavailable = () => pizzaOf(buildOrderMenu(catalogue), I.MARGHERITA).unavailableComponents;
  assert.deepEqual(unavailable(), []);

  catalogue.componentsById.set(I.SAUCE, {
    ...catalogue.componentsById.get(I.SAUCE),
    isActive: false,
  });
  catalogue.componentsById.delete(I.MOZZARELLA);
  assert.deepEqual(unavailable(), [
    { id: I.SAUCE, name: 'Tomato sauce' },
    { id: I.MOZZARELLA, name: null },
  ]);
  assert.equal(
    buildOrderMenu(catalogue).components.some((c) => c.id === I.SAUCE),
    false,
  );
});

test('a recipe using an unavailable component cannot be priced', () => {
  const catalogue = buildCatalogue();
  catalogue.componentsById.set(I.HAM, { ...catalogue.componentsById.get(I.HAM), isActive: false });
  assert.deepEqual(pizzaOf(buildOrderMenu(catalogue), I.PROSCIUTTO).sizes, [
    { sizeId: I.MEDIUM, name: 'Medium', price: null },
  ]);
});

test('a predefined pizza with its own size price shows it; other sizes keep the sum (ADR-0062)', () => {
  const catalogue = buildCatalogue();
  catalogue.pizzasByProductId.set(I.MARGHERITA, {
    ...catalogue.pizzasByProductId.get(I.MARGHERITA),
    sizePrices: [
      { pizzaSizeId: I.SMALL, price: 6.5 },
      { pizzaSizeId: I.LARGE, price: 12 },
    ],
  });
  assert.deepEqual(pizzaOf(buildOrderMenu(catalogue), I.MARGHERITA).sizes, [
    { sizeId: I.SMALL, name: 'Small', price: 6.5 },
    { sizeId: I.MEDIUM, name: 'Medium', price: 5.25 },
    { sizeId: I.LARGE, name: 'Large', price: 12 },
  ]);
});

test('an own size price is not shown when a default component has no price for the size', () => {
  const catalogue = buildCatalogue();
  const id = 'aaaaaaaaaaaaaaaaaaaa0011';
  catalogue.pizzasByProductId.set(id, {
    ...PIZZAS[0],
    productId: id,
    name: 'Truffle',
    sizeIds: [I.SMALL, I.LARGE],
    sizePrices: [{ pizzaSizeId: I.LARGE, price: 15 }],
    componentIds: [I.DOUGH, I.NO_LARGE],
  });
  assert.deepEqual(
    pizzaOf(buildOrderMenu(catalogue), id).sizes.map((s) => [s.name, s.price]),
    [
      ['Small', 5],
      ['Large', null],
    ],
  );
});
