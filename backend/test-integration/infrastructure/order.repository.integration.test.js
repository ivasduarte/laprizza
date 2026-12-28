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

test('includes an order whose last pizzas are in progress (BCK16)', async () => {
  await createOrder('running', ['COMPLETED', 'IN_PROGRESS']);

  const { rows } = await orderRepository.listWorkItemsOfPendingOrders();

  assert.deepEqual(workItemIds(rows), ['running-0-0', 'running-0-1']);
});

test('leaves out orders with everything completed, however many there are', async () => {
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

test('lists the current state of every pizza of the given orders only (BCK14)', async () => {
  const first = await createOrder('first', ['COMPLETED', 'IN_PROGRESS', 'QUEUED']);
  const second = await createOrder('second', ['QUEUED']);
  await createOrder('other', ['QUEUED']);
  await Order.updateOne({ _id: second._id }, { status: 'CANCELLED' });

  const states = await orderRepository.listWorkItemStates([
    String(first._id),
    String(second._id),
    'not-an-id',
    '6750a1b2c3d4e5f6a7b8c901', // does not exist
  ]);

  assert.deepEqual(
    states.sort((a, b) => a.id.localeCompare(b.id)),
    [
      { id: 'first-0-0', status: 'COMPLETED', orderStatus: 'CONFIRMED' },
      { id: 'first-0-1', status: 'IN_PROGRESS', orderStatus: 'CONFIRMED' },
      { id: 'first-0-2', status: 'QUEUED', orderStatus: 'CONFIRMED' },
      { id: 'second-0-0', status: 'QUEUED', orderStatus: 'CANCELLED' },
    ],
  );
  assert.deepEqual(await orderRepository.listWorkItemStates([]), []);
  assert.deepEqual(await orderRepository.listWorkItemStates(['not-an-id']), []);
});

test('lists the orders with queued pizzas, with the state of all their pizzas (BCK14)', async () => {
  const first = await createOrder('first', ['COMPLETED', 'QUEUED']);
  await createOrder('started', ['IN_PROGRESS', 'COMPLETED']);
  const cancelled = await createOrder('cancelled', ['QUEUED']);
  await Order.updateOne({ _id: cancelled._id }, { status: 'CANCELLED' });
  await Order.updateOne(
    { _id: first._id },
    { deliveryMarker: { code: 'M07', assignedAt: new Date() } },
  );

  const orders = await orderRepository.listOrdersWithQueuedPizzas();

  assert.deepEqual(orders, [
    {
      id: String(first._id),
      confirmedAt: first.confirmedAt,
      deliveryMarker: 'M07',
      pizzas: first.workItems.map(({ id, status, acceptanceSeq }) => ({
        id,
        status,
        acceptanceSeq,
      })),
    },
  ]);
});

const executionOf = (workItemId, id) =>
  Object.freeze({
    id,
    workItemId,
    planVersion: 7,
    startedAt: new Date('2026-12-26T12:00:00Z'),
    startedBy: 'user-1',
    employeeId: 'emp-2',
    departures: Object.freeze(['DIFFERENT_EMPLOYEE']),
    reason: 'Break',
  });

test('of simultaneous starts of the same pizza, exactly one is stored (BCK16)', async () => {
  const order = (await createOrder('a', ['QUEUED', 'QUEUED'])).toObject();
  const ids = Array.from({ length: 10 }, (_, i) => `exec-${i}`);

  const results = await Promise.all(
    ids.map((id) => orderRepository.startWorkItem({ order, execution: executionOf('a-0-0', id) })),
  );

  const winners = ids.filter((_, i) => results[i] !== null);
  assert.equal(winners.length, 1);
  const stored = await orderRepository.findById(order._id);
  assert.equal(stored.status, 'IN_PREPARATION');
  assert.deepEqual(
    stored.workItems.map((w) => [w.status, w.execution?.id]),
    [
      ['IN_PROGRESS', winners[0]],
      ['QUEUED', undefined],
    ],
  );
  assert.deepEqual(
    await orderRepository.findExecutionsByWorkItemIds(['a-0-0', 'a-0-1']),
    new Map([['a-0-0', { ...executionOf('a-0-0', winners[0]) }]]),
  );
});

test('two pizzas of the same order can start at the same time (BCK16)', async () => {
  const order = (await createOrder('a', ['QUEUED', 'QUEUED'])).toObject();

  const results = await Promise.all(
    ['a-0-0', 'a-0-1'].map((id) =>
      orderRepository.startWorkItem({ order, execution: executionOf(id, `exec-${id}`) }),
    ),
  );

  assert.ok(results.every(Boolean));
  const stored = await orderRepository.findById(order._id);
  assert.equal(stored.status, 'IN_PREPARATION');
  assert.deepEqual(
    stored.workItems.map((w) => [w.status, w.execution.id]),
    [
      ['IN_PROGRESS', 'exec-a-0-0'],
      ['IN_PROGRESS', 'exec-a-0-1'],
    ],
  );
});

test('a refused start changes nothing (BCK16)', async () => {
  const started = (await createOrder('started', ['IN_PROGRESS', 'QUEUED'])).toObject();
  const cancelled = (await createOrder('cancelled', ['QUEUED'])).toObject();
  await Order.updateOne({ _id: cancelled._id }, { status: 'CANCELLED' });

  for (const [order, pizzaId] of [
    [started, 'started-0-0'],
    [started, 'unknown'],
    [cancelled, 'cancelled-0-0'], // read before the cancellation
  ]) {
    const before = await orderRepository.findById(order._id);
    const execution = executionOf(pizzaId, 'exec-1');
    assert.equal(await orderRepository.startWorkItem({ order, execution }), null);
    assert.deepEqual(await orderRepository.findById(order._id), before);
  }
});

test('an order created before BCK16 can be read and started', async () => {
  const { _id } = await createOrder('old', ['QUEUED']);
  const raw = await Order.collection.findOne({ _id });
  assert.equal('execution' in raw.workItems[0], false);

  const order = await orderRepository.findById(_id);
  assert.deepEqual(await orderRepository.findExecutionsByWorkItemIds(['old-0-0']), new Map());
  const execution = executionOf('old-0-0', 'exec-1');
  assert.ok(await orderRepository.startWorkItem({ order, execution }));
});

test('the pizza id is indexed (BCK16)', async () => {
  const indexes = await Order.collection.indexes();
  assert.ok(indexes.some(({ name }) => name === 'workItems.id_1'));
});

const differences = {
  startDelaySeconds: 0,
  endDelaySeconds: 5,
  plannedDurationSeconds: 55,
  actualDurationSeconds: 60,
  resources: ['DIFFERENT_EMPLOYEE'],
};
const assemblyRecord = (endedBy = 'user-2') => ({
  endedAt: new Date('2026-12-26T12:01:00Z'),
  endedBy,
  planVersion: 7,
  differences,
});
const cookingRecord = (startedBy = 'user-2') => ({
  ovenId: 'oven-1',
  slot: 2,
  startedAt: new Date('2026-12-26T12:02:00Z'),
  startedBy,
  endedAt: null,
  endedBy: null,
  planVersion: 8,
  differences: {
    ...differences,
    endDelaySeconds: null,
    actualDurationSeconds: null,
    resources: ['DIFFERENT_SLOT'],
  },
});
const cookingEnd = (endedBy = 'user-3') => ({
  ...cookingRecord(),
  endedAt: new Date('2026-12-26T12:04:00Z'),
  endedBy,
  differences: { ...differences, resources: ['DIFFERENT_SLOT'] },
});

/** An order with a second waiting pizza and the first one started as BCK16 stores it. */
async function createStartedOrder(key) {
  const order = (await createOrder(key, ['QUEUED', 'QUEUED'])).toObject();
  const pizzaId = `${key}-0-0`;
  await orderRepository.startWorkItem({ order, execution: executionOf(pizzaId, `exec-${key}`) });
  return { orderId: order._id, target: { workItemId: pizzaId, executionId: `exec-${key}` } };
}

const requestOf = (key) => ({ key, requestHash: `hash-${key}` });
const readExecution = async ({ workItemId }) =>
  (await orderRepository.findExecutionsByWorkItemIds([workItemId])).get(workItemId);

test('a pizza started by BCK16 goes through every progress event (BCK17)', async () => {
  const { orderId, target } = await createStartedOrder('a');
  const before = await orderRepository.findById(orderId);

  const events = [
    [orderRepository.storeAssemblyEnd, assemblyRecord(), 'k1'],
    [orderRepository.storeCookingStart, cookingRecord(), 'k2'],
    [orderRepository.storeCookingEnd, cookingEnd(), 'k3'],
  ];
  for (const [store, record, key] of events) {
    assert.ok(await store({ ...target, record, request: requestOf(key) }));
  }

  assert.deepEqual(await readExecution(target), {
    ...executionOf(target.workItemId, target.executionId),
    assembly: assemblyRecord(),
    cooking: cookingEnd(),
  });

  const stored = await orderRepository.findById(orderId);
  const { execution } = stored.workItems[0];
  assert.deepEqual(
    [execution.assembly.endRequest, execution.cooking.startRequest, execution.cooking.endRequest],
    ['k1', 'k2', 'k3'].map(requestOf),
  );
  // Only the execution changed: not the pizza, its stock flag, the other pizza nor the order.
  const withoutProgress = (order) => ({
    ...order,
    updatedAt: null,
    workItems: order.workItems.map((item) => ({ ...item, execution: item.execution?.id })),
  });
  assert.deepEqual(withoutProgress(stored), withoutProgress(before));
});

test('of simultaneous events for the same transition, exactly one is stored (BCK17)', async () => {
  const { target } = await createStartedOrder('a');
  const users = Array.from({ length: 10 }, (_, i) => `user-${i}`);
  const race = async (store, recordOf) => {
    const results = await Promise.all(
      users.map((user) => store({ ...target, record: recordOf(user) })),
    );
    const winners = users.filter((_, i) => results[i] !== null);
    assert.equal(winners.length, 1);
    return winners[0];
  };

  const assemblyWinner = await race(orderRepository.storeAssemblyEnd, assemblyRecord);
  const startWinner = await race(orderRepository.storeCookingStart, cookingRecord);
  const endWinner = await race(orderRepository.storeCookingEnd, cookingEnd);

  const { assembly, cooking } = await readExecution(target);
  assert.deepEqual(
    [assembly.endedBy, cooking.startedBy, cooking.endedBy],
    [assemblyWinner, startWinner, endWinner],
  );
});

test('an event out of order, repeated or of another execution changes nothing (BCK17)', async () => {
  const { orderId, target } = await createStartedOrder('a');
  const refused = async (store, record, overrides = {}) => {
    const before = await orderRepository.findById(orderId);
    assert.equal(await store({ ...target, record, ...overrides }), null);
    assert.deepEqual(await orderRepository.findById(orderId), before);
  };
  const { storeAssemblyEnd, storeCookingStart, storeCookingEnd } = orderRepository;

  // Assembly open.
  await refused(storeCookingStart, cookingRecord());
  await refused(storeCookingEnd, cookingEnd());
  await refused(storeAssemblyEnd, assemblyRecord(), { executionId: 'exec-other' });
  await refused(storeAssemblyEnd, assemblyRecord(), { workItemId: 'a-0-1' }); // still waiting
  // Assembly ended.
  assert.ok(await storeAssemblyEnd({ ...target, record: assemblyRecord() }));
  await refused(storeAssemblyEnd, assemblyRecord('late'));
  await refused(storeCookingEnd, cookingEnd());
  // Cooking open, then ended.
  assert.ok(await storeCookingStart({ ...target, record: cookingRecord() }));
  await refused(storeCookingStart, cookingRecord('late'));
  assert.ok(await storeCookingEnd({ ...target, record: cookingEnd() }));
  await refused(storeCookingEnd, cookingEnd('late'));
  await refused(storeCookingStart, cookingRecord('late'));
});

test('two pizzas of the same order progress at the same time (BCK17)', async () => {
  const { orderId, target } = await createStartedOrder('a');
  const order = await orderRepository.findById(orderId);
  await orderRepository.startWorkItem({ order, execution: executionOf('a-0-1', 'exec-2') });
  const targets = [target, { workItemId: 'a-0-1', executionId: 'exec-2' }];

  const results = await Promise.all(
    targets.map((t, i) =>
      orderRepository.storeAssemblyEnd({ ...t, record: assemblyRecord(`user-${i}`) }),
    ),
  );

  assert.ok(results.every(Boolean));
  const executions = await Promise.all(targets.map(readExecution));
  assert.deepEqual(
    executions.map(({ id, assembly }) => [id, assembly.endedBy]),
    [
      ['exec-a', 'user-0'],
      ['exec-2', 'user-1'],
    ],
  );
});
