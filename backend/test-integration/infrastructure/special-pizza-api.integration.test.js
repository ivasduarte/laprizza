import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import mongoose from 'mongoose';
import { API_PREFIX } from '../../src/api/api-versions.js';
import { createApp, loadConfig } from '../../src/index.js';
import Allergen from '../../src/infrastructure/allergen/allergen.model.js';
import KitchenConfiguration from '../../src/infrastructure/kitchen-configuration/kitchen-configuration.model.js';
import PizzaSize from '../../src/infrastructure/pizza-size/pizza-size.model.js';
import PredefinedPizza from '../../src/infrastructure/predefined-pizza/predefined-pizza.model.js';
import Products from '../../src/infrastructure/products/products.model.js';
import Stock from '../../src/infrastructure/stock/stock.model.js';
import { listPizzaComponentTypes } from '../../src/infrastructure/pizza-component-type/pizza-component-type.repository.js';
import { seedInitialPizzaComponentTypes } from '../../src/infrastructure/seeder.js';
import { TEST_JWT_SECRET, createAuthMocks, tokenFor } from '../../test/support/auth-fixtures.js';
import { startMongo, STARTUP_TIMEOUT_MS } from '../support/mongo-container.js';

/**
 * Integration test (VIS09): the options and the simulation of a special pizza as wired in index.js,
 * over HTTP, with the catalogue, the kitchen and the stock in a real MongoDB. The AI service is a
 * local HTTP server, so that it can be stopped; the real one is covered by the test flows.
 */
const id = (n) => `d0900000000000000000${String(n).padStart(4, '0')}`;
const [SMALL, LARGE] = [id(1), id(2)];
const [GLUTEN, LACTOSE] = [id(11), id(12)];
const [DOUGH, SAUCE, CHEESE, HAM] = [id(21), id(22), id(23), id(24)];
const PIZZA = id(31);
const REQUEST_ID = '3f2b8c1e-5d4a-4b6f-9c7d-1a2b3c4d5e6f';

const sizeRule = (pizzaSizeId) => ({
  pizzaSizeId,
  assemblyRule: {
    doughBaseSeconds: 20,
    doughPerUnitSeconds: 5,
    sauceBaseSeconds: 10,
    saucePerDoughUnitSeconds: 3,
    perToppingOrCheeseEntrySeconds: 3,
  },
  cookingRule: { baseDurationSeconds: 60, perDoughUnitSeconds: 10, perToppingEntrySeconds: 5 },
});

let mongo;
let server;
let ai;
let aiPort = 0;
const snapshots = [];

async function startAi() {
  ai = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const { snapshot } = JSON.parse(body);
    snapshots.push(snapshot);
    const ids = snapshot.queue.pizzas.map((pizza) => pizza.id);
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        status: 'ok',
        dispatchSequence: ids,
        activities: ids.map((pizzaId) => ({ pizzaId, cooking: { endOffset: 100 } })),
        tables: [],
        diagnostics: { feasible: true, warnings: [] },
      }),
    );
  });
  ai.listen(aiPort, '127.0.0.1');
  await once(ai, 'listening');
  aiPort = ai.address().port;
}
async function stopAi() {
  if (!ai?.listening) return;
  ai.close();
  ai.closeAllConnections();
  await once(ai, 'close');
}

async function seedCatalogue() {
  await seedInitialPizzaComponentTypes();
  const typeOf = new Map((await listPizzaComponentTypes()).map((t) => [t.name, t._id]));
  await PizzaSize.create([
    { _id: SMALL, name: 'Small' },
    { _id: LARGE, name: 'Large' },
  ]);
  await Allergen.create([
    { _id: GLUTEN, name: 'Gluten' },
    { _id: LACTOSE, name: 'Lactose' },
  ]);
  const component = (_id, name, type, allergenIds, units) => ({
    _id,
    name,
    description: name,
    sellable: false,
    stockControlled: true,
    categoryId: id(41),
    pizzaComponentTypeId: typeOf.get(type),
    allergenIds,
    sizeConfigurations: Object.entries(units).map(([pizzaSizeId, stockUnitsConsumed]) => ({
      pizzaSizeId,
      price: 1,
      stockUnitsConsumed,
    })),
  });
  await Products.create([
    component(DOUGH, 'Dough', 'Base Dough', [GLUTEN], { [SMALL]: 1, [LARGE]: 3 }),
    component(SAUCE, 'Tomato', 'Base Sauce', [], { [SMALL]: 1, [LARGE]: 1 }),
    component(CHEESE, 'Mozzarella', 'Cheese', [LACTOSE], { [SMALL]: 1, [LARGE]: 2 }),
    // No configuration for the large size.
    component(HAM, 'Ham', 'Topping', [], { [SMALL]: 1 }),
    { _id: PIZZA, name: 'Margherita', description: 'Pizza', sellable: true, categoryId: id(42) },
  ]);
  await PredefinedPizza.create({
    productId: PIZZA,
    sizeIds: [SMALL, LARGE],
    defaultConfiguration: { componentIds: [DOUGH, SAUCE, CHEESE] },
  });
  await Stock.create([DOUGH, SAUCE, CHEESE, HAM].map((productId) => ({ productId, quantity: 50 })));
  await KitchenConfiguration.create({
    name: 'Kitchen',
    isActive: true,
    content: {
      operationalResources: [
        { id: 'emp-1', type: 'ASSEMBLY_EMPLOYEE', capacity: 1, availability: true },
        { id: 'oven-1', type: 'OVEN', capacity: 2, availability: true },
      ],
      preparationRuleVersions: [{ version: 1, sizeRules: [sizeRule(SMALL), sizeRule(LARGE)] }],
    },
  });
}

before(
  async () => {
    mongo = await startMongo();
    await seedCatalogue();
    await startAi();
    const app = createApp(
      loadConfig({
        NODE_ENV: 'test',
        JWT_SECRET: TEST_JWT_SECRET,
        AI_SERVICE_URL: `http://127.0.0.1:${aiPort}`,
        AI_SERVICE_KEY: 'test-only-key',
      }),
      createAuthMocks(),
    );
    server = app.listen(0);
    await once(server, 'listening');
  },
  { timeout: STARTUP_TIMEOUT_MS },
);
after(async () => {
  server?.close();
  server?.closeAllConnections();
  await stopAi();
  await mongo?.stop();
});

async function call(method, path, body) {
  const res = await fetch(`http://127.0.0.1:${server.address().port}${API_PREFIX}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${tokenFor('MANAGER')}`,
      'Content-Type': 'application/json',
    },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}
/** The body that "Special Order!" creates in the viewer. */
const simulate = (sizeId, componentIds) =>
  call('POST', '/preparation-plans/special-pizza-simulations', {
    requestId: REQUEST_ID,
    pizza: { kind: 'PERSONALIZED', pizzaProductId: PIZZA, sizeId, componentIds },
  });

/** Hash of every collection: any write changes it. */
async function databaseHash() {
  const { collections } = await mongoose.connection.db.command({ dbHash: 1 });
  return collections;
}

test('the menu gives the recipe, the roles, the allergens and the sizes of each ingredient', async () => {
  const { status, body } = await call('GET', '/orders/menu');
  assert.equal(status, 200);
  const [pizza] = body.pizzas;
  assert.deepEqual(pizza.defaultComponentIds, [DOUGH, SAUCE, CHEESE]);

  const roleOf = new Map(body.componentTypes.map((t) => [t.id, t.preparationRole]));
  const byName = Object.fromEntries(
    body.components.map((c) => [
      c.name,
      {
        role: roleOf.get(c.typeId),
        allergens: c.allergens.map(({ name }) => name),
        units: Object.fromEntries(c.prices.map((p) => [p.sizeId, p.stockUnits])),
      },
    ]),
  );
  assert.deepEqual(byName, {
    Dough: { role: 'DOUGH', allergens: ['Gluten'], units: { [SMALL]: 1, [LARGE]: 3 } },
    Tomato: { role: 'SAUCE', allergens: [], units: { [SMALL]: 1, [LARGE]: 1 } },
    Mozzarella: { role: 'CHEESE', allergens: ['Lactose'], units: { [SMALL]: 1, [LARGE]: 2 } },
    Ham: { role: 'TOPPING', allergens: [], units: { [SMALL]: 1 } },
  });
});

test('a valid request reaches the AI with the units of its size, and writes nothing', async () => {
  const hash = await databaseHash();
  const { status, body } = await simulate(LARGE, [DOUGH, SAUCE, CHEESE]);
  assert.equal(status, 200, JSON.stringify(body));
  assert.equal(body.simulated, true);
  assert.deepEqual(body.specialPizza, {
    pizzaId: `special-${REQUEST_ID}`,
    groupId: `special-group-${REQUEST_ID}`,
  });

  const { pizzas } = snapshots.at(-1).queue;
  assert.equal(pizzas.length, 1);
  assert.equal(pizzas[0].id, `special-${REQUEST_ID}`);
  assert.equal(pizzas[0].sizeId, LARGE);
  assert.deepEqual(pizzas[0].components, [
    { id: DOUGH, role: 'DOUGH', stockUnits: 3 },
    { id: SAUCE, role: 'SAUCE', stockUnits: 1 },
    { id: CHEESE, role: 'CHEESE', stockUnits: 2 },
  ]);
  assert.deepEqual(await databaseHash(), hash);
});

test('an ingredient without a configuration for the size is refused before the AI', async () => {
  const calls = snapshots.length;
  assert.equal((await simulate(SMALL, [DOUGH, HAM])).status, 200);
  assert.equal(snapshots.length, calls + 1);

  const { status, body } = await simulate(LARGE, [DOUGH, HAM]);
  assert.equal(status, 400);
  assert.equal(body.error.code, 'VALIDATION_ERROR');
  assert.equal(body.error.details.length, 1);
  assert.match(body.error.details[0].message, /Ham/);
  assert.equal(snapshots.length, calls + 1);
});

test('without the AI service it answers 503 and writes nothing; the same request works later', async () => {
  const hash = await databaseHash();
  await stopAi();
  const { status, body } = await simulate(SMALL, [DOUGH]);
  assert.equal(status, 503);
  assert.equal(body.error.code, 'SERVICE_UNAVAILABLE');
  assert.deepEqual(await databaseHash(), hash);
  // The options do not depend on the AI service.
  assert.equal((await call('GET', '/orders/menu')).status, 200);

  await startAi();
  const retried = await simulate(SMALL, [DOUGH]);
  assert.equal(retried.status, 200);
  assert.equal(retried.body.specialPizza.pizzaId, `special-${REQUEST_ID}`);
});
