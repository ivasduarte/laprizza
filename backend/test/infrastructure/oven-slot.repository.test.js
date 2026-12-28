import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import {
  cancel,
  findHolder,
  release,
  reserve,
  takeOver,
} from '../../src/infrastructure/preparation-execution/oven-slot.repository.js';

const SLOT = { kitchenConfigurationId: 'kitchen-1', ovenId: 'oven-1', slot: 2 };
const KEY = 'kitchen-1:oven-1:2';
const reservation = {
  reservationId: 'r-1',
  executionId: 'exec-1',
  workItemId: 'p1',
  reservedAt: new Date('2026-12-27T12:00:00Z'),
};
const argumentsOf = (fn) => fn.mock.calls[0].arguments;

test('BCK17: a slot is reserved in one update that only matches a free slot', async () => {
  const model = { findOneAndUpdate: mock.fn(async () => ({ _id: KEY })) };
  assert.equal(await reserve(SLOT, reservation, { model }), true);
  assert.equal(model.findOneAndUpdate.mock.callCount(), 1);
  assert.deepEqual(argumentsOf(model.findOneAndUpdate), [
    { _id: KEY, active: null },
    { $set: { active: reservation } },
    { returnDocument: 'after', lean: true, upsert: true },
  ]);
});

test('BCK17: a duplicate key means that the slot is in use; other errors are not hidden', async () => {
  const failing = (error) => ({
    findOneAndUpdate: async () => {
      throw error;
    },
  });
  const duplicate = Object.assign(new Error('E11000'), { code: 11000 });
  assert.equal(await reserve(SLOT, reservation, { model: failing(duplicate) }), false);
  const offline = new Error('Database offline');
  await assert.rejects(reserve(SLOT, reservation, { model: failing(offline) }), /offline/);
});

test('BCK17: the holder of a slot is null when it is free or was never used', async () => {
  const stored = (document) => ({ findById: mock.fn(() => ({ lean: async () => document })) });
  const model = stored({ _id: KEY, active: reservation });
  assert.equal(await findHolder(SLOT, { model }), reservation);
  assert.deepEqual(argumentsOf(model.findById), [KEY]);
  assert.equal(await findHolder(SLOT, { model: stored({ _id: KEY, active: null }) }), null);
  assert.equal(await findHolder(SLOT, { model: stored(null) }), null);
});

test('BCK17: a reservation is only taken over while it is the inspected one', async () => {
  const model = { findOneAndUpdate: mock.fn(async () => ({ _id: KEY })) };
  assert.equal(await takeOver(SLOT, { reservationId: 'old' }, reservation, { model }), true);
  assert.deepEqual(argumentsOf(model.findOneAndUpdate).slice(0, 2), [
    { _id: KEY, 'active.reservationId': 'old' },
    { $set: { active: reservation } },
  ]);
  const changed = { findOneAndUpdate: async () => null };
  assert.equal(
    await takeOver(SLOT, { reservationId: 'old' }, reservation, { model: changed }),
    false,
  );
});

test('BCK17: a slot is only freed by its holder', async () => {
  for (const [operation, id, filter] of [
    [cancel, 'r-1', { 'active.reservationId': 'r-1' }],
    [release, 'exec-1', { 'active.executionId': 'exec-1' }],
  ]) {
    const model = { updateOne: mock.fn(async () => ({ modifiedCount: 1 })) };
    assert.equal(await operation(SLOT, id, { model }), true);
    assert.deepEqual(argumentsOf(model.updateOne), [
      { _id: KEY, ...filter },
      { $set: { active: null } },
    ]);
    const other = { updateOne: async () => ({ modifiedCount: 0 }) };
    assert.equal(await operation(SLOT, id, { model: other }), false);
  }
});
