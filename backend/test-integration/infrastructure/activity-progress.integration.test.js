import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import mongoose from 'mongoose';
import { createActivityProgressService } from '../../src/application/preparation-execution/activity-progress.service.js';
import { createPreparationPlanService } from '../../src/application/preparation-plan/preparation-plan.service.js';
import Order from '../../src/infrastructure/orders/order.model.js';
import * as orderRepository from '../../src/infrastructure/orders/order.repository.js';
import AssemblyEmployee from '../../src/infrastructure/preparation-execution/assembly-employee.model.js';
import OvenSlot from '../../src/infrastructure/preparation-execution/oven-slot.model.js';
import ActivePlanControl from '../../src/infrastructure/preparation-plan/active-plan-control.model.js';
import * as controlRepository from '../../src/infrastructure/preparation-plan/active-plan-control.repository.js';
import PreparationPlan from '../../src/infrastructure/preparation-plan/preparation-plan.model.js';
import * as planRepository from '../../src/infrastructure/preparation-plan/preparation-plan.repository.js';
import { startMongo, STARTUP_TIMEOUT_MS } from '../support/mongo-container.js';

/**
 * Integration tests (BCK17): simultaneous events with orders and oven slots in a real MongoDB.
 * The plans and the kitchen are fixed, because the service only reads them. One test uses the plans
 * stored in MongoDB, to check that they do not change.
 */
const ORIGIN = new Date('2026-12-27T12:00:00Z');
const at = (seconds) => new Date(ORIGIN.getTime() + seconds * 1000);
const PIZZAS = ['p1', 'p2'];
const kitchen = {
  id: 'kitchen-1',
  resourceConfigVersion: 1,
  operationalResources: [{ id: 'oven-1', type: 'OVEN', capacity: 2 }],
  resourceAvailabilityOverrides: [],
};
/** Assembly 0-55 s and cooking 55-135 s of every pizza, moved by `shift` seconds. */
const plan = (planVersion, shift = 0) => ({
  planVersion,
  planOrigin: ORIGIN,
  input: { snapshot: { kitchenConfiguration: kitchen } },
  result: {
    activities: PIZZAS.map((pizzaId, i) => ({
      pizzaId,
      assembly: { employeeId: `emp-${pizzaId}`, startOffset: shift, endOffset: 55 + shift },
      cooking: { ovenId: 'oven-1', slot: i + 1, startOffset: 55 + shift, endOffset: 135 + shift },
    })),
  },
});
const PLANS = [plan(7), plan(8, 30)];
let now;
let activePlan;
let mongo;

const createService = (overrides) =>
  createActivityProgressService({
    loadKitchenConfiguration: async () => kitchen,
    planRepository: {
      findPlanById: async () => activePlan,
      findPlanByVersion: async (version) => PLANS.find((p) => p.planVersion === version) ?? null,
    },
    controlRepository: { findControl: async () => ({ activePlanId: 'plan' }) },
    clock: { now: () => now },
    logger: { error: () => {} },
    ...overrides,
  });
const service = createService();

before(
  async () => {
    mongo = await startMongo();
  },
  { timeout: STARTUP_TIMEOUT_MS },
);
after(async () => {
  await mongo?.stop();
});

/** One order per pizza, each with its assembly started. */
const startedOrder = (id) => ({
  owner: { type: 'GUEST' },
  submissionKey: `s-${id}`,
  requestHash: 'h1',
  status: 'IN_PREPARATION',
  confirmedAt: ORIGIN,
  deliveryType: 'NON_TABLE',
  group: { kind: 'ORDER', id: `g-${id}` },
  items: [
    {
      index: 0,
      kind: 'PREDEFINED',
      quantity: 1,
      pizza: { productId: 'x', name: 'Margherita' },
      size: { id: 'm', name: 'Medium' },
      components: [],
      unitPrice: 9,
      lineTotal: 9,
    },
  ],
  total: 9,
  workItems: [
    {
      id,
      itemIndex: 0,
      unitIndex: 1,
      acceptanceSeq: PIZZAS.indexOf(id) + 1,
      enqueuedAt: ORIGIN,
      status: 'IN_PROGRESS',
      execution: {
        id: `exec-${id}`,
        planVersion: 7,
        startedAt: ORIGIN,
        startedBy: 'user-1',
        employeeId: `emp-${id}`,
        departures: [],
        reason: null,
      },
    },
  ],
});

beforeEach(async () => {
  now = at(55);
  [activePlan] = PLANS;
  await Promise.all([
    Order.deleteMany({}),
    OvenSlot.deleteMany({}),
    AssemblyEmployee.deleteMany({}),
  ]);
  await Order.create(PIZZAS.map(startedOrder));
});

const input = (id, idempotencyKey, overrides) => ({
  workItemId: id,
  executionId: `exec-${id}`,
  userId: 'user-1',
  idempotencyKey,
  ...overrides,
});
const endAssembly = (id, key) => service.endAssembly(input(id, key));
const startCooking = (id, key, slot = 1, target = service) =>
  target.startCooking(input(id, key, { ovenId: 'oven-1', slot }));
const endCooking = (id, key) => service.endCooking(input(id, key));
const executionOf = async (id) =>
  (await orderRepository.findByWorkItemId(id)).workItems[0].execution;
const slotHolders = async () =>
  (await OvenSlot.find().lean()).map(({ active }) => active?.workItemId ?? null);
const simultaneously = (event) => Promise.all(Array.from({ length: 10 }, (_, i) => event(i)));

test('10 simultaneous retries of each event record it once', async () => {
  for (const [event, seconds] of [
    [() => endAssembly('p1', 'a'), 55],
    [() => startCooking('p1', 'c'), 60],
    [() => endCooking('p1', 'e'), 140],
  ]) {
    now = at(seconds);
    const results = await simultaneously(event);
    assert.equal(results.filter(({ created }) => created).length, 1);
    for (const { execution } of results) assert.deepEqual(execution, results[0].execution);
  }
  const { cooking } = await executionOf('p1');
  assert.deepEqual([cooking.startedAt, cooking.endedAt], [at(60), at(140)]);
  assert.deepEqual(await slotHolders(), [null]);
});

test('10 simultaneous events with different keys: one is stored, the others are refused', async () => {
  for (const [event, code, seconds] of [
    [(i) => endAssembly('p1', `a${i}`), 'ASSEMBLY_ALREADY_ENDED', 55],
    [(i) => startCooking('p1', `c${i}`), 'COOKING_ALREADY_STARTED', 60],
    [(i) => endCooking('p1', `e${i}`), 'COOKING_ALREADY_ENDED', 140],
  ]) {
    now = at(seconds);
    const codes = await simultaneously((i) =>
      event(i).then(
        () => 'stored',
        (err) => err.code,
      ),
    );
    assert.equal(codes.filter((result) => result === 'stored').length, 1);
    assert.equal(codes.filter((result) => result === code).length, 9);
  }
});

test('one pizza sent to two slots at once uses one and leaves the other free', async () => {
  await endAssembly('p1', 'a');
  const results = await Promise.allSettled([
    startCooking('p1', 'c1', 1),
    startCooking('p1', 'c2', 2),
  ]);
  assert.deepEqual(results.map(({ status }) => status).sort(), ['fulfilled', 'rejected']);
  assert.equal(results.find((r) => r.reason).reason.code, 'COOKING_ALREADY_STARTED');
  assert.deepEqual((await slotHolders()).filter(Boolean), ['p1']);
});

test('pizzas of two orders never share a slot, and the next one enters when it is free', async () => {
  await Promise.all(PIZZAS.map((id) => endAssembly(id, 'a')));
  const results = await Promise.allSettled(PIZZAS.map((id) => startCooking(id, 'c')));
  assert.deepEqual(results.map(({ status }) => status).sort(), ['fulfilled', 'rejected']);
  const refused = results.findIndex(({ status }) => status === 'rejected');
  assert.equal(results[refused].reason.code, 'OVEN_SLOT_OCCUPIED');
  assert.equal((await executionOf(PIZZAS[refused])).cooking, undefined);

  now = at(135);
  await endCooking(PIZZAS[1 - refused], 'e');
  assert.equal((await startCooking(PIZZAS[refused], 'c')).created, true);
  assert.deepEqual(await slotHolders(), [PIZZAS[refused]]);
});

test('a refused event changes neither the execution nor the slots', async () => {
  const before = await executionOf('p1');
  await assert.rejects(startCooking('p1', 'c'), { code: 'ASSEMBLY_NOT_ENDED' });
  await assert.rejects(endCooking('p1', 'e'), { code: 'COOKING_NOT_STARTED' });
  assert.deepEqual(await executionOf('p1'), before);
  assert.deepEqual(await slotHolders(), []);
});

test('after a replan the assembly keeps its plan and the cooking follows the new one', async () => {
  [, activePlan] = PLANS;
  await endAssembly('p1', 'a');
  now = at(85);
  await startCooking('p1', 'c');
  [activePlan] = PLANS;
  now = at(170);
  await endCooking('p1', 'e');

  const { assembly, cooking } = await executionOf('p1');
  assert.deepEqual([assembly.planVersion, assembly.differences.endDelaySeconds], [7, 0]);
  assert.deepEqual([cooking.planVersion, cooking.differences.startDelaySeconds], [8, 0]);
  assert.equal(cooking.differences.endDelaySeconds, 5);
});

test('a start that was not stored frees its slot; a lost one is recovered after 60 s', async () => {
  await Promise.all(PIZZAS.map((id) => endAssembly(id, 'a')));
  const failure = new Error('Write failed');
  const storeCookingStart = async () => {
    throw failure;
  };
  const failing = createService({ orderRepository: { ...orderRepository, storeCookingStart } });
  await assert.rejects(startCooking('p1', 'c', 1, failing), failure);
  assert.deepEqual(await slotHolders(), [null]);

  // The connection is lost during the write: the reservation stays.
  let connected = true;
  const crashing = createService({
    orderRepository: {
      ...orderRepository,
      findByWorkItemId: async (id) => {
        if (!connected) throw new Error('Not connected');
        return orderRepository.findByWorkItemId(id);
      },
      storeCookingStart: async () => {
        connected = false;
        throw failure;
      },
    },
  });
  await assert.rejects(startCooking('p1', 'c', 1, crashing), failure);
  assert.deepEqual(await slotHolders(), ['p1']);
  await assert.rejects(startCooking('p2', 'c'), { code: 'OVEN_SLOT_OCCUPIED' });
  now = at(55 + 61);
  assert.equal((await startCooking('p2', 'c')).created, true);
});

test('recording progress never changes the saved plans, even when the pizza is replanned', async () => {
  await Promise.all([PreparationPlan.deleteMany({}), ActivePlanControl.deleteMany({})]);
  const manager = new mongoose.Types.ObjectId().toString();
  const plans = createPreparationPlanService({
    clock: { now: () => at(-10) },
    logger: { warn: () => {}, error: () => {} },
  });
  const activatePlan = async (shift, expectedActivePlanId) => {
    const { input: planInput, result } = plan(null, shift);
    const { id } = await planRepository.createPlan({
      generationMode: 'MANUAL',
      feasible: true,
      snapshotAt: ORIGIN,
      planOrigin: ORIGIN,
      computationBudgetSeconds: 30,
      horizonSeconds: 1800,
      algorithm: { name: 'BASELINE' },
      input: planInput,
      result,
      generatedBy: manager,
    });
    await plans.savePlan({ planId: id, userId: manager });
    return plans.activatePlan({
      planId: id,
      expectedActivePlanId,
      reason: 'Lunch rush',
      userId: manager,
    });
  };
  const stored = () =>
    Promise.all([
      PreparationPlan.find().sort({ planVersion: 1 }).lean(),
      ActivePlanControl.find().lean(),
    ]);
  const first = await activatePlan(0, null);
  await Order.updateOne(
    { 'workItems.id': 'p1' },
    { $set: { 'workItems.0.execution.planVersion': first.planVersion } },
  );
  const progress = createService({ planRepository, controlRepository });

  let before = await stored();
  await progress.endAssembly(input('p1', 'a'));
  assert.deepEqual(await stored(), before);

  const second = await activatePlan(30, first.id);
  before = await stored();
  now = at(90);
  await progress.startCooking(input('p1', 'c', { ovenId: 'oven-1', slot: 2 }));
  now = at(170);
  await progress.endCooking(input('p1', 'e'));
  assert.deepEqual(await stored(), before);

  // The differences are kept with the pizza, each one against its own plan.
  const { assembly, cooking } = await executionOf('p1');
  assert.deepEqual(
    [assembly.planVersion, cooking.planVersion],
    [first.planVersion, second.planVersion],
  );
  assert.equal(cooking.differences.startDelaySeconds, 5);
  assert.deepEqual(cooking.differences.resources, ['DIFFERENT_SLOT']);
});
