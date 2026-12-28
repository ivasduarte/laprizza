import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import mongoose from 'mongoose';
import { down, up } from '../../migrations/bck14-preparation-plans.js';
import {
  down as downKeys,
  up as upKeys,
} from '../../migrations/bck14-preparation-plans-idempotency.js';
import {
  down as downGeneration,
  up as upGeneration,
} from '../../migrations/bck14-preparation-plans-manual-generation.js';
import PreparationPlan, {
  PREPARATION_PLAN_COLLECTION,
  PROPOSED_PLAN_RETENTION_SECONDS,
} from '../../src/infrastructure/preparation-plan/preparation-plan.model.js';
import Counter from '../../src/infrastructure/orders/counter.model.js';
import {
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
import { startMongo, STARTUP_TIMEOUT_MS } from '../support/mongo-container.js';

/**
 * BCK14: preparation plans on a real MongoDB without a replica set, like the server of the DEI
 * VMs. The lifecycle changes are conditional updates, so they need no transactions.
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
  await Counter.deleteOne({ _id: PLAN_VERSION_COUNTER });
});

const MANAGER = new mongoose.Types.ObjectId().toString();
const SNAPSHOT_AT = new Date('2026-12-06T12:00:00Z');
const ORIGIN = new Date('2026-12-06T12:01:30Z');
const BEFORE_ORIGIN = new Date('2026-12-06T12:01:00Z');

const newPlan = (overrides = {}) =>
  createPlan({
    generationMode: 'MANUAL',
    feasible: true,
    snapshotAt: SNAPSHOT_AT,
    planOrigin: ORIGIN,
    computationBudgetSeconds: 30,
    horizonSeconds: 1800,
    algorithm: { name: 'BASELINE', parameters: {} },
    inputVersions: { snapshotId: 'snapshot-1' },
    input: { pizzas: [{ pizzaWorkItemId: 'p1' }], fixedWork: [] },
    result: { activities: [], metrics: {} },
    correlationId: 'correlation-1',
    generatedBy: MANAGER,
    ...overrides,
  });

const save = (plan, at = BEFORE_ORIGIN) => savePlan({ planId: plan.id, savedBy: MANAGER, at });

test('the migration creates the indexes of the model', async () => {
  const indexes = await mongoose.connection.db.collection(PREPARATION_PLAN_COLLECTION).indexes();
  const byName = Object.fromEntries(indexes.map((index) => [index.name, index]));

  assert.equal(byName.preparation_plan_version_unique.unique, true);
  assert.deepEqual(byName.preparation_plan_version_unique.partialFilterExpression, {
    planVersion: { $type: 'number' },
  });
  assert.equal(
    byName.preparation_plan_proposed_retention.expireAfterSeconds,
    PROPOSED_PLAN_RETENTION_SECONDS,
  );
  assert.deepEqual(byName.preparation_plan_proposed_retention.partialFilterExpression, {
    status: 'PROPOSED',
  });
  assert.ok(byName.preparation_plan_created);
  assert.ok(byName.preparation_plan_status_created);
});

const indexNames = async () =>
  (await mongoose.connection.db.collection(PREPARATION_PLAN_COLLECTION).indexes())
    .map((index) => index.name)
    .sort();

const PLAN_INDEXES = [
  'preparation_plan_created',
  'preparation_plan_proposed_retention',
  'preparation_plan_status_created',
  'preparation_plan_version_unique',
];
const KEY_INDEXES = [
  'preparation_plan_activation_key',
  'preparation_plan_generation_key_unique',
  'preparation_plan_save_key_unique',
];

test('the migrations can be undone and applied again', async () => {
  const db = mongoose.connection.db;
  const all = ['_id_', ...PLAN_INDEXES, ...KEY_INDEXES].sort();
  assert.deepEqual(await indexNames(), all);

  await downGeneration(db);
  await downKeys(db);
  await down(db);
  assert.deepEqual(await indexNames(), ['_id_']);

  // Applying them twice is harmless.
  for (const apply of [up, upKeys, upGeneration, up, upKeys, upGeneration]) await apply(db);
  assert.deepEqual(await indexNames(), all);
});

test('a generated plan is stored as PROPOSED and keeps its empty objects', async () => {
  const plan = await newPlan({ input: { pizzas: [], fixedWork: [] } });

  const found = await findPlanById(plan.id);
  assert.equal(found.status, 'PROPOSED');
  assert.equal(found.planVersion, null);
  assert.equal(found.generatedBy, MANAGER);
  assert.deepEqual(found.algorithm, { name: 'BASELINE', parameters: {} });
  assert.deepEqual(found.input, { pizzas: [], fixedWork: [] });
  assert.deepEqual(found.planOrigin, ORIGIN);
  assert.ok(found.createdAt instanceof Date);
});

test('the input and the result cannot be changed through the model', async () => {
  const plan = await newPlan();

  await PreparationPlan.updateOne(
    { _id: plan.id },
    { $set: { input: { changed: true }, result: { changed: true }, planOrigin: new Date() } },
  );

  const found = await findPlanById(plan.id);
  assert.deepEqual(found.input, { pizzas: [{ pizzaWorkItemId: 'p1' }], fixedWork: [] });
  assert.deepEqual(found.result, { activities: [], metrics: {} });
  assert.deepEqual(found.planOrigin, ORIGIN);
});

test('invalid plans are not stored', async () => {
  await assert.rejects(newPlan({ computationBudgetSeconds: 1.5 }), /positive whole number/);
  await assert.rejects(newPlan({ horizonSeconds: 0 }), /positive whole number/);
  await assert.rejects(newPlan({ generationMode: 'LATER' }), /generationMode/);
  await assert.rejects(newPlan({ input: undefined }), /input/);
  await assert.rejects(newPlan({ algorithm: { parameters: {} } }), /algorithm.name/);
  assert.equal(await PreparationPlan.countDocuments(), 0);
});

test('the list is most recent first and leaves out input and result', async () => {
  const older = await newPlan();
  const newer = await newPlan({ planOrigin: new Date('2026-12-06T12:05:00Z') });
  await save(older);

  const all = await listPlans();
  assert.deepEqual(
    all.map((plan) => plan.id),
    [newer.id, older.id],
  );
  assert.equal('input' in all[0], false);
  assert.equal('result' in all[0], false);

  const now = new Date('2026-12-06T12:02:00Z');
  assert.deepEqual(
    (await listPlans({ expired: false, now })).map((plan) => plan.id),
    [newer.id],
  );
  assert.deepEqual(
    (await listPlans({ expired: true, now })).map((plan) => plan.id),
    [older.id],
  );
  assert.deepEqual(
    (await listPlans({ status: 'SAVED' })).map((plan) => plan.id),
    [older.id],
  );
});

test('saved plans get increasing versions, and a plan is saved only once and only before its origin', async () => {
  const [first, second, expired] = await Promise.all([newPlan(), newPlan(), newPlan()]);

  const savedFirst = await save(first);
  assert.equal(savedFirst.status, 'SAVED');
  assert.equal(savedFirst.planVersion, 1);
  assert.equal(savedFirst.savedBy, MANAGER);
  assert.deepEqual(savedFirst.savedAt, BEFORE_ORIGIN);
  assert.equal((await save(second)).planVersion, 2);

  assert.equal(await save(first), null);
  assert.equal(await save(expired, ORIGIN), null);
  assert.equal((await findPlanById(expired.id)).status, 'PROPOSED');
});

test('many Managers saving the same plan at the same time: only one succeeds', async () => {
  const plan = await newPlan();

  const results = await Promise.all(Array.from({ length: 20 }, () => save(plan)));

  const winners = results.filter(Boolean);
  assert.equal(winners.length, 1);
  // The refused saves may have reserved versions too (gaps are allowed), but the stored one is
  // the winner's.
  assert.equal((await findPlanById(plan.id)).planVersion, winners[0].planVersion);
  assert.ok(Number.isInteger(winners[0].planVersion) && winners[0].planVersion >= 1);
});

test('many plans saved at the same time never share a version', async () => {
  const plans = await Promise.all(Array.from({ length: 30 }, () => newPlan()));

  const saved = await Promise.all(plans.map((plan) => save(plan)));

  assert.deepEqual(
    saved.map((plan) => plan.planVersion).sort((a, b) => a - b),
    Array.from({ length: 30 }, (_, i) => i + 1),
  );
});

test('only a SAVED plan becomes ACTIVE, even after its origin', async () => {
  const proposed = await newPlan();
  const saved = await newPlan();
  await save(saved);

  assert.equal(await markActive({ planId: proposed.id, activatedBy: MANAGER, at: ORIGIN }), null);
  const active = await markActive({
    planId: saved.id,
    activatedBy: MANAGER,
    at: ORIGIN,
    reason: 'Lunch rush',
  });
  assert.equal(active.status, 'ACTIVE');
  assert.equal(active.activationReason, 'Lunch rush');
  assert.equal(await markActive({ planId: saved.id, activatedBy: MANAGER, at: ORIGIN }), null);
});

test('a plan is superseded only from the expected state and never becomes Active again', async () => {
  const replaced = await newPlan();
  const replacement = await newPlan();
  await save(replaced);
  await markActive({ planId: replaced.id, activatedBy: MANAGER, at: BEFORE_ORIGIN });

  assert.equal(
    await markSuperseded({ planId: replaced.id, from: 'SAVED', supersededBy: MANAGER, at: ORIGIN }),
    null,
  );
  const superseded = await markSuperseded({
    planId: replaced.id,
    from: 'ACTIVE',
    supersededBy: null,
    at: ORIGIN,
    replacedByPlanId: replacement.id,
  });
  assert.equal(superseded.status, 'SUPERSEDED');
  assert.equal(superseded.replacedByPlanId, replacement.id);
  assert.equal(superseded.planVersion, 1);
  assert.deepEqual(await findPlanByVersion(1), superseded);
  assert.equal(await findPlanByVersion(2), null);
  assert.equal(await markActive({ planId: replaced.id, activatedBy: MANAGER, at: ORIGIN }), null);
});

const KEY = '0b7a5f3e-2c1d-4e8f-9a6b-123456789abc';

test('the Idempotency-Key is stored with the result and finds the plan again', async () => {
  const plan = await newPlan();
  const request = { key: KEY, requestHash: 'hash-save' };

  await savePlan({ planId: plan.id, savedBy: MANAGER, at: BEFORE_ORIGIN, request });
  await markActive({
    planId: plan.id,
    activatedBy: MANAGER,
    at: BEFORE_ORIGIN,
    request: { key: KEY, requestHash: 'hash-activate' },
  });

  const bySave = await findPlanByRequest(RequestOperation.SAVE, KEY);
  assert.equal(bySave.id, plan.id);
  assert.deepEqual(bySave.saveRequest, { key: KEY, userId: MANAGER, requestHash: 'hash-save' });
  const byActivation = await findPlanByRequest(RequestOperation.ACTIVATE, KEY);
  assert.equal(byActivation.activationRequest.requestHash, 'hash-activate');
  assert.equal(await findPlanByRequest(RequestOperation.SAVE, 'unknown'), null);
});

test('the same save key cannot save a second plan, and nothing changes in that plan', async () => {
  const [first, second] = await Promise.all([newPlan(), newPlan()]);
  const request = { key: KEY, requestHash: 'hash-save' };
  await savePlan({ planId: first.id, savedBy: MANAGER, at: BEFORE_ORIGIN, request });

  await assert.rejects(
    savePlan({ planId: second.id, savedBy: MANAGER, at: BEFORE_ORIGIN, request }),
    (err) => isDuplicateRequestKey(err),
  );

  const unchanged = await findPlanById(second.id);
  assert.equal(unchanged.status, 'PROPOSED');
  assert.equal(unchanged.saveRequest, null);
});

test('plans saved without a key never conflict with each other', async () => {
  const plans = await Promise.all([newPlan(), newPlan(), newPlan()]);

  const saved = await Promise.all(plans.map((plan) => save(plan)));

  assert.deepEqual(
    saved.map((plan) => plan.saveRequest),
    [null, null, null],
  );
});

test('simultaneous generations with the same Idempotency-Key store only one plan', async () => {
  const request = { key: 'generation-key', requestHash: 'hash-1' };

  const results = await Promise.allSettled(Array.from({ length: 10 }, () => newPlan({ request })));

  const refused = results.filter((result) => result.status === 'rejected');
  assert.equal(refused.length, 9);
  for (const { reason } of refused) {
    assert.equal(isDuplicateRequestKey(reason, RequestOperation.GENERATE), true);
  }
  const winner = results.find((result) => result.status === 'fulfilled').value;
  const found = await findPlanByRequest(RequestOperation.GENERATE, 'generation-key');
  assert.equal(found.id, winner.id);
  assert.deepEqual(found.generationRequest, { ...request, userId: MANAGER });
});

test('plans without an Idempotency-Key never collide', async () => {
  const first = await newPlan({ generationMode: 'AUTOMATIC', generatedBy: null });
  const second = await newPlan({ generationMode: 'AUTOMATIC', generatedBy: null });

  assert.notEqual(first.id, second.id);
  assert.equal((await findPlanById(first.id)).generationRequest, null);
});
