import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import mongoose from 'mongoose';
import { createPlanAmendmentService } from '../../src/application/plan-amendment/plan-amendment.service.js';
import { createPreparationPlanService } from '../../src/application/preparation-plan/preparation-plan.service.js';
import KitchenConfiguration from '../../src/infrastructure/kitchen-configuration/kitchen-configuration.model.js';
import PlanAmendment from '../../src/infrastructure/plan-amendment/plan-amendment.model.js';
import { findAmendmentById } from '../../src/infrastructure/plan-amendment/plan-amendment.repository.js';
import ActivePlanControl from '../../src/infrastructure/preparation-plan/active-plan-control.model.js';
import PreparationPlan from '../../src/infrastructure/preparation-plan/preparation-plan.model.js';
import {
  createPlan,
  findPlanById,
} from '../../src/infrastructure/preparation-plan/preparation-plan.repository.js';
import { startMongo, STARTUP_TIMEOUT_MS } from '../support/mongo-container.js';

/**
 * BCK15: previewing and confirming plan amendments with the real repositories, on a MongoDB
 * without a replica set. The availability changes are recorded once, only on the previewed
 * kitchen version, and only one confirmation can replace the Active plan.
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
  await Promise.all([
    PreparationPlan.deleteMany({}),
    ActivePlanControl.deleteMany({}),
    PlanAmendment.deleteMany({}),
    KitchenConfiguration.deleteMany({}),
  ]);
});

const MANAGERS = Array.from({ length: 5 }, () => new mongoose.Types.ObjectId().toString());
const [MANAGER] = MANAGERS;
const NOW = new Date('2026-12-16T12:00:00Z');
const ORIGIN = new Date('2026-12-16T12:01:30Z');
const silent = { warn: () => {}, error: () => {} };
const clock = { now: () => NOW };
const uuid = () => crypto.randomUUID();

const activity = (pizzaId, oven) => ({
  pizzaId,
  groupId: 'g1',
  assembly: { employeeId: 'emp-1', startOffset: 0, endOffset: 55 },
  cooking: { ovenId: oven, slot: 1, startOffset: 55, endOffset: 135 },
});

const newPlan = (oven = 'oven-1') =>
  createPlan({
    generationMode: 'MANUAL',
    feasible: true,
    snapshotAt: NOW,
    planOrigin: ORIGIN,
    computationBudgetSeconds: 30,
    horizonSeconds: 1800,
    algorithm: { name: 'baseline', parameters: {} },
    input: {
      snapshot: {
        queue: { groups: [{ id: 'g1', orderId: 'o1' }], pizzas: [{ id: 'p1', groupId: 'g1' }] },
      },
    },
    result: {
      activities: [activity('p1', oven)],
      tables: [],
      objective: { totalWaitingSeconds: 100, totalReadinessGapSeconds: 0, planFinishSeconds: 135 },
    },
    generatedBy: MANAGER,
  });

const preparationPlanService = createPreparationPlanService({ clock, logger: silent });

function amendmentService() {
  return createPlanAmendmentService({
    // The revision avoids the oven the amendment blocks.
    generateRevision: async () => newPlan('oven-1'),
    preparationPlanService,
    loadKitchenDocument: () => KitchenConfiguration.findOne({ isActive: true }).lean(),
    orderRepository: { listWorkItemStates: async () => [] },
    invalidateCache: async () => {},
    clock,
    logger: silent,
  });
}

async function activeKitchen() {
  return KitchenConfiguration.create({
    name: 'Main kitchen',
    isActive: true,
    content: {
      operationalResources: [
        { id: 'emp-1', type: 'ASSEMBLY_EMPLOYEE', capacity: 1 },
        { id: 'oven-1', type: 'OVEN', capacity: 4 },
        { id: 'oven-2', type: 'OVEN', capacity: 4 },
      ],
      resourceAvailabilityOverrides: [],
    },
  });
}

async function activePlan() {
  const plan = await newPlan('oven-2');
  await preparationPlanService.savePlan({ planId: plan.id, userId: MANAGER });
  await preparationPlanService.activatePlan({
    planId: plan.id,
    expectedActivePlanId: null,
    reason: 'Opening',
    userId: MANAGER,
  });
  return plan.id;
}

const preview = (service, expectedActivePlanId) =>
  service.createAmendment({
    expectedActivePlanId,
    reason: 'Oven 2 broke down',
    horizonSeconds: 1800,
    algorithm: { name: 'baseline', parameters: {} },
    availabilityChanges: [
      {
        resourceId: 'oven-2',
        available: false,
        startAt: '2026-12-16T12:05:00.000Z',
        endAt: '2026-12-16T13:00:00.000Z',
      },
    ],
    userId: MANAGER,
    idempotencyKey: uuid(),
  });

test('a confirmed amendment records its changes once and replaces the Active plan', async () => {
  const kitchen = await activeKitchen();
  const active = await activePlan();
  const service = amendmentService();

  const { amendment } = await preview(service, active);
  assert.equal(
    (await KitchenConfiguration.findById(kitchen._id).lean()).content.resourceAvailabilityOverrides
      .length,
    0,
    'the preview changes nothing',
  );

  const key = uuid();
  const confirmed = await service.confirmAmendment({
    amendmentId: amendment.id,
    expectedActivePlanId: active,
    userId: MANAGER,
    idempotencyKey: key,
  });
  const retry = await service.confirmAmendment({
    amendmentId: amendment.id,
    expectedActivePlanId: active,
    userId: MANAGER,
    idempotencyKey: key,
  });

  const stored = await KitchenConfiguration.findById(kitchen._id).lean();
  assert.deepEqual(
    stored.content.resourceAvailabilityOverrides.map((o) => o.id),
    amendment.availabilityChanges.map((o) => o.id),
  );
  assert.equal(stored.__v, kitchen.__v + 1);
  assert.equal(confirmed.status, 'CONFIRMED');
  assert.equal(retry.status, 'CONFIRMED');
  assert.equal(await preparationPlanService.getActivePlanId(), amendment.revisionPlanId);
  assert.equal((await findPlanById(active)).status, 'SUPERSEDED');
  assert.deepEqual((await findAmendmentById(amendment.id)).supersededPlanIds, [active]);
});

test('a kitchen changed after the preview makes the amendment stale and changes nothing', async () => {
  const kitchen = await activeKitchen();
  const active = await activePlan();
  const service = amendmentService();
  const { amendment } = await preview(service, active);
  await KitchenConfiguration.updateOne({ _id: kitchen._id }, { $inc: { __v: 1 } });

  await assert.rejects(
    service.confirmAmendment({
      amendmentId: amendment.id,
      expectedActivePlanId: active,
      userId: MANAGER,
      idempotencyKey: uuid(),
    }),
    (err) => err.status === 409 && err.code === 'AMENDMENT_STALE',
  );

  assert.equal(await preparationPlanService.getActivePlanId(), active);
  assert.equal((await findAmendmentById(amendment.id)).status, 'PENDING');
});

test('many Managers confirming the same amendment at the same time: one wins', async () => {
  const kitchen = await activeKitchen();
  const active = await activePlan();
  const service = amendmentService();
  const { amendment } = await preview(service, active);

  const results = await Promise.allSettled(
    MANAGERS.map((manager) =>
      service.confirmAmendment({
        amendmentId: amendment.id,
        expectedActivePlanId: active,
        userId: manager,
        idempotencyKey: uuid(),
      }),
    ),
  );

  const won = results.filter((result) => result.status === 'fulfilled');
  assert.equal(won.length, 1);
  for (const result of results.filter((r) => r.status === 'rejected')) {
    assert.equal(result.reason.status, 409, result.reason.message);
  }
  const stored = await KitchenConfiguration.findById(kitchen._id).lean();
  assert.equal(stored.content.resourceAvailabilityOverrides.length, 1, 'recorded once');
  assert.equal(await preparationPlanService.getActivePlanId(), amendment.revisionPlanId);
  assert.equal(await PreparationPlan.countDocuments({ status: 'ACTIVE' }), 1);
  assert.equal(await PlanAmendment.countDocuments({ status: 'CONFIRMED' }), 1);
});
