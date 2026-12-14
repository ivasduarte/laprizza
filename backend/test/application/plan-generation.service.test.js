import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ALGORITHM,
  DEFAULT_HORIZON_SECONDS,
  createPlanGenerationService,
} from '../../src/application/preparation-plan/plan-generation.service.js';
import { GenerationMode } from '../../src/domain/preparation-plan/preparation-plan.domain.js';
import PreparationPlan from '../../src/infrastructure/preparation-plan/preparation-plan.model.js';

const SNAPSHOT_AT = new Date('2026-12-13T12:00:00.000Z');
const MANAGER = '6750a1b2c3d4e5f6a7b8c9ff';

const activity = (pizzaId) => ({ pizzaId, assembly: {}, cooking: {} });

const calculated = (overrides = {}) => ({
  status: 'ok',
  dispatchSequence: ['p2', 'p1'],
  activities: [activity('p2'), activity('p1')],
  tables: [{ groupId: 'g1', lastReadyOffset: 120 }],
  diagnostics: { feasible: true, errors: [], warnings: [] },
  ...overrides,
});

/** The AI07 calculation, with its queue of pizzas p1 and p2. */
function setup({ result = calculated(), activeRuleVersion = { version: 2 }, options = {} } = {}) {
  const schedulePlanningService = {
    calculatePlan: mock.fn(async ({ algorithm, planOriginFor }) => {
      const planOrigin = planOriginFor(SNAPSHOT_AT);
      return {
        snapshotAt: SNAPSHOT_AT,
        planOrigin,
        input: {
          request: { planOrigin: planOrigin.toISOString(), algorithm, simulation: false },
          snapshot: {
            meta: { snapshotId: 'snap-1' },
            kitchenConfiguration: { id: 'kc-1', resourceConfigVersion: 3, activeRuleVersion },
            queue: { groups: [{ id: 'g1' }], pizzas: [{ id: 'p1' }, { id: 'p2' }] },
          },
        },
        result,
      };
    }),
  };
  const planRepository = { createPlan: mock.fn(async (data) => ({ id: 'plan-1', ...data })) };
  const service = createPlanGenerationService({
    schedulePlanningService,
    planRepository,
    ...options,
  });
  return { service, schedulePlanningService, planRepository };
}

const automatic = { generationMode: GenerationMode.AUTOMATIC, correlationId: 'corr-1' };

test('BCK14: stores the calculated plan with the input and the versions it used', async () => {
  const { service, planRepository } = setup();

  const plan = await service.generatePlan(automatic);

  assert.equal(plan.id, 'plan-1');
  assert.equal(planRepository.createPlan.mock.callCount(), 1);
  const [stored] = planRepository.createPlan.mock.calls[0].arguments;
  assert.equal(stored.generationMode, 'AUTOMATIC');
  assert.equal(stored.simulated, false);
  assert.equal(stored.feasible, true);
  assert.equal(stored.correlationId, 'corr-1');
  assert.equal(stored.generatedBy, null);
  assert.deepEqual(stored.inputVersions, {
    snapshotId: 'snap-1',
    kitchenConfigurationId: 'kc-1',
    resourceConfigVersion: 3,
    ruleVersion: 2,
  });
  assert.equal(stored.input.snapshot.queue.pizzas.length, 2);
  assert.deepEqual(stored.result.dispatchSequence, ['p2', 'p1']);
  // The stored fields are the ones the model requires.
  await new PreparationPlan(stored).validate();
});

test('BCK14: the plan starts after the calculation (30 s) and review (60 s) times', async () => {
  const { service } = setup();
  const plan = await service.generatePlan(automatic);

  assert.equal(plan.snapshotAt, SNAPSHOT_AT);
  assert.equal(plan.planOrigin.toISOString(), '2026-12-13T12:01:30.000Z');
  assert.equal(plan.input.request.planOrigin, plan.planOrigin.toISOString());
  assert.equal(plan.computationBudgetSeconds, 30);

  const custom = setup({ options: { computationBudgetSeconds: 10, reviewSeconds: 20 } });
  const other = await custom.service.generatePlan(automatic);
  assert.equal(other.planOrigin.toISOString(), '2026-12-13T12:00:30.000Z');
  assert.equal(other.computationBudgetSeconds, 10);
});

test('BCK14: uses baseline by default, or the algorithm of the request, with its author', async () => {
  const { service, schedulePlanningService } = setup();

  const byDefault = await service.generatePlan(automatic);
  assert.deepEqual(DEFAULT_ALGORITHM, { name: 'baseline', parameters: {} });
  assert.deepEqual(byDefault.algorithm, DEFAULT_ALGORITHM);

  const algorithm = { name: 'exhaustive', parameters: { timeLimitSeconds: 5 } };
  const { signal } = new AbortController();
  const manual = await service.generatePlan({
    generationMode: GenerationMode.MANUAL,
    algorithm,
    userId: MANAGER,
    signal,
  });
  assert.equal(manual.generationMode, 'MANUAL');
  assert.deepEqual(manual.algorithm, algorithm);
  assert.equal(manual.generatedBy, MANAGER);
  assert.equal(schedulePlanningService.calculatePlan.mock.calls[1].arguments[0].signal, signal);
});

test('BCK14: marks the orders that finish after the horizon and keeps them in the plan', async () => {
  const result = calculated({
    tables: [
      { groupId: 'g1', lastReadyOffset: DEFAULT_HORIZON_SECONDS },
      { groupId: 'g2', lastReadyOffset: DEFAULT_HORIZON_SECONDS + 1 },
    ],
  });
  const { service } = setup({ result });
  const plan = await service.generatePlan(automatic);

  assert.equal(plan.horizonSeconds, 1800);
  assert.deepEqual(
    plan.result.tables.map((table) => [table.groupId, table.finishesAfterHorizon]),
    [
      ['g1', false],
      ['g2', true],
    ],
  );
  assert.equal('finishesAfterHorizon' in result.tables[0], false);
});

test('BCK14: a plan is feasible only when the AI service says so', async () => {
  for (const diagnostics of [{ feasible: false }, {}, undefined]) {
    const { service } = setup({ result: calculated({ diagnostics }) });
    assert.equal((await service.generatePlan(automatic)).feasible, false);
  }
});

test('BCK14: a kitchen without an active rule version is stored with a null version', async () => {
  const { service } = setup({ activeRuleVersion: null });
  assert.equal((await service.generatePlan(automatic)).inputVersions.ruleVersion, null);
});

test('BCK14: a result that loses, repeats or invents pizzas is never stored', async () => {
  const wrong = {
    'lost in the sequence': { dispatchSequence: ['p1'] },
    'repeated in the sequence': { dispatchSequence: ['p1', 'p1'] },
    'unknown in the sequence': { dispatchSequence: ['p1', 'p9'] },
    'without sequence': { dispatchSequence: undefined },
    'lost in the activities': { activities: [activity('p1')] },
    'repeated in the activities': { activities: [activity('p2'), activity('p2')] },
    'without activities': { activities: undefined },
  };
  for (const [name, overrides] of Object.entries(wrong)) {
    const { service, planRepository } = setup({ result: calculated(overrides) });
    await assert.rejects(
      service.generatePlan(automatic),
      (err) =>
        err.status === 503 &&
        err.code === 'AI_SERVICE_UNAVAILABLE' &&
        err.details.reason === 'invalid_ai_response',
      name,
    );
    assert.equal(planRepository.createPlan.mock.callCount(), 0, name);
  }
});

test('BCK14: nothing is stored when the generation is cancelled during the calculation', async () => {
  const { service, schedulePlanningService, planRepository } = setup();
  const controller = new AbortController();
  const calculate = schedulePlanningService.calculatePlan;
  const cancelling = createPlanGenerationService({
    schedulePlanningService: {
      calculatePlan: async (params) => {
        const calculation = await calculate(params);
        controller.abort();
        return calculation;
      },
    },
    planRepository,
  });

  await assert.rejects(cancelling.generatePlan({ ...automatic, signal: controller.signal }), {
    name: 'AbortError',
  });
  assert.equal(planRepository.createPlan.mock.callCount(), 0);
  assert.ok(await service.generatePlan(automatic));
});

test('BCK14: calculation errors reach the caller unchanged and nothing is stored', async () => {
  const error = Object.assign(new Error('No pizzas'), { status: 409, code: 'NO_PENDING_PIZZAS' });
  const planRepository = { createPlan: mock.fn() };
  const service = createPlanGenerationService({
    schedulePlanningService: {
      calculatePlan: async () => {
        throw error;
      },
    },
    planRepository,
  });

  await assert.rejects(service.generatePlan(automatic), (err) => err === error);
  assert.equal(planRepository.createPlan.mock.callCount(), 0);
});

const KEY = '0b7a5f3e-2c1d-4e8f-9a6b-123456789abc';
const NOW = new Date('2026-12-13T12:00:10.000Z');

const duplicateKey = () =>
  Object.assign(new Error('E11000 duplicate key'), {
    code: 11000,
    keyPattern: { 'generationRequest.key': 1 },
  });

/** Plans stored in memory, each found by the key that generated it. */
function setupManual({ now = NOW, ...params } = {}) {
  const stored = [];
  const planRepository = {
    findPlanByRequest: mock.fn(
      async (operation, key) => stored.find((plan) => plan[operation]?.key === key) ?? null,
    ),
    createPlan: mock.fn(async ({ request, ...data }) => {
      if (stored.some((plan) => plan.generationRequest.key === request.key)) throw duplicateKey();
      const plan = {
        id: `plan-${stored.length + 1}`,
        ...data,
        generationRequest: { ...request, userId: data.generatedBy },
      };
      stored.push(plan);
      return plan;
    }),
  };
  const base = setup({ ...params, options: { planRepository, clock: { now: () => now } } });
  return { ...base, planRepository, stored };
}

const manual = { userId: MANAGER, idempotencyKey: KEY };

test('BCK14: the Manager generates a plan, with its key, author and validity', async () => {
  const { service, planRepository } = setupManual();

  const { plan, created } = await service.generateManualPlan({ ...manual, correlationId: 'c-9' });

  assert.equal(created, true);
  assert.equal(plan.generationMode, 'MANUAL');
  assert.equal(plan.generatedBy, MANAGER);
  assert.equal(plan.correlationId, 'c-9');
  assert.deepEqual(plan.algorithm, DEFAULT_ALGORITHM);
  assert.equal(plan.horizonSeconds, DEFAULT_HORIZON_SECONDS);
  assert.equal(plan.validUntil, plan.planOrigin);
  assert.equal(plan.expired, false);
  const [{ request }] = planRepository.createPlan.mock.calls[0].arguments;
  assert.equal(request.key, KEY);
  assert.match(request.requestHash, /^[0-9a-f]{64}$/);
});

test('BCK14: the horizon of the request is stored and used to mark the orders', async () => {
  const { service } = setupManual();
  const { plan } = await service.generateManualPlan({ ...manual, horizonSeconds: 60 });

  assert.equal(plan.horizonSeconds, 60);
  assert.equal(plan.result.tables[0].finishesAfterHorizon, true); // ready at 120 s
});

test('BCK14: a retry returns the first plan without calculating again, even after it expired', async () => {
  const { service, schedulePlanningService, planRepository, stored } = setupManual();
  const first = await service.generateManualPlan(manual);

  // Writing the default values gives the same request.
  const retry = await service.generateManualPlan({
    ...manual,
    algorithm: { parameters: {}, name: 'baseline' },
    horizonSeconds: 1800,
  });
  assert.equal(retry.created, false);
  assert.equal(retry.plan.id, first.plan.id);
  assert.equal(schedulePlanningService.calculatePlan.mock.callCount(), 1);

  const later = createPlanGenerationService({
    schedulePlanningService,
    planRepository,
    clock: { now: () => new Date('2026-12-13T12:05:00.000Z') },
  });
  const expired = await later.generateManualPlan(manual);
  assert.equal(expired.plan.id, first.plan.id);
  assert.equal(expired.plan.expired, true);
  assert.equal(stored.length, 1);
});

test('BCK14: the same key with another user, algorithm or horizon is refused', async () => {
  const { service, schedulePlanningService } = setupManual();
  await service.generateManualPlan(manual);

  const different = [
    { userId: '6750a1b2c3d4e5f6a7b8c9aa' },
    { algorithm: { name: 'exhaustive', parameters: {} } },
    { horizonSeconds: 60 },
  ];
  for (const change of different) {
    await assert.rejects(
      service.generateManualPlan({ ...manual, ...change }),
      (err) => err.status === 409 && err.code === 'IDEMPOTENCY_KEY_REUSED',
      JSON.stringify(change),
    );
  }
  assert.equal(schedulePlanningService.calculatePlan.mock.callCount(), 1);
});

test('BCK14: simultaneous requests with the same key give the same plan', async () => {
  const { service, stored } = setupManual();

  const results = await Promise.all(
    Array.from({ length: 5 }, () => service.generateManualPlan(manual)),
  );

  assert.equal(stored.length, 1);
  assert.equal(results.filter((result) => result.created).length, 1);
  assert.deepEqual([...new Set(results.map((result) => result.plan.id))], ['plan-1']);
});

test('BCK14: another key generates another plan', async () => {
  const { service, stored } = setupManual();
  await service.generateManualPlan(manual);
  const other = await service.generateManualPlan({ ...manual, idempotencyKey: 'other-key' });

  assert.equal(other.created, true);
  assert.equal(stored.length, 2);
});

test('BCK14: a failed generation stores nothing, and the same key can try again', async () => {
  const { service, schedulePlanningService, stored } = setupManual();
  const error = Object.assign(new Error('Down'), { status: 503, code: 'AI_SERVICE_UNAVAILABLE' });
  schedulePlanningService.calculatePlan.mock.mockImplementationOnce(async () => {
    throw error;
  });

  await assert.rejects(service.generateManualPlan(manual), (err) => err === error);
  assert.equal(stored.length, 0);
  assert.equal((await service.generateManualPlan(manual)).created, true);
});

test('BCK14: a duplicate key whose plan is not found is not hidden', async () => {
  const { service, planRepository } = setupManual();
  planRepository.createPlan.mock.mockImplementation(async () => {
    throw duplicateKey();
  });

  await assert.rejects(service.generateManualPlan(manual), (err) => err.code === 11000);
});
