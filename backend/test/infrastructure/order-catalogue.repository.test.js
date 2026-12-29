import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { loadMenuCatalogue } from '../../src/infrastructure/orders/order-catalogue.repository.js';
import { buildOrderMenu } from '../../src/domain/orders/order-menu.domain.js';

const PIZZA = 'aaaaaaaaaaaaaaaaaaaa0001';
const OTHER_PIZZA = 'aaaaaaaaaaaaaaaaaaaa0002';
const MEDIUM = 'bbbbbbbbbbbbbbbbbbbb0002';
const DOUGH = 'cccccccccccccccccccc0001';
const OLD_SAUCE = 'cccccccccccccccccccc0009';
const T_DOUGH = 'dddddddddddddddddddd0001';
const T_DIP = 'dddddddddddddddddddd0009';
const GLUTEN = 'eeeeeeeeeeeeeeeeeeee0001';

const query = (docs) => ({
  populate: mock.fn(function populate() {
    return this;
  }),
  lean: async () => docs,
});

function fakeSources({ pizzas, products, components, unavailable = [] }) {
  return {
    PredefinedPizza: { find: mock.fn(() => query(pizzas)) },
    PizzaSize: { find: mock.fn(() => query([{ _id: MEDIUM, name: 'Medium', isActive: true }])) },
    Products: {
      find: mock.fn((filter) => {
        if (filter.pizzaComponentTypeId) return query(components);
        return query(filter._id.$in.includes(OLD_SAUCE) ? unavailable : products);
      }),
    },
    listComponentTypes: mock.fn(async () => [
      {
        _id: T_DOUGH,
        systemKey: 'BASE_DOUGH',
        name: 'Base Dough',
        assemblyOrder: 1,
        minQuantity: 1,
        maxQuantity: 1,
      },
      { _id: T_DIP, name: 'Dip', assemblyOrder: 5 },
    ]),
  };
}

const dough = {
  _id: DOUGH,
  name: 'Dough',
  isActive: true,
  pizzaComponentTypeId: T_DOUGH,
  sizeConfigurations: [{ pizzaSizeId: MEDIUM, price: 3, stockUnitsConsumed: 2 }],
  allergenIds: [{ _id: GLUTEN, name: 'Gluten' }],
};

test('loads only active data and maps it to the catalogue shape used by the order rules', async () => {
  const sources = fakeSources({
    pizzas: [
      {
        productId: PIZZA,
        sizeIds: [MEDIUM],
        sizePrices: [{ pizzaSizeId: MEDIUM, price: 9.5 }],
        defaultConfiguration: { componentIds: [DOUGH] },
        isActive: true,
      },
    ],
    products: [
      { _id: PIZZA, name: 'Margherita', description: 'Classic', isActive: true, sellable: true },
    ],
    components: [dough],
  });

  const catalogue = await loadMenuCatalogue(sources);

  assert.deepEqual(sources.PredefinedPizza.find.mock.calls[0].arguments[0], {
    isActive: { $ne: false },
  });
  assert.deepEqual(sources.PizzaSize.find.mock.calls[0].arguments[0], {
    isActive: { $ne: false },
  });
  assert.deepEqual(sources.Products.find.mock.calls[0].arguments[0], {
    isActive: { $ne: false },
    pizzaComponentTypeId: { $ne: null },
  });
  assert.deepEqual(sources.Products.find.mock.calls[1].arguments, [
    { _id: { $in: [PIZZA] } },
    'name description isActive sellable',
  ]);

  assert.deepEqual(catalogue.pizzasByProductId.get(PIZZA), {
    productId: PIZZA,
    name: 'Margherita',
    description: 'Classic',
    isActive: true,
    productActive: true,
    sellable: true,
    sizeIds: [MEDIUM],
    sizePrices: [{ pizzaSizeId: MEDIUM, price: 9.5 }],
    componentIds: [DOUGH],
  });
  assert.deepEqual(catalogue.sizesById.get(MEDIUM), { id: MEDIUM, name: 'Medium', isActive: true });
  assert.deepEqual(catalogue.componentsById.get(DOUGH), {
    id: DOUGH,
    name: 'Dough',
    isActive: true,
    componentTypeId: T_DOUGH,
    sizeConfigurations: [{ pizzaSizeId: MEDIUM, price: 3, stockUnitsConsumed: 2 }],
    allergens: [{ id: GLUTEN, name: 'Gluten' }],
  });
  assert.deepEqual(catalogue.componentTypes, [
    {
      id: T_DOUGH,
      name: 'Base Dough',
      assemblyOrder: 1,
      minQuantity: 1,
      maxQuantity: 1,
      preparationRole: 'DOUGH',
    },
    {
      id: T_DIP,
      name: 'Dip',
      assemblyOrder: 5,
      minQuantity: 0,
      maxQuantity: null,
      preparationRole: null,
    },
  ]);

  const menu = buildOrderMenu(catalogue);
  assert.deepEqual(menu.pizzas[0].sizes, [{ sizeId: MEDIUM, name: 'Medium', price: 9.5 }]); // own size price (ADR-0062)
});

test('reads the unavailable components of the recipes, only to name them (VIS09)', async () => {
  const sources = fakeSources({
    pizzas: [
      {
        productId: PIZZA,
        sizeIds: [MEDIUM],
        defaultConfiguration: { componentIds: [DOUGH, OLD_SAUCE] },
        isActive: true,
      },
    ],
    products: [{ _id: PIZZA, name: 'Margherita', isActive: true, sellable: true }],
    unavailable: [{ _id: OLD_SAUCE, name: 'Old sauce', isActive: false }],
    components: [dough],
  });

  const menu = buildOrderMenu(await loadMenuCatalogue(sources));

  assert.equal(sources.Products.find.mock.callCount(), 3);
  assert.deepEqual(sources.Products.find.mock.calls[2].arguments, [
    { _id: { $in: [OLD_SAUCE] } },
    'name isActive pizzaComponentTypeId',
  ]);
  assert.deepEqual(menu.pizzas[0].unavailableComponents, [{ id: OLD_SAUCE, name: 'Old sauce' }]);
  assert.deepEqual(
    menu.components.map((c) => c.id),
    [DOUGH],
  );
});

test('a predefined pizza whose product no longer exists is left out', async () => {
  const sources = fakeSources({
    pizzas: [{ productId: OTHER_PIZZA, sizeIds: [MEDIUM], isActive: true }],
    products: [],
    components: [dough],
  });
  const catalogue = await loadMenuCatalogue(sources);
  assert.equal(catalogue.pizzasByProductId.size, 0);
});

test('no predefined pizzas: the pizza products are not queried', async () => {
  const sources = fakeSources({ pizzas: [], products: [], components: [] });
  const catalogue = await loadMenuCatalogue(sources);
  assert.equal(sources.Products.find.mock.callCount(), 1);
  assert.equal(catalogue.pizzasByProductId.size, 0);
});
