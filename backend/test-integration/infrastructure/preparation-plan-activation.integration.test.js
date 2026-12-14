import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import mongoose from 'mongoose';
import { createPreparationPlanService } from '../../src/application/preparation-plan/preparation-plan.service.js';
import ActivePlanControl from '../../src/infrastructure/preparation-plan/active-plan-control.model.js';
import { replaceActivePlan } from '../../src/infrastructure/preparation-plan/active-plan-control.repository.js';
import PreparationPlan from '../../src/infrastructure/preparation-plan/preparation-plan.model.js';
import {
  createPlan,
  findPlanById,
} from '../../src/infrastructure/preparation-plan/preparation-plan.repository.js';
import { startMongo, STARTUP_TIMEOUT_MS } from '../support/mongo-container.js';

/**
 * BCK14: saving and activating plans with the real repositories, on a MongoDB without a replica
 * set. The control document decides the Active plan; the stored states follow it.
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
  await PreparationPlan.deleteMany({});
  await ActivePlanControl.deleteMany({});
});

const MANAGERS = Array.from({ length: 10 }, () => new mongoose.Types.ObjectId().toString());
const [MANAGER] = MANAGERS;
const NOW = new Date('2026-12-06T12:01:00Z');
const silent = { warn: () => {}, error: () => {} };
const service = createPreparationPlanService({ clock: { now: () => NOW }, logger: silent });

const newPlan = () =>
  createPlan({
    generationMode: 'MANUAL',
    feasible: true,
    snapshotAt: new Date('2026-12-06T12:00:00Z'),
    planOrigin: new Date('2026-12-06T12:01:30Z'),
    computationBudgetSeconds: 30,
    horizonSeconds: 1800,
    algorithm: { name: 'BASELINE' },
    input: {},
    result: {},
    generatedBy: MANAGER,
  });

const savedPlan = async (userId = MANAGER) => {
  const plan = await newPlan();
  return service.savePlan({ planId: plan.id, userId });
};

const activate = (planId, expectedActivePlanId, userId = MANAGER) =>
  service.activatePlan({ planId, expectedActivePlanId, reason: 'Lunch rush', userId });

const statusOf = async (planId) => (await findPlanById(planId)).status;

test('a plan is saved and activated, and its replacement supersedes it', async () => {
  const first = await savedPlan();
  await activate(first.id, null);
  const second = await savedPlan();

  const active = await activate(second.id, first.id);

  assert.equal(active.status, 'ACTIVE');
  assert.equal(await service.getActivePlanId(), second.id);
  const replaced = await findPlanById(first.id);
  assert.equal(replaced.status, 'SUPERSEDED');
  assert.equal(replaced.replacedByPlanId, second.id);
});

test('many Managers activating different plans at the same time: one wins, the states agree', async () => {
  const current = await savedPlan();
  await activate(current.id, null);
  const candidates = await Promise.all(MANAGERS.map((manager) => savedPlan(manager)));

  const results = await Promise.allSettled(
    candidates.map((plan, i) => activate(plan.id, current.id, MANAGERS[i])),
  );

  const won = results.filter((result) => result.status === 'fulfilled');
  assert.equal(won.length, 1);
  for (const result of results.filter((r) => r.status === 'rejected')) {
    // 409 either way: the Active plan changed, or the winner already superseded this plan (D5).
    assert.equal(result.reason.status, 409);
    assert.ok(['ACTIVE_PLAN_CHANGED', 'INVALID_PLAN_TRANSITION'].includes(result.reason.code));
  }
  const winner = won[0].value.id;
  assert.equal(await service.getActivePlanId(), winner);
  assert.equal(await statusOf(winner), 'ACTIVE');
  assert.equal(await statusOf(current.id), 'SUPERSEDED');
  // The losers were saved before the winner was activated: D5 supersedes them.
  const losers = candidates.filter((plan) => plan.id !== winner);
  assert.deepEqual(
    await Promise.all(losers.map((plan) => statusOf(plan.id))),
    losers.map(() => 'SUPERSEDED'),
  );
  assert.equal(await PreparationPlan.countDocuments({ status: 'ACTIVE' }), 1);
});

test('after a stop between the control document and the plans, start-up corrects the states', async () => {
  const first = await savedPlan();
  await activate(first.id, null);
  const second = await savedPlan();
  // The process stopped right after the control document changed.
  await replaceActivePlan({
    expectedActivePlanId: first.id,
    planId: second.id,
    activatedBy: MANAGER,
    at: NOW,
  });
  assert.equal(await statusOf(second.id), 'SAVED');
  assert.equal(await statusOf(first.id), 'ACTIVE');

  assert.deepEqual(await service.reconcileWithControl(), { activated: 1, superseded: 1 });

  assert.equal(await statusOf(second.id), 'ACTIVE');
  assert.equal(await statusOf(first.id), 'SUPERSEDED');
  assert.deepEqual(await service.reconcileWithControl(), { activated: 0, superseded: 0 });
});
