import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import Order from '../../src/infrastructure/orders/order.model.js';
import {
  findByWorkItemId,
  findExecutionsByWorkItemIds,
  findOpenAssemblyId,
  startWorkItem,
  storeAssemblyEnd,
  storeCookingEnd,
  storeCookingStart,
  storeCompletion,
  storeCorrection,
} from '../../src/infrastructure/orders/order.repository.js';

const ORDER_ID = '6750a1b2c3d4e5f6a7b8c901';
const storedExecution = Object.freeze({
  id: 'exec-1',
  planVersion: 7,
  startedAt: new Date('2026-12-26T12:00:00Z'),
  startedBy: 'user-1',
  employeeId: 'emp-1',
  departures: Object.freeze([]),
  reason: null,
});
const execution = Object.freeze({ ...storedExecution, workItemId: 'p1' });

const order = (status = 'CONFIRMED') => ({
  _id: ORDER_ID,
  status,
  workItems: [
    { id: 'p1', status: 'QUEUED' },
    { id: 'p2', status: 'QUEUED' },
  ],
});

const lean = (value) => ({
  lean: async () => {
    if (value instanceof Error) throw value;
    return value;
  },
});

test('BCK16: a start writes the execution, the pizza and the order in one conditional update', async () => {
  const updated = { _id: ORDER_ID, status: 'IN_PREPARATION' };
  const model = { findOneAndUpdate: mock.fn(() => lean(updated)) };

  assert.equal(await startWorkItem({ order: order(), execution }, { model }), updated);

  assert.equal(model.findOneAndUpdate.mock.callCount(), 1);
  assert.deepEqual(model.findOneAndUpdate.mock.calls[0].arguments, [
    {
      _id: ORDER_ID,
      status: { $in: ['CONFIRMED', 'IN_PREPARATION'] },
      workItems: { $elemMatch: { id: 'p1', status: 'QUEUED', stockDeducted: { $ne: true } } },
    },
    {
      $set: {
        status: 'IN_PREPARATION',
        'workItems.$.status': 'IN_PROGRESS',
        'workItems.$.stockDeducted': true,
        'workItems.$.execution': storedExecution,
      },
    },
    { returnDocument: 'after' },
  ]);
});

test('BCK16: a start that matches nothing returns null', async () => {
  const model = { findOneAndUpdate: mock.fn(() => lean(null)) };
  assert.equal(await startWorkItem({ order: order(), execution }, { model }), null);
});

test('BCK16: database errors are not hidden', async () => {
  const model = { findOneAndUpdate: mock.fn(() => lean(new Error('Database offline'))) };
  await assert.rejects(startWorkItem({ order: order(), execution }, { model }), /offline/);
});

test('BCK16: executions are returned by pizza id, only for the requested pizzas', async () => {
  const other = { ...storedExecution, id: 'exec-2' };
  const model = {
    find: mock.fn(() =>
      lean([
        {
          workItems: [
            { id: 'p1', execution: { ...storedExecution, request: { key: 'k1' } } },
            { id: 'p2', execution: other },
            { id: 'p3' }, // order created before BCK16, or pizza not started
          ],
        },
      ]),
    ),
  };

  const executions = await findExecutionsByWorkItemIds(['p1', 'p3'], { model });

  assert.deepEqual(executions, new Map([['p1', { ...execution }]]));
  assert.deepEqual(model.find.mock.calls[0].arguments, [
    { 'workItems.id': { $in: ['p1', 'p3'] } },
    { 'workItems.id': 1, 'workItems.execution': 1 },
  ]);
});

test('BCK16: without pizza ids the database is not queried', async () => {
  const model = { find: mock.fn() };
  assert.deepEqual(await findExecutionsByWorkItemIds([], { model }), new Map());
  assert.equal(model.find.mock.callCount(), 0);
});

test('BCK17: the open assembly of an employee is a started pizza without its end', async () => {
  const model = { findOne: mock.fn(() => lean({ workItems: [{ id: 'p2' }] })) };
  assert.equal(await findOpenAssemblyId('emp-1', { model }), 'p2');
  assert.deepEqual(model.findOne.mock.calls[0].arguments, [
    {
      workItems: {
        $elemMatch: {
          status: 'IN_PROGRESS',
          'execution.employeeId': 'emp-1',
          'execution.assembly.endedAt': null,
        },
      },
    },
    { 'workItems.$': 1 },
  ]);
  assert.equal(await findOpenAssemblyId('emp-1', { model: { findOne: () => lean(null) } }), null);
});

test('BCK16: a pizza without execution stays without that field in the model', () => {
  const [workItem] = new Order(order()).toObject().workItems;
  assert.equal('execution' in workItem, false);
});

test('BCK16: the Idempotency-Key is stored in the same update', async () => {
  const model = { findOneAndUpdate: mock.fn(() => lean({})) };
  const request = { key: 'k1', requestHash: 'h1' };
  await startWorkItem({ order: order(), execution, request }, { model });
  const [, update] = model.findOneAndUpdate.mock.calls[0].arguments;
  assert.deepEqual(update.$set['workItems.$.execution'], { ...storedExecution, request });
});

test('BCK16: an order is found by the id of one of its pizzas', async () => {
  const stored = order();
  const model = { findOne: mock.fn(() => lean(stored)) };
  assert.equal(await findByWorkItemId('p2', { model }), stored);
  assert.deepEqual(model.findOne.mock.calls[0].arguments, [{ 'workItems.id': 'p2' }]);
});

const differences = {
  startDelaySeconds: 0,
  endDelaySeconds: 5,
  plannedDurationSeconds: 55,
  actualDurationSeconds: 60,
  resources: [],
};
const assemblyRecord = Object.freeze({
  endedAt: new Date('2026-12-26T12:01:00Z'),
  endedBy: 'user-2',
  planVersion: 7,
  differences,
});
const openCooking = Object.freeze({
  ovenId: 'oven-1',
  slot: 2,
  startedAt: new Date('2026-12-26T12:02:00Z'),
  startedBy: 'user-2',
  endedAt: null,
  endedBy: null,
  planVersion: 8,
  differences: { ...differences, endDelaySeconds: null, actualDurationSeconds: null },
});
const endedCooking = Object.freeze({
  ...openCooking,
  endedAt: new Date('2026-12-26T12:04:00Z'),
  endedBy: 'user-3',
  differences,
});
const request = Object.freeze({ key: 'k1', requestHash: 'h1' });

/** Each progress event: its write, its record, the state it needs and what it changes. */
const EVENTS = [
  {
    name: 'assembly end',
    store: storeAssemblyEnd,
    record: assemblyRecord,
    expected: { 'execution.assembly.endedAt': null },
    changes: { 'workItems.$.execution.assembly': assemblyRecord },
    withRequest: { 'workItems.$.execution.assembly': { ...assemblyRecord, endRequest: request } },
  },
  {
    name: 'cooking start',
    store: storeCookingStart,
    record: openCooking,
    expected: { 'execution.assembly.endedAt': { $ne: null }, 'execution.cooking': null },
    changes: { 'workItems.$.execution.cooking': openCooking },
    withRequest: { 'workItems.$.execution.cooking': { ...openCooking, startRequest: request } },
  },
  {
    name: 'cooking end',
    store: storeCookingEnd,
    record: endedCooking,
    expected: {
      'execution.cooking.startedAt': { $ne: null },
      'execution.cooking.endedAt': null,
    },
    changes: {
      'workItems.$.execution.cooking.endedAt': endedCooking.endedAt,
      'workItems.$.execution.cooking.endedBy': 'user-3',
      'workItems.$.execution.cooking.differences': differences,
    },
    withRequest: {
      'workItems.$.execution.cooking.endedAt': endedCooking.endedAt,
      'workItems.$.execution.cooking.endedBy': 'user-3',
      'workItems.$.execution.cooking.differences': differences,
      'workItems.$.execution.cooking.endRequest': request,
    },
  },
];

for (const { name, store, record, expected, changes, withRequest } of EVENTS) {
  const target = { workItemId: 'p1', executionId: 'exec-1', record };

  test(`BCK17: the ${name} is one conditional update that changes only the execution`, async () => {
    const updated = { _id: ORDER_ID };
    const model = { findOneAndUpdate: mock.fn(() => lean(updated)) };

    assert.equal(await store(target, { model }), updated);

    assert.equal(model.findOneAndUpdate.mock.callCount(), 1);
    assert.deepEqual(model.findOneAndUpdate.mock.calls[0].arguments, [
      {
        workItems: {
          $elemMatch: { id: 'p1', status: 'IN_PROGRESS', 'execution.id': 'exec-1', ...expected },
        },
      },
      { $set: changes },
      { returnDocument: 'after' },
    ]);
  });

  test(`BCK17: the ${name} stores its Idempotency-Key in the same update`, async () => {
    const model = { findOneAndUpdate: mock.fn(() => lean({})) };
    await store({ ...target, request }, { model });
    assert.deepEqual(model.findOneAndUpdate.mock.calls[0].arguments[1], { $set: withRequest });
  });

  test(`BCK17: a stale ${name} returns null and database errors are not hidden`, async () => {
    const stale = { findOneAndUpdate: mock.fn(() => lean(null)) };
    assert.equal(await store(target, { model: stale }), null);
    const offline = { findOneAndUpdate: mock.fn(() => lean(new Error('Database offline'))) };
    await assert.rejects(store(target, { model: offline }), /offline/);
  });
}

test('BCK17: executions are read with their progress, without any Idempotency-Key', async () => {
  const stored = {
    ...storedExecution,
    request,
    assembly: { ...assemblyRecord, endRequest: request },
    cooking: { ...endedCooking, startRequest: request, endRequest: request },
  };
  const model = {
    find: mock.fn(() => lean([{ workItems: [{ id: 'p1', execution: stored }] }])),
  };

  const executions = await findExecutionsByWorkItemIds(['p1'], { model });

  assert.deepEqual(executions.get('p1'), {
    ...execution,
    assembly: assemblyRecord,
    cooking: endedCooking,
  });
});

test('BCK17: an execution of BCK16 stays without progress fields in the model', () => {
  const started = order('IN_PREPARATION');
  started.workItems[0] = { id: 'p1', status: 'IN_PROGRESS', execution: storedExecution };
  const [workItem] = new Order(started).toObject().workItems;
  assert.equal('assembly' in workItem.execution, false);
  assert.equal('cooking' in workItem.execution, false);
});

const completionRecord = { completedAt: new Date('2026-12-26T12:05:00Z'), completedBy: 'user-3' };
const unfinished = { $elemMatch: { id: { $ne: 'p1' }, status: { $ne: 'COMPLETED' } } };

test('BCK18: a completion repeats in its filter what the order status was derived from', async () => {
  const marked = { ...order('IN_PREPARATION'), deliveryMarker: { code: 'M07' } };
  for (const [orderStatus, others, released] of [
    ['IN_PREPARATION', unfinished, {}],
    ['READY', { $not: unfinished }, { 'deliveryMarker.releasedAt': completionRecord.completedAt }],
  ]) {
    const model = { findOneAndUpdate: mock.fn(() => lean(null)) };
    const result = await storeCompletion(
      {
        order: marked,
        workItemId: 'p1',
        executionId: 'exec-1',
        orderStatus,
        record: completionRecord,
        request,
      },
      { model },
    );
    assert.equal(result, null);
    const [filter, update, options] = model.findOneAndUpdate.mock.calls[0].arguments;
    assert.deepEqual([filter._id, filter.status], [ORDER_ID, 'IN_PREPARATION']);
    assert.deepEqual(filter.$and, [
      {
        workItems: {
          $elemMatch: {
            id: 'p1',
            status: 'IN_PROGRESS',
            'execution.id': 'exec-1',
            'execution.cooking.endedAt': { $ne: null },
          },
        },
      },
      { workItems: others },
    ]);
    assert.deepEqual(update, {
      $set: {
        status: orderStatus,
        'workItems.$[pizza].status': 'COMPLETED',
        'workItems.$[pizza].execution.completion': { ...completionRecord, request },
        ...released,
      },
    });
    assert.deepEqual(options, { arrayFilters: [{ 'pizza.id': 'p1' }], returnDocument: 'after' });
  }
});

test('BCK18: a correction appends to the history and refuses a revision already used', async () => {
  const model = { findOneAndUpdate: mock.fn(() => lean({})) };
  const correction = { reason: 'Recorded late' };
  await storeCorrection(
    {
      workItemId: 'p1',
      executionId: 'exec-1',
      revision: 2,
      values: { 'cooking.slot': 2 },
      correction,
    },
    { model },
  );
  const [filter, update] = model.findOneAndUpdate.mock.calls[0].arguments;
  assert.deepEqual(filter, {
    workItems: {
      $elemMatch: {
        id: 'p1',
        status: 'COMPLETED',
        'execution.id': 'exec-1',
        'execution.corrections.2': { $exists: false },
      },
    },
  });
  assert.deepEqual(update, {
    $set: { 'workItems.$.execution.cooking.slot': 2 },
    $push: { 'workItems.$.execution.corrections': correction },
  });
});
