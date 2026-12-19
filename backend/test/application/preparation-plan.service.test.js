import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { AppError } from '../../src/application/app-error.js';
import {
  MAX_ACTIVATION_REASON_LENGTH,
  createPreparationPlanService,
  withValidity,
} from '../../src/application/preparation-plan/preparation-plan.service.js';

const MANAGER = '6750a1b2c3d4e5f6a7b8c9ff';
const OTHER_MANAGER = '6750a1b2c3d4e5f6a7b8c9fe';
const SNAPSHOT_AT = new Date('2026-12-06T12:00:00Z');
const ORIGIN = new Date('2026-12-06T12:01:30Z');
const NOW = new Date('2026-12-06T12:01:00Z');

const id = (n) => `6750a1b2c3d4e5f6a7b8c${String(n).padStart(3, '0')}`;

/** In-memory repositories with the same conditional behaviour as the MongoDB ones. */
function fakeRepositories() {
  const plans = new Map();
  const control = {
    activePlanId: null,
    previousPlanId: null,
    activatedAt: null,
    activatedBy: null,
    activationRequest: null,
  };
  let lastVersion = 0;
  const stored = (request, userId) => (request ? { ...request, userId } : undefined);
  const withRequest = (field, request, userId) =>
    request ? { [field]: stored(request, userId) } : {};

  const conditional = (planId, from, changes) => {
    const plan = plans.get(planId);
    if (!plan || plan.status !== from) return null;
    Object.assign(plan, changes);
    return { ...plan };
  };

  const planRepository = {
    findPlanById: mock.fn(async (planId) => (plans.has(planId) ? { ...plans.get(planId) } : null)),
    listPlans: mock.fn(async ({ status, expired, now } = {}) =>
      [...plans.values()]
        .filter((plan) => !status || plan.status === status)
        .filter((plan) => expired === undefined || plan.planOrigin <= now === expired)
        .map((plan) => ({ ...plan })),
    ),
    findPlanByRequest: mock.fn(async (operation, key) => {
      const plan = [...plans.values()].find((p) => p[operation]?.key === key);
      return plan ? { ...plan } : null;
    }),
    savePlan: mock.fn(async ({ planId, savedBy, at, request = null }) => {
      const plan = plans.get(planId);
      if (!plan || plan.status !== 'PROPOSED' || plan.planOrigin <= at) return null;
      if (request && [...plans.values()].some((p) => p.saveRequest?.key === request.key)) {
        throw Object.assign(new Error('E11000'), {
          code: 11000,
          keyPattern: { 'saveRequest.key': 1 },
        });
      }
      lastVersion += 1;
      return conditional(planId, 'PROPOSED', {
        status: 'SAVED',
        planVersion: lastVersion,
        savedAt: at,
        savedBy,
        ...withRequest('saveRequest', request, savedBy),
      });
    }),
    markActive: mock.fn(async ({ planId, activatedBy, at, reason = null, request = null }) =>
      conditional(planId, 'SAVED', {
        status: 'ACTIVE',
        activatedAt: at,
        activatedBy: activatedBy ?? null,
        activationReason: reason,
        ...withRequest('activationRequest', request, activatedBy),
      }),
    ),
    markSuperseded: mock.fn(async ({ planId, from, supersededBy, at, replacedByPlanId = null }) =>
      conditional(planId, from, {
        status: 'SUPERSEDED',
        supersededAt: at,
        supersededBy: supersededBy ?? null,
        replacedByPlanId,
      }),
    ),
  };

  const controlRepository = {
    findControl: mock.fn(async () => ({ ...control })),
    replaceActivePlan: mock.fn(
      async ({ expectedActivePlanId, planId, activatedBy, at, request = null }) => {
        if (control.activePlanId !== expectedActivePlanId) return false;
        Object.assign(control, {
          activePlanId: planId,
          previousPlanId: expectedActivePlanId,
          activatedAt: at,
          activatedBy,
          activationRequest: stored(request, activatedBy) ?? null,
        });
        return true;
      },
    ),
  };

  const addPlan = (n, overrides = {}) => {
    const plan = {
      id: id(n),
      status: 'PROPOSED',
      generationMode: 'MANUAL',
      simulated: false,
      feasible: true,
      snapshotAt: SNAPSHOT_AT,
      planOrigin: ORIGIN,
      planVersion: null,
      savedAt: null,
      ...overrides,
    };
    plans.set(plan.id, plan);
    return plan;
  };

  return { planRepository, controlRepository, plans, control, addPlan };
}

function setup({ now = NOW, activationChecks } = {}) {
  const repos = fakeRepositories();
  const logger = { warn: mock.fn(), error: mock.fn() };
  const clock = { now: mock.fn(() => now) };
  const service = createPreparationPlanService({
    planRepository: repos.planRepository,
    controlRepository: repos.controlRepository,
    clock,
    logger,
    ...(activationChecks ? { activationChecks } : {}),
  });
  return { ...repos, service, logger, clock };
}

const rejectsWith = (status, code) => (err) => {
  assert.ok(err instanceof AppError, err?.stack);
  assert.equal(err.status, status);
  assert.equal(err.code, code);
  return true;
};

const activation = (planId, expectedActivePlanId, overrides = {}) => ({
  planId,
  expectedActivePlanId,
  reason: 'Lunch rush',
  userId: MANAGER,
  ...overrides,
});

test('BCK14: validUntil equals the plan origin and expired uses the given time', () => {
  const plan = { id: id(1), planOrigin: ORIGIN };

  assert.deepEqual(withValidity(plan, NOW), { ...plan, validUntil: ORIGIN, expired: false });
  assert.equal(withValidity(plan, ORIGIN).expired, true);
});

test('BCK14: a plan is read with its validity, and an unknown plan is 404 PLAN_NOT_FOUND', async () => {
  const { service, addPlan } = setup();
  addPlan(1);

  const plan = await service.getPlan(id(1));
  assert.equal(plan.validUntil, ORIGIN);
  assert.equal(plan.expired, false);

  await assert.rejects(service.getPlan(id(9)), rejectsWith(404, 'PLAN_NOT_FOUND'));
});

test('BCK14: the list passes the filters with the back end clock', async () => {
  const { service, addPlan, planRepository } = setup();
  addPlan(1);
  addPlan(2, { planOrigin: new Date('2026-12-06T12:00:30Z') });

  const valid = await service.listPlans({ status: 'PROPOSED', expired: false });

  assert.deepEqual(
    valid.map((plan) => plan.id),
    [id(1)],
  );
  assert.deepEqual(planRepository.listPlans.mock.calls[0].arguments[0], {
    status: 'PROPOSED',
    expired: false,
    now: NOW,
  });
  assert.equal((await service.listPlans())[1].expired, true);
});

test('BCK14: a Manager saves a valid PROPOSED plan', async () => {
  const { service, addPlan } = setup();
  addPlan(1);

  const saved = await service.savePlan({ planId: id(1), userId: MANAGER });

  assert.equal(saved.status, 'SAVED');
  assert.equal(saved.planVersion, 1);
  assert.equal(saved.savedBy, MANAGER);
  assert.deepEqual(saved.savedAt, NOW);
  assert.equal(saved.expired, false);
});

test('BCK14: saving maps each rule to its HTTP error', async () => {
  const { service, addPlan } = setup();
  addPlan(1, { status: 'SAVED' });
  addPlan(2, { simulated: true });
  addPlan(3, { feasible: false });
  addPlan(4, { planOrigin: NOW });

  const save = (n) => service.savePlan({ planId: id(n), userId: MANAGER });
  await assert.rejects(save(1), rejectsWith(409, 'INVALID_PLAN_TRANSITION'));
  await assert.rejects(save(2), rejectsWith(422, 'SIMULATED_PLAN'));
  await assert.rejects(save(3), rejectsWith(422, 'PLAN_INFEASIBLE'));
  await assert.rejects(save(4), rejectsWith(409, 'STALE_PLAN'));
  await assert.rejects(save(9), rejectsWith(404, 'PLAN_NOT_FOUND'));
});

test('BCK14: a plan saved or expired by another request at the same time is refused', async () => {
  const { service, addPlan, planRepository, plans, clock } = setup();
  addPlan(1);
  addPlan(2);
  addPlan(3);

  // Another Manager saved plan 1 between the check and the update.
  planRepository.savePlan.mock.mockImplementationOnce(async () => {
    Object.assign(plans.get(id(1)), { status: 'SAVED' });
    return null;
  });
  await assert.rejects(
    service.savePlan({ planId: id(1), userId: MANAGER }),
    rejectsWith(409, 'INVALID_PLAN_TRANSITION'),
  );

  // Plan 2 expired between the check and the update.
  planRepository.savePlan.mock.mockImplementationOnce(async () => null);
  // The first check runs before the plan expires, the second one after.
  clock.now.mock.mockImplementationOnce(() => ORIGIN, clock.now.mock.callCount() + 1);
  await assert.rejects(
    service.savePlan({ planId: id(2), userId: MANAGER }),
    rejectsWith(409, 'STALE_PLAN'),
  );

  // The update was refused, but the plan still looks savable: report a conflict.
  planRepository.savePlan.mock.mockImplementationOnce(async () => null);
  await assert.rejects(
    service.savePlan({ planId: id(3), userId: MANAGER }),
    rejectsWith(409, 'INVALID_PLAN_TRANSITION'),
  );
});

test('BCK14: the first activation needs no Active plan and keeps the reason', async () => {
  const { service, addPlan, control, controlRepository, planRepository } = setup();
  addPlan(1, { status: 'SAVED', savedAt: NOW });

  const active = await service.activatePlan(activation(id(1), null, { reason: '  Lunch rush ' }));

  assert.equal(active.status, 'ACTIVE');
  assert.equal(active.activationReason, 'Lunch rush');
  assert.equal(active.activatedBy, MANAGER);
  assert.equal(await service.getActivePlanId(), id(1));
  // The control document records who activated the plan, and only what it defines.
  assert.deepEqual(controlRepository.replaceActivePlan.mock.calls[0].arguments[0], {
    expectedActivePlanId: null,
    planId: id(1),
    activatedBy: MANAGER,
    at: NOW,
    request: null,
  });
  assert.equal(control.activatedBy, MANAGER);
  // Without an Active plan there is nothing else to read.
  assert.deepEqual(
    planRepository.findPlanById.mock.calls.map((call) => call.arguments[0]),
    [id(1)],
  );
});

test('BCK14: activating a replacement supersedes the Active plan and the other saved plans', async () => {
  const { service, addPlan, plans } = setup();
  addPlan(1, { status: 'SAVED', savedAt: NOW });
  await service.activatePlan(activation(id(1), null));
  addPlan(2, { status: 'SAVED', savedAt: NOW });
  addPlan(3, { status: 'SAVED', savedAt: NOW });
  addPlan(4, { status: 'SAVED', savedAt: new Date('2026-12-06T12:01:10Z') }); // saved later
  addPlan(5); // PROPOSED plans are not touched

  await service.activatePlan(activation(id(2), id(1), { userId: OTHER_MANAGER }));

  assert.equal(plans.get(id(2)).status, 'ACTIVE');
  assert.deepEqual(
    [1, 3].map((n) => [plans.get(id(n)).status, plans.get(id(n)).replacedByPlanId]),
    [
      ['SUPERSEDED', id(2)],
      ['SUPERSEDED', id(2)],
    ],
  );
  assert.equal(plans.get(id(1)).supersededBy, OTHER_MANAGER);
  assert.equal(plans.get(id(4)).status, 'SAVED');
  assert.equal(plans.get(id(5)).status, 'PROPOSED');
});

test('BCK14: activation checks the plan rules before anything changes', async () => {
  const { service, addPlan, controlRepository } = setup();
  addPlan(1);
  addPlan(2, { status: 'SAVED', planOrigin: NOW });
  addPlan(3, { status: 'SAVED', simulated: true });

  await assert.rejects(
    service.activatePlan(activation(id(1), null)),
    rejectsWith(409, 'INVALID_PLAN_TRANSITION'),
  );
  await assert.rejects(
    service.activatePlan(activation(id(2), null)),
    rejectsWith(409, 'STALE_PLAN'),
  );
  await assert.rejects(
    service.activatePlan(activation(id(3), null)),
    rejectsWith(422, 'SIMULATED_PLAN'),
  );
  await assert.rejects(
    service.activatePlan(activation(id(9), null)),
    rejectsWith(404, 'PLAN_NOT_FOUND'),
  );
  assert.equal(controlRepository.replaceActivePlan.mock.callCount(), 0);
});

test('BCK14: activation requires the expected Active plan and a reason', async () => {
  const { service, addPlan, planRepository } = setup();
  addPlan(1, { status: 'SAVED' });

  for (const [overrides, field] of [
    [{ expectedActivePlanId: undefined }, 'expectedActivePlanId'],
    [{ reason: undefined }, 'reason'],
    [{ reason: '   ' }, 'reason'],
    [{ reason: 42 }, 'reason'],
    [{ reason: 'x'.repeat(MAX_ACTIVATION_REASON_LENGTH + 1) }, 'reason'],
  ]) {
    await assert.rejects(
      service.activatePlan({ ...activation(id(1), null), ...overrides }),
      (err) => rejectsWith(400, 'VALIDATION_ERROR')(err) && err.details[0].field === field,
    );
  }
  assert.equal(planRepository.findPlanById.mock.callCount(), 0);
  // null is valid: it means the kitchen has no Active plan yet.
  await assert.rejects(
    service.activatePlan({ ...activation(id(1), null), expectedActivePlanId: undefined }),
    (err) => err.details[0].message === 'expectedActivePlanId is required (it can be null).',
  );
  await service.activatePlan(activation(id(1), null, { reason: 'x'.repeat(500) }));
});

test('BCK14: a Manager who reviewed another Active plan gets 409 ACTIVE_PLAN_CHANGED', async () => {
  const { service, addPlan, plans, controlRepository } = setup();
  addPlan(1, { status: 'SAVED', savedAt: NOW });
  await service.activatePlan(activation(id(1), null));
  addPlan(2, { status: 'SAVED', savedAt: NOW });

  await assert.rejects(
    service.activatePlan(activation(id(2), null)),
    rejectsWith(409, 'ACTIVE_PLAN_CHANGED'),
  );
  await assert.rejects(
    service.activatePlan(activation(id(2), id(9))),
    rejectsWith(409, 'ACTIVE_PLAN_CHANGED'),
  );
  assert.equal(plans.get(id(2)).status, 'SAVED');
  assert.equal(controlRepository.replaceActivePlan.mock.callCount(), 1);
});

test('BCK14: a concurrent activation that wins first gives 409 and changes nothing', async () => {
  const { service, addPlan, plans, controlRepository } = setup();
  addPlan(1, { status: 'SAVED', savedAt: NOW });
  controlRepository.replaceActivePlan.mock.mockImplementationOnce(async () => false);

  await assert.rejects(
    service.activatePlan(activation(id(1), null)),
    rejectsWith(409, 'ACTIVE_PLAN_CHANGED'),
  );
  assert.equal(plans.get(id(1)).status, 'SAVED');
});

test('BCK14: the checks of other user stories receive both plans and can refuse', async () => {
  const refusal = new AppError('Lost work.', 409, null, 'PLAN_ALLOCATION_CONFLICT');
  const activationChecks = mock.fn(async ({ plan }) => {
    if (plan.id === id(2)) throw refusal;
  });
  const { service, addPlan, control } = setup({ activationChecks });
  addPlan(1, { status: 'SAVED', savedAt: NOW });
  await service.activatePlan(activation(id(1), null));
  addPlan(2, { status: 'SAVED', savedAt: NOW });

  await assert.rejects(service.activatePlan(activation(id(2), id(1))), refusal);

  const [first, second] = activationChecks.mock.calls.map((call) => call.arguments[0]);
  assert.equal(first.activePlan, null);
  assert.equal(second.plan.id, id(2));
  assert.equal(second.activePlan.id, id(1));
  assert.deepEqual(second.now, NOW);
  assert.equal(control.activePlanId, id(1));
});

test('BCK14: once the control document changed, failures of the plan updates are only logged', async () => {
  const { service, addPlan, planRepository, logger, control } = setup();
  addPlan(1, { status: 'SAVED', savedAt: NOW });
  planRepository.markActive.mock.mockImplementationOnce(async () => {
    throw new Error('Database offline');
  });
  planRepository.listPlans.mock.mockImplementationOnce(async () => {
    throw new Error('Database offline');
  });

  const active = await service.activatePlan(activation(id(1), null));

  assert.equal(active.status, 'ACTIVE');
  assert.equal(active.activationReason, 'Lunch rush');
  assert.equal(control.activePlanId, id(1));
  assert.equal(logger.error.mock.callCount(), 2);
  assert.equal(
    logger.error.mock.calls[0].arguments[0],
    `Preparation plan activation: could not mark the plan ${id(1)} as ACTIVE.`,
  );
});

test('BCK14: a failure to supersede the replaced plan names that plan in the log', async () => {
  const { service, addPlan, planRepository, logger } = setup();
  addPlan(1, { status: 'SAVED', savedAt: NOW });
  await service.activatePlan(activation(id(1), null));
  addPlan(2, { status: 'SAVED', savedAt: NOW });
  planRepository.markSuperseded.mock.mockImplementationOnce(async () => {
    throw new Error('Database offline');
  });

  await service.activatePlan(activation(id(2), id(1)));

  assert.equal(
    logger.error.mock.calls[0].arguments[0],
    `Preparation plan activation: could not supersede the plan ${id(1)}.`,
  );
});

test('BCK14: a replaced plan whose own activation did not finish is superseded from SAVED', async () => {
  const { service, addPlan, plans, control } = setup();
  addPlan(1, { status: 'SAVED', savedAt: NOW });
  addPlan(2, { status: 'SAVED', savedAt: NOW });
  Object.assign(control, { activePlanId: id(1) }); // plan 1 is Active but still stored as SAVED

  await service.activatePlan(activation(id(2), id(1)));

  assert.equal(plans.get(id(1)).status, 'SUPERSEDED');
  assert.equal(plans.get(id(2)).status, 'ACTIVE');
});

test('BCK14: at start-up, the stored states follow the control document', async () => {
  const { service, addPlan, plans, control, logger } = setup();
  const activatedAt = new Date('2026-12-06T12:01:05Z');
  addPlan(1, { status: 'ACTIVE' });
  addPlan(2, { status: 'SAVED', savedAt: NOW });
  addPlan(3, { status: 'SAVED', savedAt: NOW });
  addPlan(4, { status: 'SAVED', savedAt: new Date('2026-12-06T12:01:20Z') });
  Object.assign(control, { activePlanId: id(2), activatedAt, activatedBy: MANAGER });

  assert.deepEqual(await service.reconcileWithControl(), { activated: 1, superseded: 2 });

  assert.equal(plans.get(id(2)).status, 'ACTIVE');
  assert.deepEqual(plans.get(id(2)).activatedAt, activatedAt);
  assert.equal(plans.get(id(1)).status, 'SUPERSEDED');
  assert.equal(plans.get(id(1)).replacedByPlanId, id(2));
  assert.equal(plans.get(id(3)).status, 'SUPERSEDED');
  assert.equal(plans.get(id(4)).status, 'SAVED');
  assert.equal(logger.warn.mock.callCount(), 1);

  // Running it again changes nothing.
  assert.deepEqual(await service.reconcileWithControl(), { activated: 0, superseded: 0 });
  assert.equal(logger.warn.mock.callCount(), 1);
});

test('BCK14: start-up without an Active plan, or with an inconsistent one, changes nothing', async () => {
  const { service, addPlan, control, logger, planRepository } = setup();
  assert.deepEqual(await service.reconcileWithControl(), { activated: 0, superseded: 0 });

  Object.assign(control, { activePlanId: id(9) });
  assert.deepEqual(await service.reconcileWithControl(), { activated: 0, superseded: 0 });
  assert.match(logger.error.mock.calls[0].arguments[0], /does not exist/);

  addPlan(1, { status: 'SUPERSEDED' });
  Object.assign(control, { activePlanId: id(1) });
  await service.reconcileWithControl();
  assert.match(logger.error.mock.calls[1].arguments[0], /is stored as SUPERSEDED/);
  assert.equal(planRepository.markActive.mock.callCount(), 0);
});

test('BCK14: errors that are not plan rules are not turned into API errors', async () => {
  const { service, addPlan } = setup();
  addPlan(1, { status: 'SAVED', planOrigin: undefined });

  await assert.rejects(service.activatePlan(activation(id(1), null)), TypeError);
});

const KEY = '0b7a5f3e-2c1d-4e8f-9a6b-123456789abc';

test('BCK14: a retried save with the same key returns the saved plan', async () => {
  const { service, addPlan, planRepository } = setup();
  addPlan(1);
  const save = () => service.savePlan({ planId: id(1), userId: MANAGER, idempotencyKey: KEY });

  const first = await save();
  const retry = await save();

  assert.equal(first.status, 'SAVED');
  assert.equal(retry.id, id(1));
  assert.equal(retry.planVersion, first.planVersion);
  assert.equal(planRepository.savePlan.mock.callCount(), 1);
  assert.deepEqual(planRepository.findPlanByRequest.mock.calls[0].arguments, ['saveRequest', KEY]);
});

test('BCK14: a save key reused by another user or for another plan is 409 IDEMPOTENCY_KEY_REUSED', async () => {
  const { service, addPlan, plans } = setup();
  addPlan(1);
  addPlan(2);
  await service.savePlan({ planId: id(1), userId: MANAGER, idempotencyKey: KEY });

  await assert.rejects(
    service.savePlan({ planId: id(2), userId: MANAGER, idempotencyKey: KEY }),
    rejectsWith(409, 'IDEMPOTENCY_KEY_REUSED'),
  );
  await assert.rejects(
    service.savePlan({ planId: id(1), userId: OTHER_MANAGER, idempotencyKey: KEY }),
    rejectsWith(409, 'IDEMPOTENCY_KEY_REUSED'),
  );
  assert.equal(plans.get(id(2)).status, 'PROPOSED');
});

test('BCK14: simultaneous saves with the same key end with the same result', async () => {
  const { service, addPlan, planRepository } = setup();
  addPlan(1);
  addPlan(2);
  // A retry of plan 1 stored the key between this request's lookup and its update.
  planRepository.findPlanByRequest.mock.mockImplementationOnce(async () => null);
  await service.savePlan({ planId: id(1), userId: MANAGER, idempotencyKey: KEY });
  planRepository.findPlanByRequest.mock.mockImplementationOnce(async () => null);

  const retry = await service.savePlan({ planId: id(1), userId: MANAGER, idempotencyKey: KEY });
  assert.equal(retry.status, 'SAVED');

  // The same key used at the same time to save another plan.
  planRepository.findPlanByRequest.mock.mockImplementationOnce(async () => null);
  await assert.rejects(
    service.savePlan({ planId: id(2), userId: MANAGER, idempotencyKey: KEY }),
    rejectsWith(409, 'IDEMPOTENCY_KEY_REUSED'),
  );
});

test('BCK14: a duplicate key error without an earlier plan is not hidden', async () => {
  const { service, addPlan, planRepository } = setup();
  addPlan(1);
  const duplicate = Object.assign(new Error('E11000'), {
    code: 11000,
    keyPattern: { 'saveRequest.key': 1 },
  });
  planRepository.savePlan.mock.mockImplementationOnce(async () => {
    throw duplicate;
  });

  await assert.rejects(
    service.savePlan({ planId: id(1), userId: MANAGER, idempotencyKey: KEY }),
    duplicate,
  );
  const offline = new Error('Database offline');
  planRepository.savePlan.mock.mockImplementationOnce(async () => {
    throw offline;
  });
  await assert.rejects(
    service.savePlan({ planId: id(1), userId: MANAGER, idempotencyKey: KEY }),
    offline,
  );
});

test('BCK14: a retried activation with the same key returns the Active plan', async () => {
  const { service, addPlan, control, controlRepository } = setup();
  addPlan(1, { status: 'SAVED', savedAt: NOW });
  const activate = () => service.activatePlan(activation(id(1), null, { idempotencyKey: KEY }));

  await activate();
  const retry = await activate();

  assert.equal(retry.status, 'ACTIVE');
  assert.deepEqual(retry.activationRequest.key, KEY);
  assert.equal(controlRepository.replaceActivePlan.mock.callCount(), 1);
  assert.deepEqual(control.activationRequest.key, KEY);
});

test('BCK14: an activation key reused with another body or by another user is refused', async () => {
  const { service, addPlan } = setup();
  addPlan(1, { status: 'SAVED', savedAt: NOW });
  await service.activatePlan(activation(id(1), null, { idempotencyKey: KEY }));

  for (const overrides of [
    { reason: 'Another reason' },
    { userId: OTHER_MANAGER },
    { planId: id(2) },
  ]) {
    await assert.rejects(
      service.activatePlan({ ...activation(id(1), null, { idempotencyKey: KEY }), ...overrides }),
      rejectsWith(409, 'IDEMPOTENCY_KEY_REUSED'),
    );
  }
});

test('BCK14: a retry completes an activation that stopped after the control document changed', async () => {
  const { service, addPlan, plans, planRepository, clock } = setup();
  addPlan(1, { status: 'SAVED', savedAt: NOW });
  await service.activatePlan(activation(id(1), null));
  addPlan(2, { status: 'SAVED', savedAt: NOW });
  addPlan(3, { status: 'SAVED', savedAt: NOW });
  // The process stopped after the control document changed: the plans did not follow.
  planRepository.markActive.mock.mockImplementationOnce(async () => {
    throw new Error('Process stopped');
  });
  planRepository.markSuperseded.mock.mockImplementationOnce(async () => {
    throw new Error('Process stopped');
  });
  planRepository.listPlans.mock.mockImplementationOnce(async () => {
    throw new Error('Process stopped');
  });
  const request = activation(id(2), id(1), { idempotencyKey: KEY });
  await service.activatePlan(request);
  assert.equal(plans.get(id(2)).status, 'SAVED');

  // The retry arrives after the plan expired: it is still answered with the activated plan.
  clock.now.mock.mockImplementation(() => ORIGIN);
  const retry = await service.activatePlan(request);

  assert.equal(retry.status, 'ACTIVE');
  assert.equal(plans.get(id(2)).status, 'ACTIVE');
  assert.equal(plans.get(id(2)).activationRequest.key, KEY);
  assert.deepEqual(plans.get(id(2)).activatedAt, NOW);
  assert.equal(plans.get(id(1)).status, 'SUPERSEDED');
  assert.equal(plans.get(id(3)).status, 'SUPERSEDED');
});

test('BCK14: start-up keeps the key of an interrupted activation with its plan', async () => {
  const { service, addPlan, control } = setup();
  addPlan(1, { status: 'SAVED', savedAt: NOW });
  Object.assign(control, {
    activePlanId: id(1),
    activatedAt: NOW,
    activatedBy: MANAGER,
    activationRequest: { key: KEY, userId: MANAGER, requestHash: 'h' },
  });

  await service.reconcileWithControl();

  const retry = await service
    .activatePlan(activation(id(1), null, { idempotencyKey: KEY }))
    .catch((err) => err);
  // The stored hash belongs to another body, so the key is refused, but the plan was found.
  assert.equal(retry.code, 'IDEMPOTENCY_KEY_REUSED');
});
