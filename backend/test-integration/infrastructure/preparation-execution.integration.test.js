import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { createPreparationExecutionService } from '../../src/application/preparation-execution/preparation-execution.service.js';
import Order from '../../src/infrastructure/orders/order.model.js';
import * as orderRepository from '../../src/infrastructure/orders/order.repository.js';
import Stock from '../../src/infrastructure/stock/stock.model.js';
import { startMongo, STARTUP_TIMEOUT_MS } from '../support/mongo-container.js';

/**
 * Integration tests (BCK16): simultaneous starts with orders and stock in a real MongoDB. The
 * plan and the kitchen are fixed, because the start only reads them.
 */
const NOW = new Date('2026-12-26T12:00:00Z');
const DOUGH = '6750a1b2c3d4e5f6a7b8c901';
const PIZZAS = ['p1', 'p2'];
const kitchen = {
  id: 'kitchen-1',
  resourceConfigVersion: 1,
  operationalResources: PIZZAS.map((id) => ({
    id: `emp-${id}`,
    type: 'ASSEMBLY_EMPLOYEE',
    capacity: 1,
  })),
};
const activePlan = {
  planVersion: 7,
  planOrigin: NOW,
  input: {
    snapshot: { kitchenConfiguration: kitchen, queue: { pizzas: PIZZAS.map((id) => ({ id })) } },
  },
  result: {
    activities: PIZZAS.map((id) => ({
      pizzaId: id,
      assembly: { employeeId: `emp-${id}`, startOffset: 0 },
    })),
  },
};
const service = createPreparationExecutionService({
  loadKitchenConfiguration: async () => kitchen,
  startToleranceSeconds: 60,
  planRepository: { findPlanById: async () => activePlan },
  controlRepository: { findControl: async () => ({ activePlanId: 'plan-1' }) },
  clock: { now: () => NOW },
});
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
  await Promise.all([Order.deleteMany({}), Stock.deleteMany({})]);
  await Order.create({
    owner: { type: 'GUEST' },
    submissionKey: 's1',
    requestHash: 'h1',
    status: 'CONFIRMED',
    confirmedAt: NOW,
    deliveryType: 'NON_TABLE',
    group: { kind: 'ORDER', id: 'g1' },
    items: [
      {
        index: 0,
        kind: 'PREDEFINED',
        quantity: 2,
        pizza: { productId: 'x', name: 'Margherita' },
        size: { id: 'm', name: 'Medium' },
        components: [
          {
            id: DOUGH,
            name: 'Dough',
            typeId: 't1',
            typeName: 'Dough',
            assemblyOrder: 1,
            stockUnits: 2,
            price: 1,
          },
        ],
        unitPrice: 9,
        lineTotal: 18,
      },
    ],
    total: 18,
    workItems: PIZZAS.map((id, i) => ({
      id,
      itemIndex: 0,
      unitIndex: i + 1,
      acceptanceSeq: i + 1,
      enqueuedAt: NOW,
      status: 'QUEUED',
    })),
  });
});

const start = (workItemId, idempotencyKey) =>
  service.startExecution({
    workItemId,
    employeeId: `emp-${workItemId}`,
    userId: 'user-1',
    idempotencyKey,
  });
const setStock = (quantity) => Stock.create({ productId: DOUGH, quantity });
const stockLeft = async () => (await Stock.findOne({ productId: DOUGH }).lean()).quantity;

test('10 simultaneous retries of one start give one execution and one deduction', async () => {
  await setStock(100);
  const results = await Promise.all(Array.from({ length: 10 }, () => start('p1', 'k1')));

  assert.equal(results.filter(({ created }) => created).length, 1);
  assert.equal(new Set(results.map(({ execution }) => execution.id)).size, 1);
  assert.equal(await stockLeft(), 98);
  assert.deepEqual(await start('p1', 'k1'), { ...results[0], created: false });
  assert.equal(await stockLeft(), 98);
});

test('10 simultaneous starts with different keys: one is stored, the others are refused', async () => {
  await setStock(100);
  const results = await Promise.allSettled(
    Array.from({ length: 10 }, (_, i) => start('p1', `k${i}`)),
  );

  assert.equal(results.filter(({ status }) => status === 'fulfilled').length, 1);
  for (const { status, reason } of results) {
    if (status === 'rejected') assert.equal(reason.code, 'PIZZA_NOT_QUEUED');
  }
  assert.equal(await stockLeft(), 98);
});

test('with stock for one pizza, only one of two pizzas starts', async () => {
  await setStock(2);
  const results = await Promise.allSettled([start('p1', 'k1'), start('p2', 'k2')]);

  assert.deepEqual(results.map(({ status }) => status).sort(), ['fulfilled', 'rejected']);
  assert.equal(results.find((r) => r.reason).reason.code, 'STOCK_INSUFFICIENT');
  assert.equal(await stockLeft(), 0);
  const order = await orderRepository.findByWorkItemId('p1');
  assert.equal(order.status, 'IN_PREPARATION');
  assert.deepEqual(
    order.workItems.map((w) => [w.status, w.stockDeducted, Boolean(w.execution)]).sort(),
    [
      ['IN_PROGRESS', true, true],
      ['QUEUED', false, false],
    ],
  );
});

test('a start refused for lack of stock changes nothing', async () => {
  await setStock(1);
  const before = await orderRepository.findByWorkItemId('p1');
  await assert.rejects(start('p1', 'k1'), { code: 'STOCK_INSUFFICIENT' });
  assert.deepEqual(await orderRepository.findByWorkItemId('p1'), before);
  assert.equal(await stockLeft(), 1);
});
