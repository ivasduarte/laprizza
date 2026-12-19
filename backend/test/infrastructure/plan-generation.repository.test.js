import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  GENERATION_INTERRUPTED,
  failInterruptedGenerations,
  findLastGeneration,
  finishGeneration,
  reserveSlot,
} from '../../src/infrastructure/preparation-plan/plan-generation.repository.js';

const SLOT = new Date('2026-12-09T12:01:00Z');
const AT = new Date('2026-12-09T12:01:00.120Z');
const PLAN = '6750a1b2c3d4e5f6a7b8c901';
const objectId = (value) => ({ toString: () => value });

const query = (value) => {
  const chain = {
    sort: mock.fn(() => chain),
    lean: mock.fn(async () => value),
  };
  return chain;
};

function fakeModel({ updated = null, last = null, modifiedCount = 0 } = {}) {
  return {
    create: mock.fn(async (data) => ({ toObject: () => ({ _id: objectId('g1'), ...data }) })),
    findOneAndUpdate: mock.fn(() => query(updated)),
    findOne: mock.fn(() => query(last)),
    updateMany: mock.fn(async () => ({ modifiedCount })),
  };
}

test('BCK14 (D10): reserving a slot inserts a RUNNING record that expires 24 h after the slot', async () => {
  const model = fakeModel();

  const record = await reserveSlot(
    { generationSlot: SLOT, intervalSeconds: 60, at: AT, correlationId: 'c1' },
    { model },
  );

  assert.deepEqual(model.create.mock.calls[0].arguments[0], {
    generationSlot: SLOT,
    intervalSeconds: 60,
    status: 'RUNNING',
    startedAt: AT,
    correlationId: 'c1',
    expiresAt: new Date('2026-12-10T12:02:00Z'),
  });
  assert.equal(record.id, 'g1');
  assert.equal(record.planId, null);
});

test('BCK14 (D10): a slot already reserved returns null; other errors are not hidden', async () => {
  const reserved = fakeModel();
  reserved.create.mock.mockImplementation(async () => {
    throw Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
  });
  assert.equal(
    await reserveSlot({ generationSlot: SLOT, intervalSeconds: 60, at: AT }, { model: reserved }),
    null,
  );

  const offline = fakeModel();
  offline.create.mock.mockImplementation(async () => {
    throw new Error('Database offline');
  });
  await assert.rejects(
    reserveSlot({ generationSlot: SLOT, intervalSeconds: 60, at: AT }, { model: offline }),
    /Database offline/,
  );
});

test('BCK14 (D10): a generation ends with one conditional update on its RUNNING record', async () => {
  const model = fakeModel({
    updated: { _id: objectId('g1'), status: 'CREATED', planId: objectId(PLAN) },
  });

  const record = await finishGeneration(
    { generationSlot: SLOT, status: 'CREATED', at: AT, planId: PLAN },
    { model },
  );

  assert.deepEqual(model.findOneAndUpdate.mock.calls[0].arguments, [
    { generationSlot: SLOT, status: 'RUNNING' },
    { $set: { status: 'CREATED', finishedAt: AT, planId: PLAN, errorCode: null } },
    { returnDocument: 'after' },
  ]);
  assert.deepEqual(record, { id: 'g1', status: 'CREATED', planId: PLAN });
});

test('BCK14 (D10): a failure keeps its code and a discarded result keeps nothing', async () => {
  const model = fakeModel();

  await finishGeneration(
    { generationSlot: SLOT, status: 'FAILED', at: AT, errorCode: 'SERVICE_UNAVAILABLE' },
    { model },
  );
  await finishGeneration(
    { generationSlot: SLOT, status: 'DISCARDED', at: AT, planId: PLAN, errorCode: 'X' },
    { model },
  );

  const [failed, discarded] = model.findOneAndUpdate.mock.calls.map((c) => c.arguments[1].$set);
  assert.deepEqual(failed, {
    status: 'FAILED',
    finishedAt: AT,
    planId: null,
    errorCode: 'SERVICE_UNAVAILABLE',
  });
  assert.deepEqual(discarded, {
    status: 'DISCARDED',
    finishedAt: AT,
    planId: null,
    errorCode: null,
  });
});

test('BCK14 (D10): a generation that is no longer RUNNING is not changed', async () => {
  const model = fakeModel({ updated: null });

  assert.equal(
    await finishGeneration({ generationSlot: SLOT, status: 'DISCARDED', at: AT }, { model }),
    null,
  );
});

test('BCK14 (D10): invalid ends are rejected before the database is used', async () => {
  const model = fakeModel();
  const end = (overrides) =>
    finishGeneration(
      { generationSlot: SLOT, status: 'DISCARDED', at: AT, ...overrides },
      { model },
    );

  for (const [overrides, message] of [
    [{ status: 'RUNNING' }, /cannot end as RUNNING/],
    [{ status: 'UNKNOWN' }, /cannot end as UNKNOWN/],
    [{ status: 'CREATED' }, /needs its planId/],
    [{ status: 'CREATED', planId: 'x' }, /needs its planId/],
    [{ status: 'FAILED' }, /needs its errorCode/],
    [{ generationSlot: '2026-12-09' }, /generationSlot must be a date/],
    [{ at: new Date('invalid') }, /at must be a date/],
  ]) {
    await assert.rejects(end(overrides), message);
  }
  await assert.rejects(
    reserveSlot({ generationSlot: SLOT, intervalSeconds: 60, at: null }, { model }),
    /at must be a date/,
  );
  await assert.rejects(failInterruptedGenerations({ at: undefined }, { model }), /at must be/);
  assert.equal(model.findOneAndUpdate.mock.callCount(), 0);
  assert.equal(model.create.mock.callCount(), 0);
  assert.equal(model.updateMany.mock.callCount(), 0);
});

test('BCK14 (D10): the last generation is the most recent slot', async () => {
  const model = fakeModel({ last: { _id: objectId('g9'), status: 'FAILED', planId: null } });

  assert.deepEqual(await findLastGeneration({ model }), {
    id: 'g9',
    status: 'FAILED',
    planId: null,
  });
  assert.deepEqual(model.findOne.mock.calls[0].result.sort.mock.calls[0].arguments, [
    { generationSlot: -1 },
  ]);
  assert.equal(await findLastGeneration({ model: fakeModel() }), null);
});

test('BCK14 (D10): at start-up the generations left RUNNING become FAILED', async () => {
  const model = fakeModel({ modifiedCount: 2 });

  assert.equal(await failInterruptedGenerations({ at: AT }, { model }), 2);
  assert.deepEqual(model.updateMany.mock.calls[0].arguments, [
    { status: 'RUNNING' },
    { $set: { status: 'FAILED', finishedAt: AT, errorCode: GENERATION_INTERRUPTED } },
  ]);
});
