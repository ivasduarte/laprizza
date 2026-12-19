import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import mongoose from 'mongoose';
import ActivePlanControl from '../../src/infrastructure/preparation-plan/active-plan-control.model.js';
import {
  findControl,
  replaceActivePlan,
} from '../../src/infrastructure/preparation-plan/active-plan-control.repository.js';
import { startMongo, STARTUP_TIMEOUT_MS } from '../support/mongo-container.js';

/**
 * BCK14 (D1): the Active plan is replaced atomically on a real MongoDB without a replica set,
 * like the server of the DEI VMs, so without transactions.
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
  await ActivePlanControl.deleteMany({});
});

const MANAGER = new mongoose.Types.ObjectId().toString();
const AT = new Date('2026-12-04T12:01:00Z');
const newId = () => new mongoose.Types.ObjectId().toString();
const activate = (expectedActivePlanId, planId) =>
  replaceActivePlan({ expectedActivePlanId, planId, activatedBy: MANAGER, at: AT });

test('the first activation creates the control document', async () => {
  const planA = newId();

  assert.equal((await findControl()).activePlanId, null);
  assert.equal(await activate(null, planA), true);

  const control = await findControl();
  assert.equal(control.activePlanId, planA);
  assert.equal(control.previousPlanId, null);
  assert.equal(control.activatedBy, MANAGER);
  assert.deepEqual(control.activatedAt, AT);
  assert.equal(await ActivePlanControl.countDocuments(), 1);
});

test('a replacement keeps the previous plan and refuses a stale expectation', async () => {
  const [planA, planB, planC] = [newId(), newId(), newId()];
  await activate(null, planA);

  assert.equal(await activate(planA, planB), true);
  // A second Manager still expected plan A: plan B, which they never reviewed, stays Active.
  assert.equal(await activate(planA, planC), false);
  // A Manager who expected no Active plan is refused too.
  assert.equal(await activate(null, planC), false);

  const control = await findControl();
  assert.equal(control.activePlanId, planB);
  assert.equal(control.previousPlanId, planA);
  assert.equal(await ActivePlanControl.countDocuments(), 1);
});

test('expecting a plan when the kitchen has none changes nothing', async () => {
  assert.equal(await activate(newId(), newId()), false);
  assert.equal(await ActivePlanControl.countDocuments(), 0);
});

test('only one of many simultaneous first activations wins', async () => {
  const plans = Array.from({ length: 30 }, newId);

  const results = await Promise.all(plans.map((plan) => activate(null, plan)));

  assert.equal(results.filter(Boolean).length, 1);
  const winner = plans[results.indexOf(true)];
  assert.equal((await findControl()).activePlanId, winner);
  assert.equal(await ActivePlanControl.countDocuments(), 1);
});

test('only one of many simultaneous replacements wins, and the kitchen always has an Active plan', async () => {
  const planA = newId();
  await activate(null, planA);
  const plans = Array.from({ length: 50 }, newId);

  let reading = true;
  const seen = new Set();
  const reader = (async () => {
    while (reading) seen.add((await findControl()).activePlanId);
  })();
  const results = await Promise.all(plans.map((plan) => activate(planA, plan)));
  reading = false;
  await reader;

  assert.equal(results.filter(Boolean).length, 1);
  assert.equal((await findControl()).activePlanId, plans[results.indexOf(true)]);
  assert.equal(seen.has(null), false, 'a reader found no Active plan');
});
