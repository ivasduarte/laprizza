import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  AmendmentRequest,
  MAX_LISTED_AMENDMENTS,
  createAmendment,
  findAmendmentById,
  findAmendmentByRequest,
  isDuplicateAmendmentKey,
  listAmendments,
  markChangesRecorded,
  markConfirmed,
} from '../../src/infrastructure/plan-amendment/plan-amendment.repository.js';
import { appendAvailabilityOverrides } from '../../src/infrastructure/kitchen-configuration/kitchen-configuration.repository.js';

const AMENDMENT = '6750a1b2c3d4e5f6a7b8c950';
const MANAGER = '6750a1b2c3d4e5f6a7b8c9ff';
const PLAN = '6750a1b2c3d4e5f6a7b8c901';
const REVISION = '6750a1b2c3d4e5f6a7b8c910';
const KITCHEN = '6750a1b2c3d4e5f6a7b8c800';
const AT = new Date('2026-12-16T12:00:00Z');

const objectId = (value) => ({ toString: () => value });

/** A query that can be chained like Mongoose's and resolves with `value`. */
const query = (value) => {
  const chain = {
    sort: mock.fn(() => chain),
    limit: mock.fn(() => chain),
    lean: mock.fn(async () => value),
  };
  return chain;
};

function fakeModel({ stored = null, listed = [], updated = null } = {}) {
  return {
    create: mock.fn(async (data) => ({
      toObject: () => ({ _id: objectId(AMENDMENT), ...data }),
    })),
    findById: mock.fn(() => query(stored)),
    findOne: mock.fn(() => query(stored)),
    find: mock.fn(() => query(listed)),
    findOneAndUpdate: mock.fn(() => query(updated)),
  };
}

const previewed = () => ({
  reason: 'Oven 2 broke down',
  requestedBy: MANAGER,
  correlationId: 'corr-1',
  baseActivePlanId: PLAN,
  kitchenConfigurationId: KITCHEN,
  kitchenVersion: 7,
  horizonSeconds: 1800,
  algorithm: { name: 'baseline', parameters: {} },
  availabilityChanges: [{ id: 'avail-1' }],
  revisionPlanId: REVISION,
  comparison: { pizzas: [] },
  supersedesAtPreview: [],
  warnings: [],
});

test('BCK15 repository: a previewed amendment is stored as PENDING, without confirmation fields', async () => {
  const model = fakeModel();

  const amendment = await createAmendment(
    {
      ...previewed(),
      status: 'CONFIRMED',
      confirmedBy: MANAGER,
      request: { key: 'k1', requestHash: 'h1' },
      unknown: 1,
    },
    { model },
  );

  const data = model.create.mock.calls[0].arguments[0];
  assert.equal(data.status, 'PENDING');
  assert.equal('confirmedBy' in data, false);
  assert.equal('unknown' in data, false);
  assert.deepEqual(data.creationRequest, { key: 'k1', userId: MANAGER, requestHash: 'h1' });
  assert.equal(amendment.id, AMENDMENT);
  assert.equal(amendment.revisionPlanId, REVISION);
});

test('BCK15 repository: a request without key or hash is a programming error', async () => {
  await assert.rejects(
    createAmendment({ ...previewed(), request: { key: 'k1' } }, { model: fakeModel() }),
    /request needs a key and a requestHash/,
  );
});

test('BCK15 repository: stored ids are returned as strings', async () => {
  const model = fakeModel({
    stored: {
      _id: objectId(AMENDMENT),
      requestedBy: objectId(MANAGER),
      baseActivePlanId: null,
      kitchenConfigurationId: objectId(KITCHEN),
      revisionPlanId: objectId(REVISION),
      confirmedBy: null,
      supersededPlanIds: [objectId(PLAN)],
      creationRequest: { key: 'k1', userId: objectId(MANAGER), requestHash: 'h1' },
    },
  });

  const amendment = await findAmendmentById(AMENDMENT, { model });

  assert.deepEqual(amendment, {
    id: AMENDMENT,
    requestedBy: MANAGER,
    baseActivePlanId: null,
    kitchenConfigurationId: KITCHEN,
    revisionPlanId: REVISION,
    confirmedBy: null,
    supersededPlanIds: [PLAN],
    creationRequest: { key: 'k1', userId: MANAGER, requestHash: 'h1' },
  });
  assert.equal(await findAmendmentById('not-an-id', { model }), null);
});

test('BCK15 repository: amendments are found by the key of their request', async () => {
  const model = fakeModel({ stored: { _id: objectId(AMENDMENT) } });

  await findAmendmentByRequest(AmendmentRequest.CONFIRM, 'k2', { model });

  assert.deepEqual(model.findOne.mock.calls[0].arguments[0], { 'confirmationRequest.key': 'k2' });
  assert.equal(await findAmendmentByRequest(AmendmentRequest.CREATE, '', { model }), null);
  await assert.rejects(findAmendmentByRequest('other', 'k', { model }), /Unknown request/);
});

test('BCK15 repository: the list is most recent first, bounded, without the comparison', async () => {
  const chain = query([{ _id: objectId(AMENDMENT) }]);
  const model = { ...fakeModel(), find: mock.fn(() => chain) };

  const amendments = await listAmendments({ status: 'PENDING', limit: 1000 }, { model });

  assert.deepEqual(model.find.mock.calls[0].arguments, [{ status: 'PENDING' }, { comparison: 0 }]);
  assert.deepEqual(chain.sort.mock.calls[0].arguments[0], { createdAt: -1, _id: -1 });
  assert.equal(chain.limit.mock.calls[0].arguments[0], MAX_LISTED_AMENDMENTS);
  assert.equal(amendments[0].id, AMENDMENT);
});

test('BCK15 repository: the recorded changes are noted only once', async () => {
  const model = fakeModel({ updated: { _id: objectId(AMENDMENT), changesRecordedAt: AT } });

  await markChangesRecorded({ amendmentId: AMENDMENT, at: AT }, { model });

  assert.deepEqual(model.findOneAndUpdate.mock.calls[0].arguments.slice(0, 2), [
    { _id: AMENDMENT, changesRecordedAt: null },
    { $set: { changesRecordedAt: AT } },
  ]);
});

test('BCK15 repository: confirming is conditional on PENDING and stores who and what', async () => {
  const model = fakeModel({ updated: { _id: objectId(AMENDMENT), status: 'CONFIRMED' } });

  const confirmed = await markConfirmed(
    {
      amendmentId: AMENDMENT,
      confirmedBy: MANAGER,
      at: AT,
      supersededPlanIds: [PLAN],
      request: { key: 'k2', requestHash: 'h2' },
    },
    { model },
  );

  assert.deepEqual(model.findOneAndUpdate.mock.calls[0].arguments.slice(0, 2), [
    { _id: AMENDMENT, status: 'PENDING' },
    {
      $set: {
        status: 'CONFIRMED',
        confirmedAt: AT,
        confirmedBy: MANAGER,
        supersededPlanIds: [PLAN],
        confirmationRequest: { key: 'k2', userId: MANAGER, requestHash: 'h2' },
      },
    },
  ]);
  assert.equal(confirmed.status, 'CONFIRMED');
  await assert.rejects(
    markConfirmed({ amendmentId: AMENDMENT, confirmedBy: 'x', at: AT }, { model }),
    /confirmedBy must be a valid id/,
  );
  await assert.rejects(
    markConfirmed({ amendmentId: AMENDMENT, confirmedBy: MANAGER, at: 'now' }, { model }),
    /at must be a date/,
  );
});

test('BCK15 repository: duplicate Idempotency-Keys are recognised by operation', () => {
  const err = { code: 11000, keyPattern: { 'creationRequest.key': 1 } };

  assert.equal(isDuplicateAmendmentKey(err, AmendmentRequest.CREATE), true);
  assert.equal(isDuplicateAmendmentKey(err, AmendmentRequest.CONFIRM), false);
  assert.equal(isDuplicateAmendmentKey(new Error('x'), AmendmentRequest.CREATE), false);
});

test('BCK15 kitchen repository: the changes are appended all at once, only on the previewed version', async () => {
  const model = fakeModel({ updated: { _id: KITCHEN, __v: 8 } });
  const entries = [{ id: 'avail-1' }, { id: 'avail-2' }];

  const updated = await appendAvailabilityOverrides(KITCHEN, 7, entries, { model });

  assert.deepEqual(model.findOneAndUpdate.mock.calls[0].arguments, [
    { _id: KITCHEN, __v: 7 },
    {
      $push: { 'content.resourceAvailabilityOverrides': { $each: entries } },
      $inc: { __v: 1 },
    },
    { returnDocument: 'after', runValidators: true },
  ]);
  assert.deepEqual(updated, { _id: KITCHEN, __v: 8 });
  assert.equal(await appendAvailabilityOverrides('bad', 7, entries, { model }), null);
  await appendAvailabilityOverrides(KITCHEN, null, entries, { model });
  assert.deepEqual(model.findOneAndUpdate.mock.calls[1].arguments[0], {
    _id: KITCHEN,
    __v: { $exists: false },
  });
  await assert.rejects(appendAvailabilityOverrides(KITCHEN, '7', entries, { model }), /integer/);
  await assert.rejects(appendAvailabilityOverrides(KITCHEN, 7, [], { model }), /entries/);
});
