import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { KITCHEN_CONTROL_ID } from '../../src/infrastructure/preparation-plan/active-plan-control.model.js';
import {
  findControl,
  replaceActivePlan,
} from '../../src/infrastructure/preparation-plan/active-plan-control.repository.js';

const PLAN_A = '6750a1b2c3d4e5f6a7b8c901';
const PLAN_B = '6750a1b2c3d4e5f6a7b8c902';
const MANAGER = '6750a1b2c3d4e5f6a7b8c9ff';
const AT = new Date('2026-12-04T12:01:00Z');
const KEY = '0b7a5f3e-2c1d-4e8f-9a6b-123456789abc';

function fakeModel({ updateResult = { matchedCount: 1, upsertedCount: 0 }, stored = null } = {}) {
  return {
    findById: mock.fn(() => ({ lean: async () => stored })),
    updateOne: mock.fn(async () => updateResult),
  };
}

const change = (overrides = {}) => ({
  expectedActivePlanId: PLAN_A,
  planId: PLAN_B,
  activatedBy: MANAGER,
  at: AT,
  ...overrides,
});

test('BCK14: the kitchen has no Active plan before the first activation', async () => {
  const model = fakeModel();

  assert.deepEqual(await findControl({ model }), {
    activePlanId: null,
    previousPlanId: null,
    activatedAt: null,
    activatedBy: null,
    activationRequest: null,
  });
  assert.deepEqual(model.findById.mock.calls[0].arguments, [KITCHEN_CONTROL_ID]);
});

test('BCK14: the control document is returned with string ids', async () => {
  const model = fakeModel({
    stored: {
      _id: KITCHEN_CONTROL_ID,
      activePlanId: { toString: () => PLAN_B },
      previousPlanId: null,
      activatedAt: AT,
      activatedBy: { toString: () => MANAGER },
      activationRequest: { key: KEY, userId: { toString: () => MANAGER }, requestHash: 'h' },
    },
  });

  assert.deepEqual(await findControl({ model }), {
    activePlanId: PLAN_B,
    previousPlanId: null,
    activatedAt: AT,
    activatedBy: MANAGER,
    activationRequest: { key: KEY, userId: MANAGER, requestHash: 'h' },
  });
});

test('BCK14: a replacement is one conditional update on the expected Active plan', async () => {
  const model = fakeModel();

  assert.equal(await replaceActivePlan(change(), { model }), true);
  assert.deepEqual(model.updateOne.mock.calls[0].arguments, [
    { _id: KITCHEN_CONTROL_ID, activePlanId: PLAN_A },
    {
      $set: {
        activePlanId: PLAN_B,
        previousPlanId: PLAN_A,
        activatedAt: AT,
        activatedBy: MANAGER,
        // Without a key, the key of the previous activation is cleared.
        activationRequest: null,
      },
    },
    { upsert: false },
  ]);
});

test('BCK14: the Idempotency-Key of the activation is stored in the same update', async () => {
  const model = fakeModel();

  await replaceActivePlan(change({ request: { key: KEY, requestHash: 'h' } }), { model });

  assert.deepEqual(model.updateOne.mock.calls[0].arguments[1].$set.activationRequest, {
    key: KEY,
    userId: MANAGER,
    requestHash: 'h',
  });
});

test('BCK14: an incomplete request, or one without its author, is rejected', async () => {
  const model = fakeModel();

  for (const [overrides, message] of [
    [{ request: { key: KEY } }, /request needs a key and a requestHash/],
    [{ request: { key: '', requestHash: 'h' } }, /request needs a key and a requestHash/],
    [{ request: { key: KEY, requestHash: 'h' }, activatedBy: null }, /activatedBy is required/],
  ]) {
    await assert.rejects(replaceActivePlan(change(overrides), { model }), message);
  }
  assert.equal(model.updateOne.mock.callCount(), 0);
});

test('BCK14: only the first activation may create the control document', async () => {
  const model = fakeModel({ updateResult: { matchedCount: 0, upsertedCount: 1 } });

  assert.equal(await replaceActivePlan(change({ expectedActivePlanId: null }), { model }), true);
  const [filter, update, options] = model.updateOne.mock.calls[0].arguments;
  assert.deepEqual(filter, { _id: KITCHEN_CONTROL_ID, activePlanId: null });
  assert.equal(update.$set.previousPlanId, null);
  assert.deepEqual(options, { upsert: true });

  // undefined means "no Active plan" too
  await replaceActivePlan(change({ expectedActivePlanId: undefined }), { model });
  assert.deepEqual(model.updateOne.mock.calls[1].arguments[2], { upsert: true });
});

test('BCK14: a stale expectation changes nothing and returns false', async () => {
  const model = fakeModel({ updateResult: { matchedCount: 0, upsertedCount: 0 } });

  assert.equal(await replaceActivePlan(change(), { model }), false);
});

test('BCK14: a concurrent first activation (duplicate key) returns false', async () => {
  const model = fakeModel();
  model.updateOne.mock.mockImplementation(async () => {
    throw Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
  });

  assert.equal(await replaceActivePlan(change({ expectedActivePlanId: null }), { model }), false);
});

test('BCK14: other database errors are not hidden', async () => {
  const model = fakeModel();
  model.updateOne.mock.mockImplementation(async () => {
    throw new Error('Database offline');
  });

  await assert.rejects(replaceActivePlan(change(), { model }), /Database offline/);
});

test('BCK14: invalid input is rejected before the database is used', async () => {
  const model = fakeModel();

  for (const [overrides, message] of [
    [{ planId: null }, /planId is required/],
    [{ planId: 'not-an-id' }, /planId is not a valid id/],
    [{ expectedActivePlanId: 'not-an-id' }, /expectedActivePlanId is not a valid id/],
    [{ activatedBy: 'not-an-id' }, /activatedBy is not a valid id/],
    [{ at: undefined }, /at must be a date/],
    [{ at: new Date('invalid') }, /at must be a date/],
  ]) {
    await assert.rejects(replaceActivePlan(change(overrides), { model }), message);
  }
  assert.equal(model.updateOne.mock.callCount(), 0);
});
