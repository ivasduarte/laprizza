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
