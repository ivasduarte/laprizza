import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import {
  adjustStock,
  deductPizzaStock,
  restorePizzaStock,
} from '../../src/application/stock/stock.service.js';
import Stock from '../../src/infrastructure/stock/stock.model.js';
import * as stockRepository from '../../src/infrastructure/stock/stock.repository.js';
import { startMongo, STARTUP_TIMEOUT_MS } from '../support/mongo-container.js';

/** Integration tests (BCK16): simultaneous stock changes against a real MongoDB. */
const DOUGH = '6750a1b2c3d4e5f6a7b8c901';
const HAM = '6750a1b2c3d4e5f6a7b8c902';
const PIZZA = [
  { id: HAM, stockUnits: 1 },
  { id: DOUGH, stockUnits: 2 },
];
let mongo;

before(
  async () => {
    mongo = await startMongo();
  },
  { timeout: STARTUP_TIMEOUT_MS },
);
after(async () => {
  await mongo?.stop();
});
beforeEach(async () => {
  await Stock.deleteMany({});
});

const setStock = (dough, ham) =>
  Stock.create([
    { productId: DOUGH, quantity: dough },
    { productId: HAM, quantity: ham },
  ]);
const quantities = async () =>
  (await Stock.find().sort({ productId: 1 }).lean()).map(({ quantity }) => quantity);
const attempt = (times, action) => Promise.allSettled(Array.from({ length: times }, action));

test('simultaneous deductions of the same components are all counted', async () => {
  await setStock(100, 50);
  const results = await attempt(20, () => deductPizzaStock(PIZZA));
  assert.ok(results.every((r) => r.status === 'fulfilled'));
  assert.deepEqual(await quantities(), [60, 30]);
});

test('with stock for 3 pizzas, 10 simultaneous deductions never go negative', async () => {
  await setStock(6, 50);
  const results = await attempt(10, () => deductPizzaStock(PIZZA));
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 3);
  assert.ok(
    results.every((r) => r.status === 'fulfilled' || r.reason.code === 'STOCK_INSUFFICIENT'),
  );
  assert.deepEqual(await quantities(), [0, 47]);
});

test('when one component is short, the others are restored', async () => {
  await setStock(10, 0);
  await attempt(10, () => deductPizzaStock(PIZZA));
  assert.deepEqual(await quantities(), [10, 0]);
});

test('a restore gives back what the pizza took', async () => {
  await setStock(10, 5);
  await deductPizzaStock(PIZZA);
  await restorePizzaStock(PIZZA);
  assert.deepEqual(await quantities(), [10, 5]);
});

test('manual movements made at the same time do not lose deductions', async () => {
  await setStock(100, 50);
  const productsRepository = {
    findById: async (id) => ({ _id: id, name: 'Dough', stockControlled: true }),
  };
  const repos = { productsRepository, stockRepository };
  await Promise.all([
    attempt(10, () => deductPizzaStock(PIZZA)),
    attempt(10, () => adjustStock(DOUGH, 5, 'increase', repos)),
  ]);
  assert.deepEqual(await quantities(), [130, 40]);
});
