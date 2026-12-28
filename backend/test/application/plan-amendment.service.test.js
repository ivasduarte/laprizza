import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { AppError } from '../../src/application/app-error.js';
import { createPlanAmendmentService } from '../../src/application/plan-amendment/plan-amendment.service.js';

const MANAGER = '6750a1b2c3d4e5f6a7b8c9ff';
const OTHER_MANAGER = '6750a1b2c3d4e5f6a7b8c9fe';
const KITCHEN = '6750a1b2c3d4e5f6a7b8c800';
const ACTIVE = '6750a1b2c3d4e5f6a7b8c901';
const SAVED = '6750a1b2c3d4e5f6a7b8c902';
const KEY = '0b7a5f3e-2c1d-4e8f-9a6b-123456789abc';
const OTHER_KEY = '1b7a5f3e-2c1d-4e8f-9a6b-123456789abc';
const NOW = new Date('2026-12-16T12:00:00Z');
const ACTIVE_ORIGIN = new Date('2026-12-16T11:58:30Z');

const id = (n) => `6750a1b2c3d4e5f6a7b8c${String(n).padStart(3, '0')}`;
const later = (seconds, from = NOW) => new Date(from.getTime() + seconds * 1000).toISOString();

const activity = (pizzaId, { employee = 'emp-1', oven = 'oven-1', start = 0 } = {}) => ({
  pizzaId,
  groupId: `g-${pizzaId}`,
  assembly: { employeeId: employee, startOffset: start, endOffset: start + 55 },
  cooking: { ovenId: oven, slot: 1, startOffset: start + 55, endOffset: start + 135 },
});

const planWith = (planId, activities, fields = {}) => ({
  id: planId,
  status: 'PROPOSED',
  feasible: true,
  simulated: false,
  planOrigin: new Date(NOW.getTime() + 90_000),
  algorithm: { name: 'baseline', parameters: {} },
  input: {
    snapshot: {
      queue: {
        groups: activities.map((a) => ({ id: a.groupId, orderId: `order-${a.pizzaId}` })),
        pizzas: activities.map((a) => ({ id: a.pizzaId, groupId: a.groupId })),
      },
    },
  },
  result: {
    activities,
    tables: [],
    objective: { totalWaitingSeconds: 100, totalReadinessGapSeconds: 0, planFinishSeconds: 135 },
  },
  ...fields,
});

const change = (fields = {}) => ({
  resourceId: 'oven-2',
  available: false,
  startAt: later(60),
  endAt: later(900),
  ...fields,
});

/** In-memory repositories and BCK14 services with the behaviour the amendment relies on. */
function setup({ activePlanId = ACTIVE, statuses = {}, appendFails = false, listExecutions } = {}) {
  const plans = new Map();
  plans.set(
    ACTIVE,
    planWith(ACTIVE, [activity('p1'), activity('p2', { start: 135 })], {
      status: 'ACTIVE',
      planOrigin: ACTIVE_ORIGIN,
      planVersion: 4,
      savedAt: new Date('2026-12-16T11:58:00Z'),
    }),
  );
  plans.set(
    SAVED,
    planWith(SAVED, [], {
      status: 'SAVED',
      planVersion: 5,
      savedAt: new Date('2026-12-16T11:59:00Z'),
    }),
  );
  const control = { activePlanId: activePlanId ? ACTIVE : null };
  if (!activePlanId) plans.delete(ACTIVE);

  const kitchen = {
    _id: KITCHEN,
    __v: 7,
    content: {
      operationalResources: [
        { id: 'emp-1', type: 'ASSEMBLY_EMPLOYEE', capacity: 1 },
        { id: 'oven-1', type: 'OVEN', capacity: 4 },
        { id: 'oven-2', type: 'OVEN', capacity: 4 },
      ],
      resourceAvailabilityOverrides: [{ id: 'avail-old' }],
    },
  };

  let nextPlan = 10;
  const amendments = new Map();
  let nextAmendment = 50;

  const planRepository = {
    findPlanById: mock.fn(async (planId) => (plans.has(planId) ? { ...plans.get(planId) } : null)),
    listPlans: mock.fn(async ({ status } = {}) =>
      [...plans.values()].filter((p) => !status || p.status === status).map((p) => ({ ...p })),
    ),
  };
  const controlRepository = { findControl: mock.fn(async () => ({ ...control })) };

  const amendmentRepository = {
    createAmendment: mock.fn(async (data) => {
      const { request, ...fields } = data;
      const amendment = {
        id: id(nextAmendment++),
        status: 'PENDING',
        ...fields,
        creationRequest: request ? { ...request, userId: data.requestedBy } : null,
        changesRecordedAt: null,
        confirmedAt: null,
        confirmedBy: null,
        supersededPlanIds: [],
        confirmationRequest: null,
        createdAt: NOW,
      };
      amendments.set(amendment.id, amendment);
      return { ...amendment };
    }),
    findAmendmentById: mock.fn(async (amendmentId) =>
      amendments.has(amendmentId) ? { ...amendments.get(amendmentId) } : null,
    ),
    findAmendmentByRequest: mock.fn(async (operation, key) => {
      const found = [...amendments.values()].find((a) => a[operation]?.key === key);
      return found ? { ...found } : null;
    }),
    listAmendments: mock.fn(async () => [...amendments.values()]),
    markChangesRecorded: mock.fn(async ({ amendmentId, at }) => {
      const amendment = amendments.get(amendmentId);
      amendment.changesRecordedAt = at;
      return { ...amendment };
    }),
    markConfirmed: mock.fn(async ({ amendmentId, confirmedBy, at, supersededPlanIds, request }) => {
      const amendment = amendments.get(amendmentId);
      if (amendment.status !== 'PENDING') return null;
      Object.assign(amendment, {
        status: 'CONFIRMED',
        confirmedBy,
        confirmedAt: at,
        supersededPlanIds,
        confirmationRequest: { ...request, userId: confirmedBy },
      });
      return { ...amendment };
    }),
  };

  const kitchenRepository = {
    appendAvailabilityOverrides: mock.fn(async (kitchenId, version, entries) => {
      if (appendFails || kitchenId !== KITCHEN || version !== kitchen.__v) return null;
      kitchen.content.resourceAvailabilityOverrides.push(...entries);
      kitchen.__v += 1;
      return kitchen;
    }),
  };

  const orderRepository = {
    listWorkItemStates: mock.fn(async () =>
      Object.entries(statuses).map(([pizzaId, status]) => ({
        id: pizzaId,
        status,
        orderStatus: 'CONFIRMED',
      })),
    ),
  };

  const generateRevision = mock.fn(async ({ request }) => {
    const plan = planWith(
      id(nextPlan++),
      [
        // p1 keeps its absolute times (the revision origin is 180 s after the Active one).
        activity('p1', { start: -180 }),
        activity('p2', { oven: 'oven-1', start: 60 }),
        activity('p3', { start: 200 }),
      ],
      {
        generationRequest: request,
      },
    );
    plans.set(plan.id, plan);
    return { ...plan };
  });

  const preparationPlanService = {
    savePlan: mock.fn(async ({ planId, userId }) => {
      Object.assign(plans.get(planId), { status: 'SAVED', savedBy: userId, savedAt: NOW });
      return { ...plans.get(planId) };
    }),
    activatePlan: mock.fn(async ({ planId, expectedActivePlanId }) => {
      if (control.activePlanId !== expectedActivePlanId) {
        throw new AppError('changed', 409, null, 'ACTIVE_PLAN_CHANGED');
      }
      for (const plan of plans.values()) {
        if (plan.id === planId) continue;
        if (plan.status === 'ACTIVE' || plan.status === 'SAVED') {
          Object.assign(plan, { status: 'SUPERSEDED', replacedByPlanId: planId });
        }
      }
      plans.get(planId).status = 'ACTIVE';
      control.activePlanId = planId;
      return { ...plans.get(planId) };
    }),
  };

  const invalidateCache = mock.fn(async () => {});
  let overrideId = 0;
  const service = createPlanAmendmentService({
    generateRevision,
    preparationPlanService,
    loadKitchenDocument: mock.fn(async () => structuredClone(kitchen)),
    planRepository,
    controlRepository,
    amendmentRepository,
    kitchenRepository,
    orderRepository,
    listExecutions,
    invalidateCache,
    clock: { now: () => NOW },
    newOverrideId: () => `avail-new-${++overrideId}`,
    logger: { error: mock.fn() },
  });

  return {
    service,
    plans,
    control,
    kitchen,
    amendments,
    generateRevision,
    preparationPlanService,
    kitchenRepository,
    amendmentRepository,
    invalidateCache,
  };
}

const create = (service, overrides = {}) =>
  service.createAmendment({
    expectedActivePlanId: ACTIVE,
    reason: '  Oven 2 broke down  ',
    horizonSeconds: 1800,
    algorithm: { name: 'baseline', parameters: {} },
    availabilityChanges: [change()],
    userId: MANAGER,
    idempotencyKey: KEY,
    correlationId: 'corr-1',
    ...overrides,
  });

const confirm = (service, amendmentId, overrides = {}) =>
  service.confirmAmendment({
    amendmentId,
    expectedActivePlanId: ACTIVE,
    userId: MANAGER,
    idempotencyKey: OTHER_KEY,
    ...overrides,
  });

async function rejects(promise, status, code) {
  await assert.rejects(promise, (err) => {
    assert.ok(err instanceof AppError, err.message);
    assert.equal(err.status, status);
    assert.equal(err.code, code);
    return true;
  });
}

test('BCK15 service: the preview stores the revision, the changes and the old/new values', async () => {
  const ctx = setup({ statuses: { p1: 'QUEUED', p2: 'QUEUED' } });

  const { amendment, created } = await create(ctx.service);

  assert.equal(created, true);
  assert.equal(amendment.status, 'PENDING');
  assert.equal(amendment.reason, 'Oven 2 broke down');
  assert.equal(amendment.baseActivePlanId, ACTIVE);
  assert.equal(amendment.kitchenConfigurationId, KITCHEN);
  assert.deepEqual(amendment.availabilityChanges, [
    {
      id: 'avail-new-1',
      resourceId: 'oven-2',
      available: false,
      effectiveCapacity: 0,
      reason: 'Oven 2 broke down',
      startAt: later(60),
      endAt: later(900),
      recordedBy: MANAGER,
      recordedAt: NOW.toISOString(),
      correlationId: 'corr-1',
    },
  ]);
  // The revision is calculated with the changes, but the kitchen is not changed.
  const { kitchenDocument } = ctx.generateRevision.mock.calls[0].arguments[0];
  assert.deepEqual(
    kitchenDocument.content.resourceAvailabilityOverrides.map((o) => o.id),
    ['avail-old', 'avail-new-1'],
  );
  assert.equal(ctx.kitchen.content.resourceAvailabilityOverrides.length, 1);
  assert.equal(ctx.kitchenRepository.appendAvailabilityOverrides.mock.callCount(), 0);
  assert.deepEqual(amendment.comparison.summary, {
    added: 1,
    changed: 1,
    unchanged: 1,
    kept: 0,
    removed: 0,
  });
  assert.deepEqual(
    amendment.wouldSupersede.map((p) => [p.id, p.reason]),
    [
      [ACTIVE, 'replaced_active'],
      [SAVED, 'older_saved'],
    ],
  );
  assert.deepEqual(amendment.supersedesAtPreview, amendment.wouldSupersede);
  assert.equal(amendment.confirmable, true);
  assert.equal('creationRequest' in amendment, false);
});

test('BCK15 service: a retry with the same key returns the same amendment without recalculating', async () => {
  const ctx = setup();

  const first = await create(ctx.service);
  const retry = await create(ctx.service);

  assert.equal(retry.created, false);
  assert.equal(retry.amendment.id, first.amendment.id);
  assert.equal(ctx.generateRevision.mock.callCount(), 1);
});

test('BCK15 service: the same key with another body or user is 409 IDEMPOTENCY_KEY_REUSED', async () => {
  const ctx = setup();
  await create(ctx.service);

  await rejects(create(ctx.service, { reason: 'Other' }), 409, 'IDEMPOTENCY_KEY_REUSED');
  await rejects(create(ctx.service, { userId: OTHER_MANAGER }), 409, 'IDEMPOTENCY_KEY_REUSED');
});

test('BCK15 service: a preview against another Active plan is refused before calculating', async () => {
  const ctx = setup();

  await rejects(create(ctx.service, { expectedActivePlanId: null }), 409, 'ACTIVE_PLAN_CHANGED');
  assert.equal(ctx.generateRevision.mock.callCount(), 0);
});

test('BCK15 service: invalid changes are 400 with the BCK13 rules and past intervals', async () => {
  const ctx = setup();

  await assert.rejects(
    create(ctx.service, {
      availabilityChanges: [
        change({ resourceId: 'oven-9' }),
        change({ startAt: later(-600), endAt: later(-60) }),
        change({ available: true, effectiveCapacity: 9 }),
      ],
    }),
    (err) => {
      assert.equal(err.status, 400);
      assert.equal(err.code, 'VALIDATION_ERROR');
      assert.ok(err.details.some((d) => d.includes('/availabilityChanges/0/resourceId')));
      assert.ok(
        err.details.some((d) => d.includes('/availabilityChanges/1/endAt must be in the future')),
      );
      assert.ok(err.details.some((d) => d.includes('/availabilityChanges/2/effectiveCapacity')));
      return true;
    },
  );
  await rejects(create(ctx.service, { reason: '   ' }), 400, 'VALIDATION_ERROR');
  assert.equal(ctx.generateRevision.mock.callCount(), 0);
});

test('BCK15 service: a change on a resource with work in progress is accepted and reported', async () => {
  const ctx = setup({ statuses: { p1: 'IN_PROGRESS', p2: 'QUEUED' } });

  const { amendment } = await create(ctx.service, {
    availabilityChanges: [change({ resourceId: 'oven-1', startAt: later(-60), endAt: later(60) })],
  });

  assert.equal(amendment.status, 'PENDING');
  assert.equal(ctx.generateRevision.mock.callCount(), 1);
  const [warning] = amendment.warnings;
  assert.equal(warning.code, 'started_work_on_changed_resource');
  assert.deepEqual(warning.pizzaIds, ['p1']);
  assert.deepEqual(
    warning.activities.map((a) => [a.pizzaId, a.stage, a.resourceId, a.changeId]),
    [['p1', 'cooking', 'oven-1', 'avail-new-1']],
  );
});

test('BCK17 service: an oven change reports the pizza that is really in that oven', async () => {
  const assembly = { employeeId: 'emp-1', startedAt: later(-90), endedAt: later(-40) };
  const cooking = { ovenId: 'oven-2', slot: 1, startedAt: later(-30), endedAt: null };
  const listExecutions = mock.fn(async () => new Map([['p1', { assembly, cooking }]]));
  const ctx = setup({ statuses: { p1: 'IN_PROGRESS', p2: 'QUEUED' }, listExecutions });

  const { amendment } = await create(ctx.service, {
    availabilityChanges: ['oven-1', 'oven-2'].map((resourceId) =>
      change({ resourceId, startAt: later(0), endAt: later(60) }),
    ),
  });

  assert.deepEqual(listExecutions.mock.calls[0].arguments, [['p1']]);
  assert.deepEqual(
    amendment.warnings[0].activities.map((a) => [a.pizzaId, a.stage, a.resourceId]),
    [['p1', 'cooking', 'oven-2']],
  );
});

test('BCK15 service: completed work on a changed resource is history and is not reported', async () => {
  const ctx = setup({ statuses: { p1: 'COMPLETED', p2: 'QUEUED' } });

  const { amendment } = await create(ctx.service, {
    availabilityChanges: [change({ resourceId: 'oven-1', startAt: later(-60), endAt: later(60) })],
  });

  assert.equal(
    amendment.warnings.some((w) => w.code === 'started_work_on_changed_resource'),
    false,
  );
});

test('BCK15 service: the preview keeps the old and the new state of each changed resource', async () => {
  const ctx = setup();

  const { amendment } = await create(ctx.service);

  assert.deepEqual(amendment.comparison.availability, [
    {
      changeId: 'avail-new-1',
      resourceId: 'oven-2',
      startAt: later(60),
      endAt: later(900),
      previous: { available: true, capacity: 4 },
      revision: { available: false, capacity: 0 },
    },
  ]);
});

test('BCK15 service: without an active kitchen configuration nothing is calculated', async () => {
  const ctx = setup();
  const service = createPlanAmendmentService({
    generateRevision: ctx.generateRevision,
    preparationPlanService: ctx.preparationPlanService,
    loadKitchenDocument: async () => null,
    planRepository: { findPlanById: async () => null, listPlans: async () => [] },
    controlRepository: { findControl: async () => ({ activePlanId: null }) },
    amendmentRepository: { findAmendmentByRequest: async () => null },
  });

  await rejects(
    create(service, { expectedActivePlanId: null }),
    409,
    'KITCHEN_CONFIGURATION_NOT_ACTIVE',
  );
});

test('BCK15 service: confirming records the changes, saves and activates the revision', async () => {
  const ctx = setup({ statuses: { p1: 'QUEUED', p2: 'QUEUED' } });
  const { amendment } = await create(ctx.service);

  const confirmed = await confirm(ctx.service, amendment.id);

  const [kitchenId, version, entries] =
    ctx.kitchenRepository.appendAvailabilityOverrides.mock.calls[0].arguments;
  assert.equal(kitchenId, KITCHEN);
  assert.equal(version, 7);
  assert.deepEqual(entries, amendment.availabilityChanges);
  assert.deepEqual(ctx.invalidateCache.mock.calls[0].arguments, ['ai-data']);
  assert.deepEqual(ctx.preparationPlanService.savePlan.mock.calls[0].arguments[0], {
    planId: amendment.revisionPlanId,
    userId: MANAGER,
    idempotencyKey: OTHER_KEY,
  });
  assert.deepEqual(ctx.preparationPlanService.activatePlan.mock.calls[0].arguments[0], {
    planId: amendment.revisionPlanId,
    expectedActivePlanId: ACTIVE,
    reason: 'Oven 2 broke down',
    userId: MANAGER,
    idempotencyKey: OTHER_KEY,
  });
  assert.equal(confirmed.status, 'CONFIRMED');
  assert.equal(confirmed.confirmedBy, MANAGER);
  assert.deepEqual(confirmed.confirmedAt, NOW);
  assert.deepEqual(confirmed.changesRecordedAt, NOW);
  assert.deepEqual([...confirmed.supersededPlanIds].sort(), [ACTIVE, SAVED]);
  assert.deepEqual(confirmed.wouldSupersede, []);
  assert.equal(confirmed.confirmable, false);
  assert.equal(ctx.control.activePlanId, amendment.revisionPlanId);
});

test('BCK15 service: a confirmation retry returns the confirmed amendment and records nothing twice', async () => {
  const ctx = setup();
  const { amendment } = await create(ctx.service);
  await confirm(ctx.service, amendment.id);

  const retry = await confirm(ctx.service, amendment.id);

  assert.equal(retry.status, 'CONFIRMED');
  assert.equal(ctx.kitchenRepository.appendAvailabilityOverrides.mock.callCount(), 1);
  assert.equal(ctx.preparationPlanService.activatePlan.mock.callCount(), 1);
  await rejects(
    confirm(ctx.service, amendment.id, { idempotencyKey: KEY }),
    409,
    'AMENDMENT_ALREADY_CONFIRMED',
  );
  await rejects(
    confirm(ctx.service, amendment.id, { userId: OTHER_MANAGER }),
    409,
    'IDEMPOTENCY_KEY_REUSED',
  );
});

test('BCK15 service: a confirmation against another Active plan changes nothing', async () => {
  const ctx = setup();
  const { amendment } = await create(ctx.service);

  await rejects(
    confirm(ctx.service, amendment.id, { expectedActivePlanId: SAVED }),
    409,
    'ACTIVE_PLAN_CHANGED',
  );
  ctx.control.activePlanId = SAVED; // another Manager activated a plan meanwhile
  await rejects(confirm(ctx.service, amendment.id), 409, 'ACTIVE_PLAN_CHANGED');

  assert.equal(ctx.kitchenRepository.appendAvailabilityOverrides.mock.callCount(), 0);
  assert.equal(ctx.preparationPlanService.activatePlan.mock.callCount(), 0);
});

test('BCK15 service: an expired or infeasible revision cannot be confirmed', async () => {
  const ctx = setup();
  const { amendment } = await create(ctx.service);
  const revision = ctx.plans.get(amendment.revisionPlanId);

  revision.planOrigin = new Date(NOW.getTime() - 1000);
  await rejects(confirm(ctx.service, amendment.id), 409, 'STALE_PLAN');

  revision.planOrigin = new Date(NOW.getTime() + 90_000);
  revision.feasible = false;
  await rejects(confirm(ctx.service, amendment.id), 422, 'PLAN_INFEASIBLE');

  revision.status = 'SUPERSEDED';
  await rejects(confirm(ctx.service, amendment.id), 409, 'INVALID_PLAN_TRANSITION');
  assert.equal(ctx.kitchenRepository.appendAvailabilityOverrides.mock.callCount(), 0);
});

test('BCK15 service: a pizza started since the preview refuses the confirmation and changes nothing', async () => {
  const statuses = { p1: 'QUEUED', p2: 'QUEUED' };
  const ctx = setup({ statuses });
  const { amendment } = await create(ctx.service, {
    availabilityChanges: [change({ resourceId: 'oven-1', startAt: later(-60), endAt: later(60) })],
  });

  statuses.p1 = 'IN_PROGRESS';

  await rejects(confirm(ctx.service, amendment.id), 409, 'AMENDMENT_STALE');
  assert.equal(ctx.kitchenRepository.appendAvailabilityOverrides.mock.callCount(), 0);
  assert.equal(ctx.preparationPlanService.savePlan.mock.callCount(), 0);
});

test('BCK15 service: a kitchen changed since the preview makes the amendment stale', async () => {
  const ctx = setup();
  const { amendment } = await create(ctx.service);
  ctx.kitchen.__v += 1; // another availability change was recorded

  await rejects(confirm(ctx.service, amendment.id), 409, 'AMENDMENT_STALE');
  assert.equal(ctx.preparationPlanService.savePlan.mock.callCount(), 0);
});

test('BCK15 service: a refusal after recording says so, and a retry does not record again', async () => {
  const ctx = setup();
  const { amendment } = await create(ctx.service);
  ctx.preparationPlanService.activatePlan.mock.mockImplementationOnce(async () => {
    throw new AppError(
      'Some pizzas are no longer waiting.',
      409,
      { reason: 'pizzas_not_waiting' },
      'STALE_PLAN',
    );
  });

  await assert.rejects(confirm(ctx.service, amendment.id), (err) => {
    assert.equal(err.code, 'STALE_PLAN');
    assert.deepEqual(err.details, { reason: 'pizzas_not_waiting', changesRecorded: true });
    return true;
  });
  assert.equal(ctx.amendments.get(amendment.id).status, 'PENDING');

  const retried = await confirm(ctx.service, amendment.id);
  assert.equal(retried.status, 'CONFIRMED');
  assert.equal(ctx.kitchenRepository.appendAvailabilityOverrides.mock.callCount(), 1);
});

test('BCK15 service: a regeneration without changes never touches the kitchen', async () => {
  const ctx = setup({ activePlanId: null });
  const { amendment } = await create(ctx.service, {
    expectedActivePlanId: null,
    availabilityChanges: [],
  });

  assert.equal(amendment.comparison.objective.previous, null);
  assert.deepEqual(
    amendment.wouldSupersede.map((p) => p.id),
    [SAVED],
  );

  const confirmed = await confirm(ctx.service, amendment.id, { expectedActivePlanId: null });

  assert.equal(confirmed.status, 'CONFIRMED');
  assert.equal(ctx.kitchenRepository.appendAvailabilityOverrides.mock.callCount(), 0);
  assert.equal(confirmed.changesRecordedAt, null);
  assert.deepEqual(confirmed.supersededPlanIds, [SAVED]);
});

test('BCK15 service: an unknown amendment is 404 and the confirmation needs expectedActivePlanId', async () => {
  const ctx = setup();

  await rejects(ctx.service.getAmendment(id(999)), 404, 'AMENDMENT_NOT_FOUND');
  await rejects(confirm(ctx.service, id(999)), 404, 'AMENDMENT_NOT_FOUND');
  await rejects(
    confirm(ctx.service, id(999), { expectedActivePlanId: undefined }),
    400,
    'VALIDATION_ERROR',
  );
});
