import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  ReplanOutcome,
  buildRevisedPlanEmail,
  createAvailabilityReplanService,
} from '../../src/application/preparation-plan/availability-replan.service.js';
import { recordAvailabilityChange } from '../../src/api/kitchen-configuration/kitchen-configuration.controller.js';

const ACTIVE_KITCHEN = { id: 'kc-1', isActive: true, content: {} };
const CHANGE = { id: 'avail-1', resourceId: 'oven-1', available: false, reason: 'maintenance' };

const silentLogger = { error: mock.fn(), warn: mock.fn() };

function setup({ activePlanId = 'plan-0', generatePlan, emails = ['m1@laprizza.test'] } = {}) {
  const plans = [];
  const generate =
    generatePlan ??
    mock.fn(async (params) => {
      const plan = { id: `plan-${plans.length + 1}`, feasible: true, params };
      plans.push(plan);
      return plan;
    });
  const emailService = { send: mock.fn(async () => ({ messageId: 'x' })) };
  const service = createAvailabilityReplanService({
    generatePlan: generate,
    listManagerEmails: mock.fn(async () => emails),
    emailService,
    controlRepository: { findControl: mock.fn(async () => ({ activePlanId })) },
    logger: silentLogger,
  });
  return { service, generate, emailService, plans };
}

test('AI08: a change of the active kitchen with an ACTIVE plan proposes a revised plan', async () => {
  const { service, generate, emailService } = setup();

  const outcome = await service.onAvailabilityChanged({
    kitchenConfiguration: ACTIVE_KITCHEN,
    change: CHANGE,
    correlationId: 'corr-1',
  });

  assert.equal(outcome, ReplanOutcome.PROPOSED);
  assert.equal(generate.mock.callCount(), 1);
  assert.deepEqual(generate.mock.calls[0].arguments[0], {
    generationMode: 'AUTOMATIC',
    correlationId: 'corr-1',
    replanReason: 'RESOURCE_AVAILABILITY',
  });
  // The Managers are told; the plan is only PROPOSED, they still review and activate it.
  assert.equal(emailService.send.mock.callCount(), 1);
  const [message] = emailService.send.mock.calls[0].arguments;
  assert.equal(message.to, 'm1@laprizza.test');
  assert.match(message.subject, /oven-1/);
  assert.match(message.text, /plan-1/);
});

test('AI08: nothing is proposed for an inactive configuration or without an ACTIVE plan', async () => {
  const inactive = setup();
  assert.equal(
    await inactive.service.onAvailabilityChanged({
      kitchenConfiguration: { ...ACTIVE_KITCHEN, isActive: false },
      change: CHANGE,
    }),
    ReplanOutcome.INACTIVE_CONFIGURATION,
  );
  assert.equal(inactive.generate.mock.callCount(), 0);

  const noPlan = setup({ activePlanId: null });
  assert.equal(
    await noPlan.service.onAvailabilityChanged({
      kitchenConfiguration: ACTIVE_KITCHEN,
      change: CHANGE,
    }),
    ReplanOutcome.NO_ACTIVE_PLAN,
  );
  assert.equal(noPlan.generate.mock.callCount(), 0);
});

test('AI08: changes recorded during a revision give one more revision, not one each', async () => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  let calls = 0;
  const generatePlan = mock.fn(async () => {
    calls += 1;
    if (calls === 1) await gate;
    return { id: `plan-${calls}`, feasible: true };
  });
  const { service } = setup({ generatePlan });

  const first = service.onAvailabilityChanged({
    kitchenConfiguration: ACTIVE_KITCHEN,
    change: CHANGE,
  });
  await new Promise((resolve) => setImmediate(resolve));
  const second = await service.onAvailabilityChanged({
    kitchenConfiguration: ACTIVE_KITCHEN,
    change: { ...CHANGE, id: 'avail-2' },
  });
  const third = await service.onAvailabilityChanged({
    kitchenConfiguration: ACTIVE_KITCHEN,
    change: { ...CHANGE, id: 'avail-3' },
  });
  assert.equal(second, ReplanOutcome.QUEUED);
  assert.equal(third, ReplanOutcome.QUEUED);

  release();
  assert.equal(await first, ReplanOutcome.PROPOSED);
  assert.equal(generatePlan.mock.callCount(), 2); // the running one, then one with the latest data
});

test('AI08: a failed calculation or e-mail is logged, never thrown', async () => {
  const failing = setup({
    generatePlan: mock.fn(async () => {
      throw new Error('AI service down');
    }),
  });
  assert.equal(
    await failing.service.onAvailabilityChanged({
      kitchenConfiguration: ACTIVE_KITCHEN,
      change: CHANGE,
    }),
    ReplanOutcome.FAILED,
  );
  assert.equal(failing.emailService.send.mock.callCount(), 0);

  const mailDown = setup();
  mailDown.emailService.send = mock.fn(async () => {
    throw new Error('SMTP down');
  });
  // Rebuilt with the failing e-mail service.
  const service = createAvailabilityReplanService({
    generatePlan: mailDown.generate,
    listManagerEmails: async () => ['m1@laprizza.test'],
    emailService: mailDown.emailService,
    controlRepository: { findControl: async () => ({ activePlanId: 'plan-0' }) },
    logger: silentLogger,
  });
  assert.equal(
    await service.onAvailabilityChanged({ kitchenConfiguration: ACTIVE_KITCHEN, change: CHANGE }),
    ReplanOutcome.PROPOSED,
  );
});

test('AI08: the e-mail says when the revised plan cannot be activated, with no customer data', () => {
  const ok = buildRevisedPlanEmail({ plan: { id: 'p-7', feasible: true }, change: CHANGE });
  assert.match(ok.text, /confirme-o/);
  const blocked = buildRevisedPlanEmail({ plan: { id: 'p-8', feasible: false }, change: CHANGE });
  assert.match(blocked.text, /não pode ser ativado/);
  assert.match(blocked.text, /cannot be activated/);
});

test('AI08: the BCK13 endpoint answers 201 first and then starts the revision, not awaited', async () => {
  // The real BCK13 service, with a repository in memory.
  const stored = {
    _id: 'kc-1',
    name: 'Kitchen',
    isActive: true,
    __v: 0,
    content: {
      operationalResources: [{ id: 'oven-1', type: 'OVEN', capacity: 2, availability: true }],
      resourceAvailabilityOverrides: [],
    },
  };
  const kitchenRepo = {
    findById: async () => stored,
    update: async (id, { content }) => ({ ...stored, content, __v: 1 }),
  };
  const order = [];
  const res = {
    status: mock.fn(function status(code) {
      order.push(`status ${code}`);
      return this;
    }),
    json: mock.fn(() => order.push('json')),
  };
  const onAvailabilityChanged = mock.fn(() => {
    order.push('replan');
    return new Promise(() => {}); // never settles: the request must not wait for it
  });
  const next = mock.fn();

  await recordAvailabilityChange(
    {
      params: { id: 'kc-1' },
      body: {
        resourceId: 'oven-1',
        available: false,
        reason: 'maintenance',
        effectiveAt: '2026-12-20T10:00:00.000Z',
      },
      user: { id: 'u1' },
      id: 'corr-9',
      headers: {},
    },
    res,
    next,
    kitchenRepo,
    onAvailabilityChanged,
  );

  assert.equal(next.mock.callCount(), 0);
  assert.deepEqual(order, ['status 201', 'json', 'replan']);
  const [params] = onAvailabilityChanged.mock.calls[0].arguments;
  assert.equal(params.kitchenConfiguration.isActive, true);
  assert.equal(params.change.resourceId, 'oven-1');
  assert.equal(params.change.available, false);
  assert.equal(params.correlationId, 'corr-9');
});
