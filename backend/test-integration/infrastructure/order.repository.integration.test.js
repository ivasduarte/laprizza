import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import Order from '../../src/infrastructure/orders/order.model.js';
import * as orderRepository from '../../src/infrastructure/orders/order.repository.js';
import { startMongo, STARTUP_TIMEOUT_MS } from '../support/mongo-container.js';

/**
 * Integration tests: the pending-orders listing of the Order repository (AI07) against a real
 * MongoDB (Testcontainers). They cover what mocks cannot: the aggregation, the order-level limit
 * and the ordering by acceptance sequence.
 */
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
  await Order.deleteMany({});
});

let nextSeq = 1;

/** One order with one pizza per status given, acceptance sequences increasing across orders. */
async function createOrder(key, statuses) {
  const confirmedAt = new Date('2026-12-10T10:00:00Z');
  const workItems = statuses.map((status, unitIndex) => ({
    id: `${key}-0-${unitIndex}`,
    itemIndex: 0,
    unitIndex,
    acceptanceSeq: nextSeq++,
    enqueuedAt: confirmedAt,
    status,
  }));
  return Order.create({
    owner: { type: 'GUEST', userId: null },
    submissionKey: `sub-${key}`,
    requestHash: `hash-${key}`,
    status: 'CONFIRMED',
    confirmedAt,
    deliveryType: 'NON_TABLE',
    group: { kind: 'ORDER', id: `g-${key}` },
    items: [
      {
        index: 0,
        kind: 'PREDEFINED',
        quantity: statuses.length,
        pizza: { productId: 'p1', name: 'Margherita' },
        size: { id: 's-m', name: 'Medium' },
        components: [
          {
            id: 'c-dough',
            name: 'Dough',
            typeId: 't1',
            typeName: 'Base Dough',
            assemblyOrder: 1,
            stockUnits: 2,
            price: 1,
          },
        ],
        unitPrice: 9,
        lineTotal: 9 * statuses.length,
      },
    ],
    total: 9 * statuses.length,
    workItems,
  });
}

const workItemIds = (rows) => rows.map((r) => r.workItem.id);

test('returns every pizza of a pending order, including the started ones', async () => {
  await createOrder('a', ['COMPLETED', 'IN_PROGRESS', 'QUEUED']);

  const { rows, truncated } = await orderRepository.listWorkItemsOfPendingOrders();

  assert.deepEqual(workItemIds(rows), ['a-0-0', 'a-0-1', 'a-0-2']);
  assert.deepEqual(
    rows.map((r) => r.workItem.status),
    ['COMPLETED', 'IN_PROGRESS', 'QUEUED'],
  );
  assert.equal(rows[0].item.pizza.name, 'Margherita');
  assert.equal(rows[0].group.id, 'g-a');
  assert.equal(truncated, false);
});

test('leaves out orders with nothing queued, however many there are', async () => {
  for (let i = 0; i < 5; i += 1) await createOrder(`done${i}`, ['COMPLETED', 'COMPLETED']);
  await createOrder('pending', ['QUEUED']);

  const { rows, truncated } = await orderRepository.listWorkItemsOfPendingOrders({ maxOrders: 2 });

  assert.deepEqual(workItemIds(rows), ['pending-0-0']);
  assert.equal(truncated, false);
});

test('limits by orders, oldest pending first, never cutting an order in half', async () => {
  await createOrder('first', ['COMPLETED', 'QUEUED', 'QUEUED']);
  await createOrder('second', ['QUEUED', 'QUEUED']);
  await createOrder('third', ['QUEUED']);

  const { rows, truncated, maxOrders } = await orderRepository.listWorkItemsOfPendingOrders({
    maxOrders: 2,
  });

  assert.deepEqual(workItemIds(rows), [
    'first-0-0',
    'first-0-1',
    'first-0-2',
    'second-0-0',
    'second-0-1',
  ]);
  assert.equal(truncated, true);
  assert.equal(maxOrders, 2);
});

test('is empty and not truncated when nothing is pending', async () => {
  await createOrder('done', ['COMPLETED']);

  assert.deepEqual(await orderRepository.listWorkItemsOfPendingOrders(), {
    rows: [],
    truncated: false,
    maxOrders: orderRepository.MAX_PENDING_ORDERS,
  });
});
