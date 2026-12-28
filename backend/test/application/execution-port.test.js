import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { createActivationChecks } from '../../src/application/preparation-plan/activation-checks.js';
import { createListExecutions } from '../../src/application/preparation-execution/execution-port.js';
import { createSchedulePlanningService } from '../../src/application/planning/schedule-planning.service.js';

const NOW = new Date('2026-12-26T12:05:00Z');
const KITCHEN = { id: 'k1', resourceConfigVersion: 1, operationalResources: [] };
const record = (overrides) => ({
  id: 'exec-1',
  workItemId: 'p1',
  planVersion: 7,
  startedAt: new Date('2026-12-26T12:00:00Z'),
  startedBy: 'user-1',
  employeeId: 'emp-2',
  departures: ['DIFFERENT_EMPLOYEE'],
  reason: 'Break',
  ...overrides,
});
const EXPECTED = {
  assembly: { employeeId: 'emp-2', startedAt: '2026-12-26T12:00:00.000Z', endedAt: null },
  cooking: null,
};
const row = (workItemId, acceptanceSeq, status) => ({
  workItemId,
  acceptanceSeq,
  enqueuedAt: NOW,
  status,
  order: { id: 'o1', confirmedAt: NOW, deliveryMarker: null },
  group: { id: 'g1' },
  item: { size: { id: 'm' }, components: [{ id: 'c1', role: 'DOUGH', stockUnits: 1 }] },
});

/** Planning and activation over the same stored pizzas, as wired in index.js. */
function setup() {
  const state = {
    statuses: { p1: 'IN_PROGRESS', p2: 'QUEUED' },
    executions: new Map([['p1', record()]]),
  };
  const orderRepository = {
    findExecutionsByWorkItemIds: mock.fn(
      async (ids) => new Map([...state.executions].filter(([id]) => ids.includes(id))),
    ),
    listWorkItemStates: async () =>
      Object.entries(state.statuses).map(([id, status]) => ({
        id,
        status,
        orderStatus: 'IN_PREPARATION',
      })),
  };
  const listExecutions = createListExecutions({ orderRepository });
  const loadKitchenConfiguration = async () => KITCHEN;
  const calculate = mock.fn(async () => ({ status: 'ok', activities: [], diagnostics: {} }));
  const planning = createSchedulePlanningService({
    pizzaQueueService: {
      listPendingOrders: async () => ({
        items: Object.entries(state.statuses).map(([id, s], i) => row(id, i + 1, s)),
        truncated: false,
        maxOrders: 200,
      }),
    },
    loadKitchenConfiguration,
    aiServiceClient: { calculate },
    listExecutions,
    clock: () => NOW,
    newId: () => 'snap-1',
  });
  const checks = createActivationChecks({
    loadKitchenConfiguration,
    orderRepository,
    listExecutions,
  });
  const generate = async () => {
    const { input } = await planning.calculatePlan({ algorithm: { name: 'baseline' } });
    return { input };
  };
  return { state, listExecutions, calculate, checks, generate };
}

test('BCK16: an execution has only the fields of the scheduling contract', async () => {
  const { listExecutions } = setup();
  assert.deepEqual(await listExecutions(['p1', 'p2']), new Map([['p1', EXPECTED]]));
});

test('BCK16: a started pizza goes to the AI service with its employee and start time', async () => {
  const { calculate, generate } = setup();
  await generate();

  const [, , snapshot] = calculate.mock.calls[0].arguments;
  const [started, waiting] = snapshot.queue.pizzas;
  assert.deepEqual([started.status, started.execution], ['IN_PROGRESS', EXPECTED]);
  assert.equal('execution' in waiting, false);
  assert.doesNotMatch(JSON.stringify(snapshot), /user-1|Break|DIFFERENT_EMPLOYEE/);
});

test('BCK16: a plan that includes the started pizza can be activated', async () => {
  const { checks, generate } = setup();
  const activePlan = {
    input: { snapshot: { queue: { groups: [{ orderId: 'o1' }], pizzas: [{ id: 'p1' }] } } },
  };
  await checks({ plan: await generate(), activePlan });
});

test('BCK16: a pizza started after the calculation makes the plan stale', async () => {
  const { state, checks, generate } = setup();
  const plan = await generate();
  state.statuses.p2 = 'IN_PROGRESS';
  state.executions.set('p2', record({ workItemId: 'p2' }));
  await assert.rejects(checks({ plan, activePlan: null }), {
    status: 409,
    code: 'STALE_PLAN',
    details: { reason: 'pizzas_not_waiting', pizzaIds: ['p2'] },
  });
});

/** As stored by BCK17, with the data that must stay in the back end. */
const ended = (endedAt) => ({
  endedAt: new Date(endedAt),
  endedBy: 'user-2',
  planVersion: 7,
  differences: { endDelaySeconds: 5 },
});
const ASSEMBLY = ended('2026-12-26T12:01:00.250Z');
const COOKING = {
  ovenId: 'oven-1',
  slot: 2,
  startedAt: new Date('2026-12-26T12:01:10Z'),
  startedBy: 'user-2',
  planVersion: 7,
  differences: { startDelaySeconds: 5 },
};

test('BCK17: the real progress is sent, without users or differences', async () => {
  const { state, calculate, generate } = setup();
  const assembly = { ...EXPECTED.assembly, endedAt: '2026-12-26T12:01:00.250Z' };
  const cooking = {
    ovenId: 'oven-1',
    slot: 2,
    startedAt: '2026-12-26T12:01:10.000Z',
    endedAt: null,
  };
  const cases = [
    [{ assembly: ASSEMBLY }, { assembly, cooking: null }],
    [
      { assembly: ASSEMBLY, cooking: COOKING },
      { assembly, cooking },
    ],
    [
      { assembly: ASSEMBLY, cooking: { ...COOKING, ...ended('2026-12-26T12:02:30Z') } },
      { assembly, cooking: { ...cooking, endedAt: '2026-12-26T12:02:30.000Z' } },
    ],
  ];
  for (const [progress, expected] of cases) {
    state.executions.set('p1', record(progress));
    await generate();
    const [, , snapshot] = calculate.mock.calls.at(-1).arguments;
    assert.deepEqual(snapshot.queue.pizzas[0].execution, expected);
    assert.doesNotMatch(JSON.stringify(snapshot), /user-|differences|DelaySeconds/);
  }
});

test('BCK17: progress recorded after the calculation makes the plan stale', async () => {
  const { state, checks, generate } = setup();
  const steps = [
    { assembly: ASSEMBLY },
    { assembly: ASSEMBLY, cooking: COOKING },
    { assembly: ASSEMBLY, cooking: { ...COOKING, ...ended('2026-12-26T12:02:30Z') } },
  ];
  for (const progress of steps) {
    const plan = await generate();
    await checks({ plan, activePlan: null });
    state.executions.set('p1', record(progress));
    await assert.rejects(checks({ plan, activePlan: null }), {
      status: 409,
      code: 'STALE_PLAN',
      details: { reason: 'execution_changed', pizzaIds: ['p1'] },
    });
  }
});
