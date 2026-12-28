import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_LISTED_PLANS,
  PLAN_VERSION_COUNTER,
  RequestOperation,
  createPlan,
  findPlanById,
  findPlanByRequest,
  findPlanByVersion,
  isDuplicateRequestKey,
  listPlans,
  markActive,
  markSuperseded,
  savePlan,
} from '../../src/infrastructure/preparation-plan/preparation-plan.repository.js';

const PLAN = '6750a1b2c3d4e5f6a7b8c901';
const NEXT_PLAN = '6750a1b2c3d4e5f6a7b8c902';
const MANAGER = '6750a1b2c3d4e5f6a7b8c9ff';
const AT = new Date('2026-12-06T12:00:30Z');
const ORIGIN = new Date('2026-12-06T12:01:30Z');

const objectId = (value) => ({ toString: () => value });

/** A query that can be chained like Mongoose's and resolves with `value`. */
const query = (value) => {
  const chain = {
    sort: mock.fn(() => chain),
    limit: mock.fn(() => chain),
    lean: mock.fn(async () => (value instanceof Error ? Promise.reject(value) : value)),
  };
  return chain;
};

function fakeModel({ stored = null, listed = [], savable = true, updated = [] } = {}) {
  const results = [...updated];
  return {
    create: mock.fn(async (data) => ({ toObject: () => ({ _id: objectId(PLAN), ...data }) })),
    findById: mock.fn(() => query(stored)),
    find: mock.fn(() => query(listed)),
    exists: mock.fn(async () => (savable ? { _id: objectId(PLAN) } : null)),
    findOne: mock.fn(() => query(stored)),
    findOneAndUpdate: mock.fn(() => query(results.length > 1 ? results.shift() : results[0])),
  };
}

const fakeCounter = (next = 5) => ({ nextBlock: mock.fn(async () => next) });

const generated = () => ({
  generationMode: 'MANUAL',
  simulated: false,
  feasible: true,
  snapshotAt: new Date('2026-12-06T12:00:00Z'),
  planOrigin: ORIGIN,
  computationBudgetSeconds: 30,
  horizonSeconds: 1800,
  algorithm: { name: 'BASELINE', parameters: {} },
  inputVersions: { snapshotId: 's1' },
  input: { pizzas: [] },
  result: { activities: [] },
  correlationId: 'c1',
  generatedBy: MANAGER,
});

test('BCK14: a generated plan is stored as PROPOSED, without lifecycle fields', async () => {
  const model = fakeModel();

  const plan = await createPlan(
    { ...generated(), status: 'ACTIVE', planVersion: 7, savedBy: MANAGER, unknown: 1 },
    { model },
  );

  const [data] = model.create.mock.calls[0].arguments;
  assert.deepEqual(data, { ...generated(), status: 'PROPOSED' });
  assert.equal(plan.id, PLAN);
  assert.equal(plan.status, 'PROPOSED');
  assert.equal(plan.generatedBy, MANAGER);
});

test('BCK14: an automatic plan has no author and leaves out the optional fields', async () => {
  const model = fakeModel();
  const required = generated();
  delete required.correlationId;
  delete required.inputVersions;

  const plan = await createPlan(
    { ...required, generationMode: 'AUTOMATIC', generatedBy: null },
    { model },
  );

  const [data] = model.create.mock.calls[0].arguments;
  assert.equal('correlationId' in data, false);
  assert.equal('inputVersions' in data, false);
  assert.equal(plan.generatedBy, null);
});

test('BCK14: a plan is found by id, with string ids', async () => {
  const model = fakeModel({
    stored: {
      _id: objectId(PLAN),
      status: 'SUPERSEDED',
      generatedBy: null,
      savedBy: objectId(MANAGER),
      activatedBy: objectId(MANAGER),
      supersededBy: null,
      replacedByPlanId: objectId(NEXT_PLAN),
    },
  });

  assert.deepEqual(await findPlanById(PLAN, { model }), {
    id: PLAN,
    status: 'SUPERSEDED',
    generatedBy: null,
    savedBy: MANAGER,
    activatedBy: MANAGER,
    supersededBy: null,
    replacedByPlanId: NEXT_PLAN,
  });
  assert.deepEqual(model.findById.mock.calls[0].arguments, [PLAN]);
});

test('BCK14: an unknown or invalid id finds no plan', async () => {
  const model = fakeModel();

  assert.equal(await findPlanById(PLAN, { model }), null);
  assert.equal(await findPlanById('not-an-id', { model }), null);
  assert.equal(model.findById.mock.callCount(), 1);
});

test('BCK14: the list is most recent first, without input and result', async () => {
  const model = fakeModel({ listed: [{ _id: objectId(PLAN), status: 'PROPOSED' }] });

  assert.deepEqual(await listPlans({}, { model }), [{ id: PLAN, status: 'PROPOSED' }]);

  const [filter, projection] = model.find.mock.calls[0].arguments;
  const chain = model.find.mock.calls[0].result;
  assert.deepEqual(filter, {});
  assert.deepEqual(projection, { input: 0, result: 0 });
  assert.deepEqual(chain.sort.mock.calls[0].arguments, [{ createdAt: -1, _id: -1 }]);
  assert.deepEqual(chain.limit.mock.calls[0].arguments, [MAX_LISTED_PLANS]);
});

test('BCK14: the list filters by status and by validity at the given time', async () => {
  const model = fakeModel();

  await listPlans({ status: 'SAVED', expired: false, now: AT }, { model });
  await listPlans({ expired: true, now: AT, limit: 10 }, { model });
  await listPlans({ limit: 1000 }, { model });
  await listPlans({ limit: 0 }, { model });

  const calls = model.find.mock.calls;
  assert.deepEqual(calls[0].arguments[0], { status: 'SAVED', planOrigin: { $gt: AT } });
  assert.deepEqual(calls[1].arguments[0], { planOrigin: { $lte: AT } });
  assert.deepEqual(
    calls.map((call) => call.result.limit.mock.calls[0].arguments[0]),
    [MAX_LISTED_PLANS, 10, MAX_LISTED_PLANS, 1],
  );
});

const SAVABLE = { _id: PLAN, status: 'PROPOSED', planOrigin: { $gt: AT } };

test('BCK14: saving takes the next version from the counter and is one conditional update', async () => {
  const model = fakeModel({ updated: [{ _id: objectId(PLAN), status: 'SAVED', planVersion: 5 }] });
  const counter = fakeCounter(5);

  const plan = await savePlan({ planId: PLAN, savedBy: MANAGER, at: AT }, { model, counter });

  assert.deepEqual(plan, { id: PLAN, status: 'SAVED', planVersion: 5 });
  assert.deepEqual(model.exists.mock.calls[0].arguments, [SAVABLE]);
  assert.deepEqual(counter.nextBlock.mock.calls[0].arguments, [PLAN_VERSION_COUNTER, 1]);
  assert.deepEqual(model.findOneAndUpdate.mock.calls[0].arguments, [
    SAVABLE,
    { $set: { status: 'SAVED', planVersion: 5, savedAt: AT, savedBy: MANAGER } },
    { returnDocument: 'after' },
  ]);
});

test('BCK14: no version is reserved for a plan that cannot be saved', async () => {
  const model = fakeModel({ savable: false });
  const counter = fakeCounter();

  assert.equal(
    await savePlan({ planId: PLAN, savedBy: MANAGER, at: AT }, { model, counter }),
    null,
  );
  assert.equal(counter.nextBlock.mock.callCount(), 0);
  assert.equal(model.findOneAndUpdate.mock.callCount(), 0);
});

test('BCK14: a plan saved or expired at the same time is not saved', async () => {
  const model = fakeModel({ updated: [null] });

  assert.equal(
    await savePlan({ planId: PLAN, savedBy: MANAGER, at: AT }, { model, counter: fakeCounter() }),
    null,
  );
});

test('BCK14: database errors while saving are not hidden', async () => {
  const offline = fakeModel({ updated: [new Error('Database offline')] });

  await assert.rejects(
    savePlan(
      { planId: PLAN, savedBy: MANAGER, at: AT },
      { model: offline, counter: fakeCounter() },
    ),
    /Database offline/,
  );
});

test('BCK14: activation marks a SAVED plan ACTIVE without checking its validity', async () => {
  const model = fakeModel({ updated: [{ _id: objectId(PLAN), status: 'ACTIVE' }] });

  const plan = await markActive(
    { planId: PLAN, activatedBy: MANAGER, at: AT, reason: 'Lunch rush' },
    { model },
  );

  assert.equal(plan.status, 'ACTIVE');
  assert.deepEqual(model.findOneAndUpdate.mock.calls[0].arguments, [
    { _id: PLAN, status: 'SAVED' },
    {
      $set: {
        status: 'ACTIVE',
        activatedAt: AT,
        activatedBy: MANAGER,
        activationReason: 'Lunch rush',
      },
    },
    { returnDocument: 'after' },
  ]);
});

test('BCK14: a plan that is not SAVED is not marked ACTIVE', async () => {
  const model = fakeModel({ updated: [null] });

  assert.equal(await markActive({ planId: PLAN, activatedBy: null, at: AT }, { model }), null);
  const { $set } = model.findOneAndUpdate.mock.calls[0].arguments[1];
  assert.equal($set.activatedBy, null);
  assert.equal($set.activationReason, null);
});

test('BCK14: a SAVED or ACTIVE plan is superseded only from the expected state', async () => {
  const model = fakeModel({ updated: [{ _id: objectId(PLAN), status: 'SUPERSEDED' }] });

  await markSuperseded(
    { planId: PLAN, from: 'ACTIVE', supersededBy: MANAGER, at: AT, replacedByPlanId: NEXT_PLAN },
    { model },
  );
  await markSuperseded({ planId: PLAN, from: 'SAVED', supersededBy: null, at: AT }, { model });

  assert.deepEqual(model.findOneAndUpdate.mock.calls[0].arguments, [
    { _id: PLAN, status: 'ACTIVE' },
    {
      $set: {
        status: 'SUPERSEDED',
        supersededAt: AT,
        supersededBy: MANAGER,
        replacedByPlanId: NEXT_PLAN,
      },
    },
    { returnDocument: 'after' },
  ]);
  const [filter, update] = model.findOneAndUpdate.mock.calls[1].arguments;
  assert.deepEqual(filter, { _id: PLAN, status: 'SAVED' });
  assert.equal(update.$set.replacedByPlanId, null);
});

test('BCK14: invalid changes are rejected before the database is used', async () => {
  const model = fakeModel();
  const save = (overrides) =>
    savePlan({ planId: PLAN, savedBy: MANAGER, at: AT, ...overrides }, { model });
  const activate = (overrides) =>
    markActive({ planId: PLAN, activatedBy: MANAGER, at: AT, ...overrides }, { model });
  const supersede = (overrides) =>
    markSuperseded(
      { planId: PLAN, from: 'SAVED', supersededBy: MANAGER, at: AT, ...overrides },
      {
        model,
      },
    );

  for (const [promise, message] of [
    [save({ planId: undefined }), /planId is required/],
    [save({ planId: 'x' }), /planId is not a valid id/],
    [save({ savedBy: null }), /savedBy is required/],
    [save({ at: '2026-12-06' }), /at must be a date/],
    [activate({ planId: null }), /planId is required/],
    [activate({ activatedBy: 'x' }), /activatedBy is not a valid id/],
    [activate({ at: new Date('invalid') }), /at must be a date/],
    [supersede({ from: 'PROPOSED' }), /Only a SAVED or ACTIVE plan/],
    [supersede({ supersededBy: 'x' }), /supersededBy is not a valid id/],
    [supersede({ replacedByPlanId: 'x' }), /replacedByPlanId is not a valid id/],
    [supersede({ at: undefined }), /at must be a date/],
  ]) {
    await assert.rejects(promise, message);
  }
  assert.equal(model.exists.mock.callCount(), 0);
  assert.equal(model.findOneAndUpdate.mock.callCount(), 0);
});

const KEY = '0b7a5f3e-2c1d-4e8f-9a6b-123456789abc';
const REQUEST = { key: KEY, requestHash: 'hash-1' };

test('BCK14: the Idempotency-Key of a save is stored in the same update, with its author', async () => {
  const model = fakeModel({ updated: [{ _id: objectId(PLAN), status: 'SAVED' }] });

  await savePlan(
    { planId: PLAN, savedBy: MANAGER, at: AT, request: REQUEST },
    { model, counter: fakeCounter(5) },
  );

  assert.deepEqual(model.findOneAndUpdate.mock.calls[0].arguments[1].$set.saveRequest, {
    key: KEY,
    userId: MANAGER,
    requestHash: 'hash-1',
  });
});

test('BCK14: the Idempotency-Key of an activation is stored in the same update', async () => {
  const model = fakeModel({ updated: [{ _id: objectId(PLAN), status: 'ACTIVE' }] });

  await markActive({ planId: PLAN, activatedBy: MANAGER, at: AT, request: REQUEST }, { model });
  await markActive({ planId: PLAN, activatedBy: MANAGER, at: AT }, { model });

  const [first, second] = model.findOneAndUpdate.mock.calls.map((call) => call.arguments[1].$set);
  assert.deepEqual(first.activationRequest, { key: KEY, userId: MANAGER, requestHash: 'hash-1' });
  assert.equal('activationRequest' in second, false);
});

test('BCK14: a plan is found by the Idempotency-Key of its save or activation', async () => {
  const model = fakeModel({
    stored: {
      _id: objectId(PLAN),
      status: 'ACTIVE',
      saveRequest: { key: 'other', userId: objectId(MANAGER), requestHash: 'h' },
      activationRequest: { key: KEY, userId: objectId(MANAGER), requestHash: 'hash-1' },
    },
  });

  const plan = await findPlanByRequest(RequestOperation.ACTIVATE, KEY, { model });

  assert.deepEqual(model.findOne.mock.calls[0].arguments, [{ 'activationRequest.key': KEY }]);
  assert.deepEqual(plan.activationRequest, { key: KEY, userId: MANAGER, requestHash: 'hash-1' });
  assert.equal(plan.saveRequest.userId, MANAGER);

  await findPlanByRequest(RequestOperation.SAVE, KEY, { model });
  assert.deepEqual(model.findOne.mock.calls[1].arguments, [{ 'saveRequest.key': KEY }]);
});

test('BCK14: an empty key finds nothing and an unknown operation is refused', async () => {
  const model = fakeModel();

  assert.equal(await findPlanByRequest(RequestOperation.SAVE, '', { model }), null);
  assert.equal(await findPlanByRequest(RequestOperation.SAVE, undefined, { model }), null);
  await assert.rejects(findPlanByRequest('delete', KEY, { model }), /Unknown request operation/);
  assert.equal(model.findOne.mock.callCount(), 0);
});

test('BCK14: only a duplicate save key is recognised as a reused Idempotency-Key', () => {
  const duplicate = (keyPattern) =>
    Object.assign(new Error('E11000 duplicate key'), { code: 11000, keyPattern });

  assert.equal(isDuplicateRequestKey(duplicate({ 'saveRequest.key': 1 })), true);
  assert.equal(
    isDuplicateRequestKey(
      Object.assign(new Error('E11000'), { code: 11000, keyValue: { 'saveRequest.key': KEY } }),
    ),
    true,
  );
  assert.equal(isDuplicateRequestKey(duplicate({ planVersion: 1 })), false);
  assert.equal(isDuplicateRequestKey(new Error('Database offline')), false);
  assert.equal(isDuplicateRequestKey(undefined), false);
});

test('BCK14: a duplicate key counts only for its own operation', () => {
  const duplicate = (field) =>
    Object.assign(new Error('E11000'), { code: 11000, keyPattern: { [field]: 1 } });
  const { GENERATE } = RequestOperation;

  assert.equal(isDuplicateRequestKey(duplicate('generationRequest.key'), GENERATE), true);
  assert.equal(isDuplicateRequestKey(duplicate('generationRequest.key')), false);
  assert.equal(isDuplicateRequestKey(duplicate('saveRequest.key'), GENERATE), false);
});

test('BCK14: a manual plan is stored with its Idempotency-Key and author', async () => {
  const model = fakeModel();

  const plan = await createPlan(
    { ...generated(), request: { key: KEY, requestHash: 'hash-1', extra: 1 } },
    { model },
  );

  const [data] = model.create.mock.calls[0].arguments;
  const generationRequest = { key: KEY, userId: MANAGER, requestHash: 'hash-1' };
  assert.deepEqual(data, { ...generated(), generationRequest, status: 'PROPOSED' });
  assert.deepEqual(plan.generationRequest, generationRequest);

  await createPlan({ ...generated(), request: null }, { model });
  assert.equal('generationRequest' in model.create.mock.calls[1].arguments[0], false);
});

test('BCK14: a manual plan needs a complete request and its author', async () => {
  const model = fakeModel();
  const request = { key: KEY, requestHash: 'h' };

  await assert.rejects(createPlan({ ...generated(), request: { key: KEY } }, { model }), /request/);
  await assert.rejects(
    createPlan({ ...generated(), generatedBy: null, request }, { model }),
    /userId is required/,
  );
  assert.equal(model.create.mock.callCount(), 0);
});

test('BCK14: an incomplete request is rejected before the database is used', async () => {
  const model = fakeModel();

  for (const request of [{ key: KEY }, { requestHash: 'h' }, { key: '', requestHash: 'h' }]) {
    await assert.rejects(
      savePlan({ planId: PLAN, savedBy: MANAGER, at: AT, request }, { model }),
      /request needs a key and a requestHash/,
    );
  }
  await assert.rejects(
    markActive({ planId: PLAN, activatedBy: null, at: AT, request: REQUEST }, { model }),
    /userId is required/,
  );
  assert.equal(model.exists.mock.callCount(), 0);
  assert.equal(model.findOneAndUpdate.mock.callCount(), 0);
});

test('BCK17: a plan is found by its version, also after it was superseded', async () => {
  const model = {
    findOne: mock.fn(() => ({
      lean: async () => ({ _id: PLAN, status: 'SUPERSEDED', planVersion: 7 }),
    })),
  };
  const plan = await findPlanByVersion(7, { model });
  assert.deepEqual([plan.id, plan.status, plan.planVersion], [PLAN, 'SUPERSEDED', 7]);
  assert.deepEqual(model.findOne.mock.calls[0].arguments, [{ planVersion: 7 }]);

  // A plan that was never saved has a null version: it must not be found by it.
  for (const version of [null, undefined, '7']) {
    assert.equal(await findPlanByVersion(version, { model }), null);
  }
  assert.equal(model.findOne.mock.callCount(), 1);
});
