import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  endNotice,
  startNotice,
} from '../../src/infrastructure/preparation-plan/planning-alert-notice.repository.js';

const AT = new Date('2026-12-14T12:03:00Z');
const fakeModel = (result) => ({
  updateOne: mock.fn(async () => {
    if (result instanceof Error) throw result;
    return result;
  }),
});

test('BCK14: a situation starts only if it is not on, creating its document if needed', async () => {
  const model = fakeModel({ matchedCount: 0, upsertedCount: 1 });

  assert.equal(await startNotice({ reason: 'WAIT_TIME', at: AT }, { model }), true);

  assert.deepEqual(model.updateOne.mock.calls[0].arguments, [
    { _id: 'WAIT_TIME', active: { $ne: true } },
    { $set: { active: true, startedAt: AT, endedAt: null } },
    { upsert: true },
  ]);
  const again = fakeModel({ matchedCount: 1, upsertedCount: 0 });
  assert.equal(await startNotice({ reason: 'WAIT_TIME', at: AT }, { model: again }), true);
});

test('BCK14: a situation that is already on does not start again', async () => {
  const duplicate = Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
  const model = fakeModel(duplicate);
  assert.equal(await startNotice({ reason: 'WAIT_TIME', at: AT }, { model }), false);
});

test('BCK14: other database errors are not hidden', async () => {
  const model = fakeModel(new Error('Database offline'));
  await assert.rejects(startNotice({ reason: 'WAIT_TIME', at: AT }, { model }), /offline/);
  await assert.rejects(endNotice({ reason: 'WAIT_TIME', at: AT }, { model }), /offline/);
});

test('BCK14: only a situation that is on can end', async () => {
  const model = fakeModel({ matchedCount: 1 });

  assert.equal(await endNotice({ reason: 'ORDER_COUNT', at: AT }, { model }), true);
  assert.deepEqual(model.updateOne.mock.calls[0].arguments, [
    { _id: 'ORDER_COUNT', active: true },
    { $set: { active: false, endedAt: AT } },
  ]);
  const off = fakeModel({ matchedCount: 0 });
  assert.equal(await endNotice({ reason: 'ORDER_COUNT', at: AT }, { model: off }), false);
});
