import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import PlanningAlertNotice from '../../src/infrastructure/preparation-plan/planning-alert-notice.model.js';
import {
  endNotice,
  startNotice,
} from '../../src/infrastructure/preparation-plan/planning-alert-notice.repository.js';
import Users from '../../src/infrastructure/users/users.model.js';
import { listActiveManagerEmails } from '../../src/infrastructure/users/users.repository.js';
import { startMongo, STARTUP_TIMEOUT_MS } from '../support/mongo-container.js';

/** BCK14: who is told about the plan confirmation alert, and only once, on a real MongoDB. */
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
  await PlanningAlertNotice.deleteMany({});
});

const AT = new Date('2026-12-14T12:03:00Z');
const LATER = new Date('2026-12-14T12:08:00Z');
const startMany = (reason, at = AT) =>
  Promise.all(Array.from({ length: 10 }, () => startNotice({ reason, at })));
const started = (results) => results.filter(Boolean).length;

test('simultaneous checks start a situation only once, until it ends', async () => {
  assert.equal(started(await startMany('WAIT_TIME')), 1);
  assert.equal(started(await startMany('WAIT_TIME')), 0);

  assert.equal(await endNotice({ reason: 'WAIT_TIME', at: LATER }), true);
  assert.equal(await endNotice({ reason: 'WAIT_TIME', at: LATER }), false);
  const ended = await PlanningAlertNotice.findById('WAIT_TIME').lean();
  assert.deepEqual(ended, { _id: 'WAIT_TIME', active: false, startedAt: AT, endedAt: LATER });

  assert.equal(started(await startMany('WAIT_TIME', LATER)), 1);
  const again = await PlanningAlertNotice.findById('WAIT_TIME').lean();
  assert.deepEqual(again, { _id: 'WAIT_TIME', active: true, startedAt: LATER, endedAt: null });
});

test('each reason is followed on its own', async () => {
  assert.equal(await startNotice({ reason: 'WAIT_TIME', at: AT }), true);
  assert.equal(await startNotice({ reason: 'ORDER_COUNT', at: AT }), true);
  assert.equal(await endNotice({ reason: 'WAIT_TIME', at: LATER }), true);
  assert.equal(await startNotice({ reason: 'ORDER_COUNT', at: LATER }), false);
});

test('only active Managers are told about the alert', async () => {
  await Users.deleteMany({});
  const account = (email, roles, status) => ({ email, roles, status });
  await Users.collection.insertMany([
    account('manager@test.pt', ['MANAGER'], 'active'),
    account('both@test.pt', ['EMPLOYEE', 'MANAGER'], 'active'),
    account('disabled@test.pt', ['MANAGER'], 'disabled'),
    account('pending@test.pt', ['MANAGER'], 'inactive'),
    account('employee@test.pt', ['EMPLOYEE'], 'active'),
  ]);

  assert.deepEqual((await listActiveManagerEmails()).sort(), ['both@test.pt', 'manager@test.pt']);
});
