import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { createExecutionHistoryService } from '../../src/application/preparation-execution/execution-history.service.js';
import { createOrderService } from '../../src/application/orders/order.service.js';
import DeliveryMarker from '../../src/infrastructure/orders/delivery-marker.model.js';
import * as markerRepository from '../../src/infrastructure/orders/delivery-marker.repository.js';
import Order from '../../src/infrastructure/orders/order.model.js';
import * as orderRepository from '../../src/infrastructure/orders/order.repository.js';
import { buildCatalogue, IDS as I } from '../../test/domain/fixtures/order-catalogue.js';
import {
  at,
  executionId,
  ORDER_ID,
  orderWith,
  pizzaId,
  plan,
} from '../../test/support/execution-history-fixtures.js';
import { startMongo, STARTUP_TIMEOUT_MS } from '../support/mongo-container.js';

/**
 * Integration tests (BCK18): completion, marker release, history and corrections with orders and
 * markers in a real MongoDB. The plans are fixed, because the service only reads them.
 */
const OTHER_ID = '6750a1b2c3d4e5f6a7b8c902';
let mongo;

const createService = (overrides) =>
  createExecutionHistoryService({
    planRepository: { findPlanByVersion: async (version) => plan(version) },
    clock: { now: () => at(150) },
    logger: { error: () => {} },
    ...overrides,
  });
const service = createService();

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
  await Promise.all([
    Order.deleteMany({}),
    DeliveryMarker.updateMany({}, { $set: { active: null } }),
  ]);
});

const hold = (orderId) =>
  markerRepository.reserve('M07', { orderId, submissionKey: 's1', reservedAt: at(-60) });
async function storeOrder(progress, overrides) {
  await Order.create(orderWith(progress, overrides));
  if (!progress.every((p) => p === 'COMPLETED')) await hold(ORDER_ID);
}
/** Another order, of a table without marker, started 100 s later by emp-2. */
async function storeOtherOrder(progress) {
  const order = orderWith(progress, {
    _id: OTHER_ID,
    submissionKey: 's2',
    deliveryType: 'NON_TABLE',
    deliveryMarker: null,
  });
  order.workItems.forEach((w, i) => {
    w.id = `${OTHER_ID}-1-${i + 1}`;
    if (!w.execution) return;
    w.execution.id = `6750a1b2c3d4e5f6a7b8c96${i + 1}`;
    w.execution.startedAt = at(100);
    w.execution.employeeId = 'emp-2';
  });
  await Order.create(order);
}
const complete = (n, idempotencyKey = `c${n}`, target = service) =>
  target.completePizza({
    workItemId: pizzaId(n),
    executionId: executionId(n),
    userId: 'user-2',
    idempotencyKey,
  });
const correct = (overrides) =>
  service.correctExecution({
    executionId: executionId(1),
    revision: 0,
    reason: 'Recorded late',
    cooking: { endedAt: at(135) },
    userId: 'manager-1',
    idempotencyKey: 'k1',
    ...overrides,
  });
const stored = () => Order.findById(ORDER_ID).lean();
const holderOf = async (code) => (await markerRepository.findByCode(code))?.active?.orderId ?? null;

test('one of two pizzas is ready: the order is not, and the marker stays in use', async () => {
  await storeOrder(['COOKED', 'COOKING']);
  await complete(1);
  const order = await stored();
  assert.deepEqual(
    [order.status, ...order.workItems.map(({ status }) => status)],
    ['IN_PREPARATION', 'COMPLETED', 'IN_PROGRESS'],
  );
  assert.equal(order.deliveryMarker.releasedAt, null);
  assert.equal(await holderOf('M07'), ORDER_ID);
  await assert.rejects(complete(2), { code: 'ACTIVITIES_NOT_FINISHED' });
});

test('the last pizza makes the order ready, frees the marker and keeps its history', async () => {
  await storeOrder(['COMPLETED', 'COOKED'], {
    deliveryMarker: { code: 'M07', assignedAt: at(-60), releasedAt: null },
  });
  const entry = await complete(2);
  assert.equal(entry.order.status, 'READY');
  const { status, deliveryMarker } = await stored();
  assert.equal(status, 'READY');
  assert.deepEqual(deliveryMarker, { code: 'M07', assignedAt: at(-60), releasedAt: at(150) });
  assert.equal(await holderOf('M07'), null);
});

test('every pizza completed at the same time: the order is ready once, with all of them', async () => {
  for (let round = 0; round < 5; round += 1) {
    await Order.deleteMany({});
    await storeOrder(['COOKED', 'COOKED', 'COOKED']);
    await Promise.all([1, 2, 3].map((n) => complete(n)));
    const order = await stored();
    assert.equal(order.status, 'READY');
    assert.ok(order.workItems.every(({ status }) => status === 'COMPLETED'));
    assert.deepEqual(order.deliveryMarker.releasedAt, at(150));
    assert.equal(await holderOf('M07'), null);
  }
});

test('10 simultaneous completions of a pizza store one, for a retry and for other keys', async () => {
  await storeOrder(['COOKED', 'COOKED']);
  const retries = await Promise.all(Array.from({ length: 10 }, () => complete(1)));
  for (const entry of retries) assert.deepEqual(entry, retries[0]);

  const results = await Promise.allSettled(
    Array.from({ length: 10 }, (_, i) => complete(2, `other-${i}`)),
  );
  assert.equal(results.filter(({ status }) => status === 'fulfilled').length, 1);
  for (const { reason } of results.filter(({ status }) => status === 'rejected')) {
    assert.equal(reason.code, 'PIZZA_ALREADY_COMPLETED');
  }
});

test('a late retry never frees a marker that another order already uses', async () => {
  await storeOrder(['COOKED']);
  await complete(1);
  await markerRepository.reserve('M07', {
    orderId: OTHER_ID,
    submissionKey: 's2',
    reservedAt: at(160),
  });
  await complete(1);
  assert.equal(await holderOf('M07'), OTHER_ID);
});

test('a marker that was not freed is recovered by the next order that asks for it', async () => {
  await storeOrder(['COOKED']);
  const crashing = createService({
    markerRepository: {
      release: async () => {
        throw new Error('Process stopped');
      },
    },
  });
  await complete(1, 'c1', crashing);
  assert.equal(await holderOf('M07'), ORDER_ID);

  let seq = 1;
  const orders = createOrderService({
    orderRepository,
    markerRepository,
    counterRepository: { nextBlock: async () => (seq += 10) },
    catalogueRepository: { loadCatalogue: async () => buildCatalogue() },
    guestTokens: {},
    clock: { now: () => at(151) },
  });
  const { order } = await orders.submit(
    { guest: false, userId: 'customer-2' },
    {
      delivery: { type: 'TABLE', marker: 'M07' },
      items: [{ kind: 'PREDEFINED', pizzaProductId: I.MARGHERITA, sizeId: I.MEDIUM, quantity: 1 }],
    },
    'submission-2',
  );
  assert.equal(await holderOf('M07'), order.id);
  assert.deepEqual((await stored()).deliveryMarker.releasedAt, at(150));
});

test('the history filters by period, order, resource and state, most recent first', async () => {
  await storeOrder(['COMPLETED', 'COOKED', 'QUEUED'], {
    deliveryMarker: { code: 'M07', assignedAt: at(-60), releasedAt: null },
  });
  await storeOtherOrder(['ASSEMBLING']);
  const other = `${OTHER_ID}-1-1`;
  const find = async (filters) => {
    const { items, total } = await service.searchExecutions({ page: 1, pageSize: 25, ...filters });
    assert.equal(total, items.length);
    return items.map(({ workItemId }) => workItemId);
  };
  assert.deepEqual(await find({}), [other, pizzaId(1), pizzaId(2)], 'never a waiting pizza');
  assert.deepEqual(await find({ from: at(0), to: at(100) }), [pizzaId(1), pizzaId(2)]);
  assert.deepEqual(await find({ from: at(100) }), [other]);
  assert.deepEqual(await find({ from: at(101) }), []);
  assert.deepEqual(await find({ orderId: ORDER_ID }), [pizzaId(1), pizzaId(2)]);
  assert.deepEqual(await find({ resourceId: 'emp-2' }), [other]);
  assert.deepEqual(await find({ resourceId: 'oven-1' }), [pizzaId(1), pizzaId(2)]);
  assert.deepEqual(await find({ status: 'COMPLETED' }), [pizzaId(1)]);
  assert.deepEqual(await find({ status: 'IN_PROGRESS', resourceId: 'emp-1' }), [pizzaId(2)]);

  const second = await service.searchExecutions({ page: 2, pageSize: 2 });
  assert.deepEqual([second.total, second.items.map((i) => i.workItemId)], [3, [pizzaId(2)]]);
});

test('a correction changes only its values and keeps the old ones', async () => {
  await storeOrder(['COMPLETED']);
  const previous = await stored();
  await correct();
  const entry = await correct({
    revision: 1,
    reason: 'Wrong employee and slot',
    assembly: { employeeId: 'emp-2' },
    cooking: { slot: 2 },
    idempotencyKey: 'k2',
  });
  assert.deepEqual(
    entry.corrections.map(({ reason, changes }) => [reason, changes]),
    [
      ['Recorded late', [{ field: 'cooking.endedAt', from: at(140), to: at(135) }]],
      [
        'Wrong employee and slot',
        [
          { field: 'assembly.employeeId', from: 'emp-1', to: 'emp-2' },
          { field: 'cooking.slot', from: 1, to: 2 },
        ],
      ],
    ],
  );
  const current = await stored();
  const [{ execution }] = current.workItems;
  assert.deepEqual([execution.employeeId, execution.cooking.slot], ['emp-2', 2]);
  assert.deepEqual(execution.cooking.endedAt, at(135));
  assert.equal(execution.cooking.differences.endDelaySeconds, 0);
  assert.deepEqual(execution.completion, previous.workItems[0].execution.completion);
  assert.deepEqual(execution.request, previous.workItems[0].execution.request);
  assert.deepEqual(
    [current.status, current.deliveryMarker],
    [previous.status, previous.deliveryMarker],
  );

  // The planning reads the corrected values, without the audit data.
  const planned = (await orderRepository.findExecutionsByWorkItemIds([pizzaId(1)])).get(pizzaId(1));
  assert.deepEqual(planned.cooking.endedAt, at(135));
  assert.equal('corrections' in planned || 'completion' in planned, false);
});

test('10 simultaneous corrections of the same revision: one is stored', async () => {
  await storeOrder(['COMPLETED']);
  const results = await Promise.allSettled(
    Array.from({ length: 10 }, (_, i) => correct({ idempotencyKey: `k${i}` })),
  );
  assert.equal(results.filter(({ status }) => status === 'fulfilled').length, 1);
  for (const { reason } of results.filter(({ status }) => status === 'rejected')) {
    assert.equal(reason.code, 'EXECUTION_CHANGED');
  }
  assert.equal((await stored()).workItems[0].execution.corrections.length, 1);
});
