import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import Order from '../../src/infrastructure/orders/order.model.js';
import {
  findByWorkItemId,
  findExecutionsByWorkItemIds,
  startWorkItem,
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
