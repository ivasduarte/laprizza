import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAN_ALLOCATION_CONFLICT,
  createActivationChecks,
} from '../../src/application/preparation-plan/activation-checks.js';

const kitchen = (overrides = {}) => ({
  id: 'kc-1',
  name: 'Kitchen',
  resourceConfigVersion: 3,
  operationalResources: [{ id: 'oven-1', type: 'OVEN', capacity: 2, availability: true }],
  preparationDefinitions: [],
  resourceAvailabilityOverrides: [],
  activeRuleVersion: { version: 2, sizeRules: [{ pizzaSizeId: 's-m' }] },
  ...overrides,
});

/** A plan with the given pizzas, for example 'o1-1' is a pizza of the order o1. */
const planOf = (pizzaIds, kitchenConfiguration = kitchen()) => ({
  input: {
    snapshot: {
      kitchenConfiguration,
      queue: {
        groups: [...new Set(pizzaIds.map((id) => id.split('-')[0]))].map((orderId) => ({
          id: `g-${orderId}`,
          orderId,
        })),
        pizzas: pizzaIds.map((id) => ({ id })),
      },
    },
  },
});

/** `states`: current status of each pizza; `cancelled`: orders that were cancelled. */
function setup({ states = {}, cancelled = [], current = kitchen() } = {}) {
  const orderRepository = {
    listWorkItemStates: mock.fn(async (orderIds) =>
      Object.entries(states)
        .map(([id, status]) => ({ id, status, orderId: id.split('-')[0] }))
        .filter(({ orderId }) => orderIds.includes(orderId))
        .map(({ id, status, orderId }) => ({
          id,
          status,
          orderStatus: cancelled.includes(orderId) ? 'CANCELLED' : 'CONFIRMED',
        })),
    ),
  };
  const checks = createActivationChecks({
    loadKitchenConfiguration: async () => current,
    orderRepository,
  });
  return { checks, orderRepository };
}

const isStale = (reason) => (err) =>
  err.status === 409 && err.code === 'STALE_PLAN' && err.details.reason === reason;

test('BCK14: a plan made with the current kitchen and waiting pizzas can be activated', async () => {
  const { checks, orderRepository } = setup({ states: { 'o1-1': 'QUEUED', 'o2-1': 'QUEUED' } });

  await checks({ plan: planOf(['o1-1', 'o2-1']), activePlan: null });
  await checks({ plan: planOf(['o1-1', 'o2-1']), activePlan: planOf(['o1-1']) });

  // Each order is asked for once, with the orders of both plans.
  assert.deepEqual(orderRepository.listWorkItemStates.mock.calls[1].arguments, [['o1', 'o2']]);
});

test('BCK14: a plan is stale when the kitchen, its availability or its rules changed', async () => {
  const changes = {
    'another kitchen': kitchen({ id: 'kc-2' }),
    'another resource version': kitchen({ resourceConfigVersion: 4 }),
    'a resource': kitchen({
      operationalResources: [{ id: 'oven-1', type: 'OVEN', capacity: 1, availability: true }],
    }),
    'the availability': kitchen({
      resourceAvailabilityOverrides: [{ id: 'ov-1', resourceId: 'oven-1', available: false }],
    }),
    'the timing rules': kitchen({ activeRuleVersion: { version: 3, sizeRules: [] } }),
    'no active kitchen': null,
  };
  for (const [name, current] of Object.entries(changes)) {
    const { checks, orderRepository } = setup({ states: { 'o1-1': 'QUEUED' }, current });
    await assert.rejects(
      checks({ plan: planOf(['o1-1']), activePlan: null }),
      isStale('kitchen_changed'),
      name,
    );
    assert.equal(orderRepository.listWorkItemStates.mock.callCount(), 0, name);
  }
});

test('BCK14: changes that do not affect the calculation keep the plan valid', async () => {
  const current = kitchen({ name: 'New name', preparationDefinitions: [{ id: 'prep-1' }] });
  const { checks } = setup({ states: { 'o1-1': 'QUEUED' }, current });
  await checks({ plan: planOf(['o1-1']), activePlan: null });
});

test('BCK14: the kitchen is compared as JSON: dates and missing fields are not changes', async () => {
  const override = { id: 'ov-1', resourceId: 'oven-1', available: true };
  const at = '2026-12-14T10:00:00.000Z';
  const current = kitchen({
    resourceAvailabilityOverrides: [{ ...override, recordedAt: new Date(at), endAt: undefined }],
  });
  const stored = kitchen({ resourceAvailabilityOverrides: [{ ...override, recordedAt: at }] });
  const { checks } = setup({ states: { 'o1-1': 'QUEUED' }, current });

  await checks({ plan: planOf(['o1-1'], stored), activePlan: null });
});

test('BCK14: a plan is stale when one of its pizzas is no longer waiting', async () => {
  const cases = [
    { states: { 'o1-1': 'QUEUED', 'o1-2': 'IN_PROGRESS' }, expected: ['o1-2'] },
    { states: { 'o1-1': 'COMPLETED', 'o1-2': 'QUEUED' }, expected: ['o1-1'] },
    { states: { 'o1-1': 'QUEUED' }, expected: ['o1-2'] }, // the pizza does not exist any more
    {
      states: { 'o1-1': 'QUEUED', 'o1-2': 'QUEUED' },
      cancelled: ['o1'],
      expected: ['o1-1', 'o1-2'],
    },
  ];
  for (const { expected, ...params } of cases) {
    const { checks } = setup(params);
    await assert.rejects(checks({ plan: planOf(['o1-1', 'o1-2']), activePlan: null }), (err) => {
      assert.ok(isStale('pizzas_not_waiting')(err));
      assert.deepEqual(err.details.pizzaIds, expected);
      return true;
    });
  }
});

test('BCK14: a plan cannot lose unfinished pizzas of the Active plan', async () => {
  const { checks } = setup({
    states: {
      'o1-1': 'IN_PROGRESS',
      'o1-2': 'QUEUED',
      'o1-3': 'COMPLETED',
      'o2-1': 'QUEUED',
    },
  });

  await assert.rejects(
    checks({ plan: planOf(['o2-1']), activePlan: planOf(['o1-1', 'o1-2', 'o1-3', 'o2-1']) }),
    (err) => {
      assert.equal(err.status, 409);
      assert.equal(err.code, PLAN_ALLOCATION_CONFLICT);
      assert.deepEqual(err.details, { pizzaIds: ['o1-1', 'o1-2'] });
      return true;
    },
  );
});

test('BCK14: finished, cancelled or removed pizzas of the Active plan do not block a new one', async () => {
  const { checks } = setup({
    states: { 'o1-1': 'COMPLETED', 'o2-1': 'QUEUED', 'o3-1': 'QUEUED' },
    cancelled: ['o2'],
  });

  await checks({ plan: planOf(['o3-1']), activePlan: planOf(['o1-1', 'o2-1', 'o9-1']) });
});

test('BCK14: errors while reading the current data stop the activation', async () => {
  const offline = new Error('Database offline');
  const { checks, orderRepository } = setup({ states: { 'o1-1': 'QUEUED' } });
  orderRepository.listWorkItemStates.mock.mockImplementation(async () => {
    throw offline;
  });
  await assert.rejects(
    checks({ plan: planOf(['o1-1']), activePlan: null }),
    (err) => err === offline,
  );
});

// ---------------------------------------------------------------------------------------------
// AI08: plans with started work (contract 1.1): the work must still be as the plan saw it
// ---------------------------------------------------------------------------------------------

const RUNNING = {
  assembly: { employeeId: 'emp-1', startedAt: '2026-12-10T10:01:00.000Z', endedAt: null },
  cooking: null,
};

/** A plan whose pizza 'o1-1' was IN_PROGRESS (with RUNNING) and 'o1-2' waiting. */
const planWithStartedWork = () => {
  const plan = planOf(['o1-1', 'o1-2']);
  plan.input.snapshot.queue.pizzas = [
    { id: 'o1-1', status: 'IN_PROGRESS', execution: RUNNING },
    { id: 'o1-2', status: 'QUEUED' },
  ];
  return plan;
};

function setupWithExecutions({ states, executions }) {
  const orderRepository = {
    listWorkItemStates: mock.fn(async () =>
      Object.entries(states).map(([id, status]) => ({ id, status, orderStatus: 'CONFIRMED' })),
    ),
  };
  const listExecutions = mock.fn(
    async (ids) => new Map(ids.filter((id) => executions[id]).map((id) => [id, executions[id]])),
  );
  const checks = createActivationChecks({
    loadKitchenConfiguration: async () => kitchen(),
    orderRepository,
    listExecutions,
  });
  return { checks, listExecutions };
}

test('AI08: a plan with started work can be activated while that work is unchanged', async () => {
  const { checks, listExecutions } = setupWithExecutions({
    states: { 'o1-1': 'IN_PROGRESS', 'o1-2': 'QUEUED' },
    executions: { 'o1-1': RUNNING },
  });
  await checks({ plan: planWithStartedWork(), activePlan: null });
  assert.deepEqual(listExecutions.mock.calls[0].arguments, [['o1-1']]);
});

test('AI08: work that progressed since the plan makes it stale, never rewritten', async () => {
  const ended = {
    ...RUNNING,
    assembly: { ...RUNNING.assembly, endedAt: '2026-12-10T10:01:55.000Z' },
  };
  const { checks } = setupWithExecutions({
    states: { 'o1-1': 'IN_PROGRESS', 'o1-2': 'QUEUED' },
    executions: { 'o1-1': ended },
  });
  await assert.rejects(
    checks({ plan: planWithStartedWork(), activePlan: null }),
    (err) =>
      isStale('execution_changed')(err) &&
      assert.deepEqual(err.details.pizzaIds, ['o1-1']) === undefined,
  );
});

test('AI08: a started pizza whose status changed (or lost its execution) makes it stale', async () => {
  for (const [states, executions] of [
    [{ 'o1-1': 'COMPLETED', 'o1-2': 'QUEUED' }, { 'o1-1': RUNNING }],
    [{ 'o1-1': 'IN_PROGRESS', 'o1-2': 'QUEUED' }, {}],
  ]) {
    const { checks } = setupWithExecutions({ states, executions });
    await assert.rejects(
      checks({ plan: planWithStartedWork(), activePlan: null }),
      isStale('execution_changed'),
    );
  }
});

test('AI08: the waiting pizzas of a plan with started work are still checked', async () => {
  const { checks } = setupWithExecutions({
    states: { 'o1-1': 'IN_PROGRESS', 'o1-2': 'IN_PROGRESS' },
    executions: { 'o1-1': RUNNING },
  });
  await assert.rejects(
    checks({ plan: planWithStartedWork(), activePlan: null }),
    isStale('pizzas_not_waiting'),
  );
});
