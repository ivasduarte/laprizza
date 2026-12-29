import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeedData, validateSeedData, SeedError } from '../../scripts/seed-ai01-demo.js';
import { MENU_ID_PREFIX, MENU_SEED_FILE } from '../../scripts/seed-menu.js';
import { validatePredefinedPizza } from '../../src/domain/predefined-pizza/predefined-pizza.domain.js';
import { DomainError } from '../../src/domain/domain-error.js';

/**
 * The menu data (seed/menu.json) must pass every domain rule before it is written. These checks
 * run without a database.
 */
const data = await loadSeedData(MENU_SEED_FILE);
const clone = () => structuredClone(data);
const byName = (list, name) => list.find((p) => p.name === name);
const allergenName = new Map(data.allergens.map((a) => [a._id, a.name]));
const productById = new Map(data.products.map((p) => [p._id, p]));
const menuProducts = data.products.filter((p) => p.sellable);

test('the menu data passes all validations in its own _id range', () => {
  validateSeedData(clone(), { idPrefix: MENU_ID_PREFIX });
  assert.throws(() => validateSeedData(clone()), SeedError); // not the AI01 demo range
});

test('69 menu products, 18 predefined pizzas, 3 sizes, stock of the doughs and no scenarios', () => {
  assert.equal(menuProducts.length, 69);
  assert.equal(data.predefinedPizzas.length, 18);
  assert.deepEqual(
    data.sizes.map((s) => s.name),
    ['Pequena', 'Média', 'Familiar'],
  );
  const doughs = data.products.filter((p) => p.componentType === 'Base Dough');
  assert.equal(doughs.length, 3);
  assert.deepEqual(
    data.stock,
    doughs.map((p) => ({ productId: p._id, quantity: 50 })),
  );
  assert.deepEqual(data.scenarios, []);
});

test('every pizza has its own price for each of its sizes, the Média one being the product price', () => {
  const medium = byName(data.sizes, 'Média')._id;
  for (const pizza of data.predefinedPizzas) {
    const product = productById.get(pizza.productId);
    assert.deepEqual(
      pizza.sizePrices.map((p) => p.pizzaSizeId),
      pizza.sizeIds,
      product.name,
    );
    assert.equal(pizza.sizePrices.find((p) => p.pizzaSizeId === medium).price, product.price);
  }
  const margherita = data.predefinedPizzas.find(
    (p) => productById.get(p.productId).name === 'Pizza Margherita',
  );
  assert.deepEqual(
    margherita.sizePrices.map((p) => p.price),
    [7.2, 10.2, 14.5],
  );
});

test("a pizza's declared allergens are the union of its components' allergens", () => {
  for (const pizza of data.predefinedPizzas) {
    const product = productById.get(pizza.productId);
    const fromComponents = new Set(
      pizza.componentIds.flatMap((id) => productById.get(id).allergenIds),
    );
    assert.deepEqual(
      [...fromComponents].map((id) => allergenName.get(id)).sort(),
      product.allergenIds.map((id) => allergenName.get(id)).sort(),
      product.name,
    );
  }
});

test('the recipes respect the component types the database has (dough 1, sauce/cheese at most 1)', () => {
  const componentTypes = [
    { id: 'Base Dough', name: 'Base Dough', minQuantity: 1, maxQuantity: 1 },
    { id: 'Base Sauce', name: 'Base Sauce', minQuantity: 0, maxQuantity: 1 },
    { id: 'Cheese', name: 'Cheese', minQuantity: 0, maxQuantity: 1 },
    { id: 'Topping', name: 'Topping', minQuantity: 0, maxQuantity: null },
  ];
  const sizes = data.sizes.map((s) => ({ id: s._id, name: s.name, isActive: true }));
  const components = data.products.map((p) => ({
    id: p._id,
    name: p.name,
    isActive: true,
    componentTypeId: p.componentType,
    configuredSizeIds: p.sizeConfigurations.map((c) => c.pizzaSizeId),
  }));
  for (const pizza of data.predefinedPizzas) {
    validatePredefinedPizza({
      sizeIds: pizza.sizeIds,
      componentIds: pizza.componentIds,
      sizes,
      components,
      componentTypes,
    });
  }
});

test('the starters use the latest descriptions; the garlic bread also declares milk', () => {
  assert.equal(
    byName(data.products, 'Pão de Alho').description,
    'Base com molho de alho e orégãos.',
  );
  assert.deepEqual(
    byName(data.products, 'Pão de Alho').allergenIds.map((id) => allergenName.get(id)),
    ['Cereais que contêm glúten', 'Leite'],
  );
  assert.match(byName(data.products, 'Pão de Atum e Camarão').description, /^Base com queijo/);
});

test('ingredients are not sold and have a price for every size; only the doughs control stock', () => {
  const ingredients = data.products.filter((p) => p.componentType);
  assert.equal(ingredients.length, 30);
  for (const p of ingredients) {
    const isDough = p.componentType === 'Base Dough';
    assert.equal(p.sellable, false);
    assert.equal(p.stockControlled, isDough, p.name);
    assert.deepEqual(
      p.sizeConfigurations.map((c) => c.stockUnitsConsumed),
      isDough ? [1, 2, 3] : [null, null, null],
      p.name,
    );
  }
});

test('a size price for a size the pizza does not offer is rejected', () => {
  const copy = clone();
  copy.predefinedPizzas[0].sizeIds = copy.predefinedPizzas[0].sizeIds.slice(0, 2);
  assert.throws(
    () => validateSeedData(copy, { idPrefix: MENU_ID_PREFIX }),
    (err) => err instanceof DomainError && /one of the pizza's sizes/.test(err.message),
  );
});

test('the drinks use the generic names of 22/12 and keep their previous _id', () => {
  const water = byName(data.products, 'Água Mineral sem Gás 0,5L');
  assert.equal(water._id, 'de02b0000000000000000032');
  assert.equal(byName(data.products, 'Água Vitalis 0,5L'), undefined);
  // One product per flavour: lemon keeps the old "Pedras Sabores" _id, passion fruit is new.
  const lemon = byName(data.products, 'Água com Gás de Limão 25cl');
  const passion = byName(data.products, 'Água com Gás de Maracujá 25cl');
  assert.equal(lemon._id, 'de02b0000000000000000035');
  assert.equal(passion.description, 'Água mineral natural gaseificada com sabor a maracujá.');
  // Prices of 22/12: 25cl and 50cl of the sparkling, flavoured and tonic waters.
  const price = (name) => byName(data.products, name).price;
  assert.deepEqual(
    [
      'Água Mineral com Gás 25cl',
      'Água Mineral com Gás 50cl',
      'Água com Gás de Limão 25cl',
      'Água com Gás de Limão 50cl',
      'Água com Gás de Maracujá 25cl',
      'Água com Gás de Maracujá 50cl',
      'Água Tónica 25cl',
      'Água Tónica 50cl',
    ].map(price),
    [1, 1.2, 1.1, 1.5, 1.1, 1.5, 2, 2.1],
  );
  assert.equal(passion._id, 'de02b0000000000000000050');
  const dark = byName(data.products, 'Cerveja de Trigo Escura 50cl');
  assert.equal(dark.price, 5.5);
  assert.deepEqual(
    dark.allergenIds.map((id) => allergenName.get(id)),
    ['Cereais que contêm glúten'],
  );
  assert.equal(
    data.products.filter((p) => p.categoryId === byName(data.categories, 'Bebidas')._id).length,
    39,
  );
});

test('the additions of 22/12 keep the existing _ids and have the approved prices', () => {
  const price = (name) => byName(data.products, name).price;
  assert.deepEqual(
    [
      'Refrigerante de Cola sem Açúcar 1L',
      'Refrigerante de Laranja 1L',
      'Refrigerante de Lima-Limão 1L',
      'Chá Frio 1,5L',
      'Fino',
      'Príncipe',
      'Caneca',
      'Sangria de Maracujá Copo',
      'Sangria de Maracujá 1L',
      'Sangria de Maracujá 2,5L',
      'Sangria de Espumante de Morango Copo',
      'Sangria de Espumante de Morango 1L',
      'Sangria de Espumante de Morango 2,5L',
    ].map(price),
    [3, 3, 3, 3.5, 1.5, 2.5, 3.5, 4, 16, 35, 4.5, 18, 40],
  );
  assert.equal(byName(data.products, 'Água Tónica 50cl')._id, 'de02b0000000000000000054');
  assert.equal(
    byName(data.products, 'Refrigerante de Cola sem Açúcar 1L')._id,
    'de02b0000000000000000055',
  );
  const allergens = (name) =>
    byName(data.products, name).allergenIds.map((id) => allergenName.get(id));
  assert.deepEqual(allergens('Fino'), ['Cereais que contêm glúten']);
  assert.deepEqual(allergens('Sangria de Espumante de Morango 1L'), [
    'Dióxido de enxofre e sulfitos',
  ]);
});

test('gluten-free dough and the two new base sauces; natas and spicy sauce stay as toppings', () => {
  const ingredient = (name) => byName(data.products, name);
  assert.equal(ingredient('Massa sem glúten').componentType, 'Base Dough');
  assert.deepEqual(ingredient('Massa sem glúten').allergenIds, []);
  assert.deepEqual(
    ingredient('Massa sem glúten').sizeConfigurations.map((c) => c.price),
    [5, 7, 10],
  );
  for (const name of ['Base de natas', 'Base de molho picante']) {
    assert.equal(ingredient(name).componentType, 'Base Sauce', name);
    assert.deepEqual(
      ingredient(name).sizeConfigurations.map((c) => c.price),
      [1.2, 1.7, 2.4],
      name,
    );
  }
  assert.deepEqual(
    ingredient('Base de natas').allergenIds.map((id) => allergenName.get(id)),
    ['Leite'],
  );
  assert.equal(ingredient('Natas').componentType, 'Topping');
  assert.equal(ingredient('Molho picante').componentType, 'Topping');
});
