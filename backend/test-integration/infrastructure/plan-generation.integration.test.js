import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import mongoose from 'mongoose';
import { down, up } from '../../migrations/bck14-plan-generations.js';
import PlanGeneration, {
  PLAN_GENERATION_COLLECTION,
} from '../../src/infrastructure/preparation-plan/plan-generation.model.js';
import {
  GENERATION_INTERRUPTED,
  failInterruptedGenerations,
  findLastGeneration,
  finishGeneration,
  reserveSlot,
} from '../../src/infrastructure/preparation-plan/plan-generation.repository.js';
import { startMongo, STARTUP_TIMEOUT_MS } from '../support/mongo-container.js';

/**
 * BCK14 (D10): automatic generation records on a real MongoDB without a replica set. Inserting a
 * record reserves its slot, so a slot is generated only once, even by several processes.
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
  await PlanGeneration.deleteMany({});
});

const SLOT = new Date('2026-12-09T12:01:00Z');
const AT = new Date('2026-12-09T12:01:00.120Z');
const PLAN = new mongoose.Types.ObjectId().toString();
const reserve = (generationSlot = SLOT) =>
  reserveSlot({ generationSlot, intervalSeconds: 60, at: AT, correlationId: 'c1' });

test('the migration creates the unique slot and the retention indexes', async () => {
  const indexes = await mongoose.connection.db.collection(PLAN_GENERATION_COLLECTION).indexes();
  const byName = Object.fromEntries(indexes.map((index) => [index.name, index]));

  assert.equal(byName.plan_generation_slot_unique.unique, true);
  assert.deepEqual(byName.plan_generation_slot_unique.key, { generationSlot: 1 });
  assert.equal(byName.plan_generation_retention.expireAfterSeconds, 0);
});

test('the migration can be undone and applied again', async () => {
  const db = mongoose.connection.db;
  const names = async () =>
    (await db.collection(PLAN_GENERATION_COLLECTION).indexes()).map((i) => i.name).sort();

  await down(db);
  assert.deepEqual(await names(), ['_id_']);
  await up(db);
  await up(db); // applying it twice is harmless
  assert.deepEqual(await names(), [
    '_id_',
    'plan_generation_retention',
    'plan_generation_slot_unique',
  ]);
});

test('only one of many simultaneous reservations of the same slot wins', async () => {
  const results = await Promise.all(Array.from({ length: 20 }, () => reserve()));

  assert.equal(results.filter(Boolean).length, 1);
  assert.equal(await PlanGeneration.countDocuments(), 1);
  const [record] = results.filter(Boolean);
  assert.equal(record.status, 'RUNNING');
  assert.deepEqual(record.expiresAt, new Date('2026-12-10T12:02:00Z'));
});

test('a generation ends once; the last generation is the most recent slot', async () => {
  await reserve(new Date('2026-12-09T12:00:00Z'));
  await reserve();

  const created = await finishGeneration({
    generationSlot: SLOT,
    status: 'CREATED',
    at: AT,
    planId: PLAN,
  });
  assert.equal(created.status, 'CREATED');
  assert.equal(created.planId, PLAN);
  assert.equal(await finishGeneration({ generationSlot: SLOT, status: 'DISCARDED', at: AT }), null);

  const last = await findLastGeneration();
  assert.deepEqual(last.generationSlot, SLOT);
  assert.equal(last.status, 'CREATED');
});

test('at start-up the generations left RUNNING become FAILED; finished ones stay', async () => {
  await reserve(new Date('2026-12-09T12:00:00Z'));
  await reserve();
  await finishGeneration({ generationSlot: SLOT, status: 'DISCARDED', at: AT });

  assert.equal(await failInterruptedGenerations({ at: AT }), 1);

  const statuses = (await PlanGeneration.find().sort({ generationSlot: 1 }).lean()).map((g) => [
    g.status,
    g.errorCode,
  ]);
  assert.deepEqual(statuses, [
    ['FAILED', GENERATION_INTERRUPTED],
    ['DISCARDED', null],
  ]);
});

test('the slot of a record cannot be changed through the model', async () => {
  await reserve();

  await PlanGeneration.updateOne(
    { generationSlot: SLOT },
    { $set: { generationSlot: new Date('2026-12-09T13:00:00Z'), expiresAt: new Date() } },
  );

  const record = await PlanGeneration.findOne().lean();
  assert.deepEqual(record.generationSlot, SLOT);
  assert.deepEqual(record.expiresAt, new Date('2026-12-10T12:02:00Z'));
});
