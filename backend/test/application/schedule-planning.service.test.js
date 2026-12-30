import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  LeftOutReason,
  bestAlgorithms,
  createSchedulePlanningService,
  noExecutionData,
  simulatedRows,
  sizesWithRule,
  splitPlannable,
  toSchedulingQueue,
} from '../../src/application/planning/schedule-planning.service.js';
import { AppError } from '../../src/application/app-error.js';

const row = (overrides = {}) => ({
  workItemId: 'o1-0-0',
  acceptanceSeq: 1,
  enqueuedAt: new Date('2026-12-10T10:00:00Z'),
  status: 'QUEUED',
  order: {
    id: 'o1',
    confirmedAt: new Date('2026-12-10T10:00:00Z'),
    deliveryType: 'TABLE',
    deliveryMarker: 'M07',
  },
  group: { kind: 'ORDER', id: 'g1' },
  item: {
    size: { id: 's-m', name: 'Medium' },
    components: [
      {
        id: 'c-dough',
        name: 'Dough',
        typeId: 't1',
        typeName: 'Base Dough',
        assemblyOrder: 1,
        stockUnits: 2,
        role: 'DOUGH',
      },
      {
        id: 'c-ham',
        name: 'Ham',
        typeId: 't4',
        typeName: 'Topping',
        assemblyOrder: 4,
        stockUnits: 1,
        role: 'TOPPING',
      },
    ],
  },
  ...overrides,
});

const KITCHEN = {
  id: 'kc-1',
  resourceConfigVersion: 3,
  activeRuleVersion: { version: 2, sizeRules: [] },
};
const NOW = new Date('2026-12-10T10:05:00.000Z');

function build({
  rows = [row()],
  kitchen = KITCHEN,
  result = { status: 'ok' },
  truncated = false,
} = {}) {
  const pizzaQueueService = {
    listPendingOrders: mock.fn(async () => ({ items: rows, truncated, maxOrders: 200 })),
  };
  const loadKitchenConfiguration = mock.fn(async () => kitchen);
  const aiServiceClient = { calculate: mock.fn(async () => result) };
  const service = createSchedulePlanningService({
    pizzaQueueService,
    loadKitchenConfiguration,
    aiServiceClient,
    clock: () => NOW,
    newId: () => 'snap-1',
  });
  return { service, pizzaQueueService, loadKitchenConfiguration, aiServiceClient };
}

describe('toSchedulingQueue', () => {
  it('maps pizzas and groups, with ISO times and the components the AI needs', () => {
    const queue = toSchedulingQueue([
      row(),
      row({ workItemId: 'o1-0-1', acceptanceSeq: 2 }),
      row({
        workItemId: 'o2-0-0',
        acceptanceSeq: 3,
        group: { kind: 'ORDER', id: 'g2' },
        order: { id: 'o2', confirmedAt: new Date('2026-12-10T10:00:10Z'), deliveryMarker: null },
      }),
    ]);
    assert.deepEqual(queue.groups, [
      {
        id: 'g1',
        orderId: 'o1',
        deliveryType: 'TABLE',
        deliveryMarker: 'M07',
        markerAssignment: null,
        confirmedAt: '2026-12-10T10:00:00.000Z',
      },
      {
        id: 'g2',
        orderId: 'o2',
        deliveryType: null,
        deliveryMarker: null,
        markerAssignment: null,
        confirmedAt: '2026-12-10T10:00:10.000Z',
      },
    ]);
    assert.equal(queue.pizzas.length, 3);
    assert.deepEqual(queue.pizzas[0], {
      id: 'o1-0-0',
      groupId: 'g1',
      acceptanceSeq: 1,
      releaseAt: '2026-12-10T10:00:00.000Z',
      status: 'QUEUED',
      sizeId: 's-m',
      components: [
        { id: 'c-dough', role: 'DOUGH', stockUnits: 2 },
        { id: 'c-ham', role: 'TOPPING', stockUnits: 1 },
      ],
    });
  });

  it('passes the delivery type and the marker assignment on, with ISO times (WEB11)', () => {
    const order = {
      id: 'o1',
      confirmedAt: new Date('2026-12-10T10:00:00Z'),
      deliveryType: 'TABLE',
      deliveryMarker: 'M07',
      markerAssignment: {
        code: 'M07',
        assignedAt: new Date('2026-12-10T10:00:00Z'),
        releasedAt: null,
      },
    };
    const [group] = toSchedulingQueue([row({ order })]).groups;
    assert.equal(group.deliveryType, 'TABLE');
    assert.deepEqual(group.markerAssignment, {
      code: 'M07',
      assignedAt: '2026-12-10T10:00:00.000Z',
      releasedAt: null,
    });
  });

  it('keeps a reused marker as two separate groups', () => {
    const other = row({
      workItemId: 'o9-0-0',
      acceptanceSeq: 9,
      group: { kind: 'ORDER', id: 'g9' },
      order: { id: 'o9', confirmedAt: new Date('2026-12-10T11:00:00Z'), deliveryMarker: 'M07' },
    });
    const { groups } = toSchedulingQueue([row(), other]);
    assert.deepEqual(
      groups.map((g) => g.id),
      ['g1', 'g9'],
    );
    assert.deepEqual(
      groups.map((g) => g.deliveryMarker),
      ['M07', 'M07'],
    );
  });

  it('passes a component without role through as null (the AI service rejects it)', () => {
    const r = row();
    r.item.components[1].role = null;
    assert.equal(toSchedulingQueue([r]).pizzas[0].components[1].role, null);
  });
});

describe('proposePlan', () => {
  it('sends the snapshot and the request to the AI service and returns its plan', async () => {
    const { service, aiServiceClient } = build({ result: { status: 'ok', plan: 1 } });
    const result = await service.proposePlan({ algorithm: { name: 'baseline', parameters: {} } });
    assert.deepEqual(result, { status: 'ok', plan: 1 });
    assert.equal(aiServiceClient.calculate.mock.callCount(), 1);
    const [kind, request, snapshot] = aiServiceClient.calculate.mock.calls[0].arguments;
    assert.equal(kind, 'schedule');
    assert.deepEqual(request, {
      planOrigin: '2026-12-10T10:05:00.000Z',
      algorithm: { name: 'baseline', parameters: {} },
      simulation: false,
    });
    assert.deepEqual(snapshot.meta, {
      snapshotId: 'snap-1',
      retrievedAt: '2026-12-10T10:05:00.000Z',
      simulated: false,
    });
    assert.equal(snapshot.kitchenConfiguration, KITCHEN);
    assert.equal(snapshot.queue.pizzas.length, 1);
  });

  it('applies the default time limit to the exhaustive search, but keeps an explicit one', async () => {
    const a = build();
    await a.service.proposePlan({ algorithm: { name: 'exhaustive', parameters: {} } });
    assert.deepEqual(a.aiServiceClient.calculate.mock.calls[0].arguments[1].algorithm.parameters, {
      timeLimitSeconds: 10,
    });
    const b = build();
    await b.service.proposePlan({
      algorithm: { name: 'exhaustive', parameters: { timeLimitSeconds: 25 } },
    });
    assert.deepEqual(b.aiServiceClient.calculate.mock.calls[0].arguments[1].algorithm.parameters, {
      timeLimitSeconds: 25,
    });
  });

  it('AI12: sends the effective budget of each heuristic', async () => {
    const sent = async (algorithm) => {
      const { service, aiServiceClient } = build();
      await service.proposePlan({ algorithm });
      return aiServiceClient.calculate.mock.calls[0].arguments[1].algorithm;
    };
    assert.deepEqual(await sent({ name: 'constructive' }), {
      name: 'constructive',
      parameters: {},
    });
    assert.deepEqual(
      await sent({ name: 'insertion-local-search', parameters: { maxEvaluations: 500 } }),
      {
        name: 'insertion-local-search',
        parameters: { maxEvaluations: 500, timeLimitSeconds: 10 },
      },
    );
    assert.deepEqual(await sent({ name: 'best-of-both' }), {
      name: 'best-of-both',
      parameters: { maxEvaluations: 20_000, timeLimitSeconds: 10 },
    });
  });

  it('needs an active kitchen configuration and does not call the AI service without it', async () => {
    const { service, aiServiceClient } = build({ kitchen: null });
    await assert.rejects(
      service.proposePlan({ algorithm: { name: 'baseline', parameters: {} } }),
      (err) =>
        err instanceof AppError &&
        err.status === 409 &&
        err.code === 'KITCHEN_CONFIGURATION_NOT_ACTIVE',
    );
    assert.equal(aiServiceClient.calculate.mock.callCount(), 0);
  });

  it('needs pending pizzas', async () => {
    const { service, aiServiceClient } = build({ rows: [] });
    await assert.rejects(
      service.proposePlan({ algorithm: { name: 'baseline', parameters: {} } }),
      (err) => err.status === 409 && err.code === 'NO_PENDING_PIZZAS',
    );
    assert.equal(aiServiceClient.calculate.mock.callCount(), 0);
  });

  it('lets the AI service errors through unchanged', async () => {
    const { service, aiServiceClient } = build();
    const failure = new AppError('invalid', 422, { problems: [] }, 'AI_INVALID_DATA');
    aiServiceClient.calculate = mock.fn(async () => {
      throw failure;
    });
    await assert.rejects(
      service.proposePlan({ algorithm: { name: 'baseline', parameters: {} } }),
      (err) => err === failure,
    );
  });

  it('only reads: one queue listing, no writes', async () => {
    const { service, pizzaQueueService } = build();
    await service.proposePlan({ algorithm: { name: 'baseline', parameters: {} } });
    assert.equal(pizzaQueueService.listPendingOrders.mock.callCount(), 1);
    assert.deepEqual(Object.keys(pizzaQueueService), ['listPendingOrders']);
  });
});

const inGroup = (groupId, orderId, workItemId, status = 'QUEUED', extra = {}) =>
  row({
    workItemId,
    status,
    group: { kind: 'ORDER', id: groupId },
    order: { id: orderId, confirmedAt: new Date('2026-12-10T10:00:00Z'), deliveryMarker: 'M07' },
    ...extra,
  });

const customTypeRow = (groupId, orderId, workItemId) => {
  const r = inGroup(groupId, orderId, workItemId);
  r.item.components[1] = { ...r.item.components[1], typeName: 'Drizzle', role: null };
  return r;
};

describe('orders that cannot be planned yet (AI07)', () => {
  it('leaves out an order with started work and reports it, planning the others', async () => {
    const rows = [
      inGroup('g1', 'o1', 'o1-0-0', 'COMPLETED'),
      inGroup('g1', 'o1', 'o1-0-1', 'QUEUED'),
      inGroup('g2', 'o2', 'o2-0-0', 'QUEUED'),
    ];
    const { service, aiServiceClient } = build({
      rows,
      result: {
        status: 'ok',
        diagnostics: { feasible: true, errors: [], warnings: [{ code: 'x' }] },
      },
    });
    const result = await service.proposePlan({ algorithm: { name: 'baseline', parameters: {} } });

    const snapshot = aiServiceClient.calculate.mock.calls[0].arguments[2];
    assert.deepEqual(
      snapshot.queue.pizzas.map((p) => p.id),
      ['o2-0-0'],
    );
    assert.deepEqual(
      snapshot.queue.groups.map((g) => g.id),
      ['g2'],
    );
    assert.deepEqual(result.diagnostics.warnings, [
      { code: 'x' },
      {
        code: 'order_left_out',
        groupId: 'g1',
        orderId: 'o1',
        deliveryMarker: 'M07',
        pizzaIds: ['o1-0-1'],
        reason: LeftOutReason.WORK_ALREADY_STARTED,
      },
    ]);
  });

  it('reads the pending orders with all their pizzas, not a status-filtered feed', async () => {
    const { service, pizzaQueueService } = build();
    await service.proposePlan({ algorithm: { name: 'baseline', parameters: {} } });
    assert.equal(pizzaQueueService.listPendingOrders.mock.callCount(), 1);
    assert.deepEqual(pizzaQueueService.listPendingOrders.mock.calls[0].arguments, []);
  });

  it('reports a truncated queue as a warning, before the orders left out', async () => {
    const rows = [
      inGroup('g1', 'o1', 'o1-0-0', 'COMPLETED'),
      inGroup('g1', 'o1', 'o1-0-1'),
      inGroup('g2', 'o2', 'o2-0-0'),
    ];
    const { service } = build({
      rows,
      truncated: true,
      result: { status: 'ok', diagnostics: { feasible: true, errors: [], warnings: [] } },
    });
    const result = await service.proposePlan({ algorithm: { name: 'baseline', parameters: {} } });
    assert.deepEqual(
      result.diagnostics.warnings.map((w) => w.code),
      ['queue_truncated', 'order_left_out'],
    );
    assert.deepEqual(result.diagnostics.warnings[0], { code: 'queue_truncated', maxOrders: 200 });
  });

  it('keeps the truncation warning in the 409 when nothing can be planned', async () => {
    const { service } = build({ rows: [customTypeRow('g1', 'o1', 'o1-0-0')], truncated: true });
    await assert.rejects(
      service.proposePlan({ algorithm: { name: 'baseline', parameters: {} } }),
      (err) =>
        err.code === 'NO_PLANNABLE_PIZZAS' &&
        err.details.warnings.length === 1 &&
        err.details.warnings[0].code === 'queue_truncated',
    );
  });

  it('leaves out an order with a component type that has no preparation role, not the whole queue', async () => {
    const rows = [customTypeRow('g1', 'o1', 'o1-0-0'), inGroup('g2', 'o2', 'o2-0-0')];
    const { service, aiServiceClient } = build({ rows });
    const result = await service.proposePlan({ algorithm: { name: 'baseline', parameters: {} } });
    assert.deepEqual(
      aiServiceClient.calculate.mock.calls[0].arguments[2].queue.pizzas.map((p) => p.id),
      ['o2-0-0'],
    );
    assert.equal(result.diagnostics.warnings.length, 1);
    assert.deepEqual(result.diagnostics.warnings[0], {
      code: 'order_left_out',
      groupId: 'g1',
      orderId: 'o1',
      deliveryMarker: 'M07',
      pizzaIds: ['o1-0-0'],
      reason: LeftOutReason.COMPONENT_WITHOUT_PREPARATION_ROLE,
      componentTypes: ['Drizzle'],
    });
  });

  it('leaves out an order with a size without a timing rule, not the whole queue', async () => {
    const other = inGroup('g1', 'o1', 'o1-0-0');
    other.item = { ...other.item, size: { id: 's-menu', name: 'Pequena' } };
    const kitchen = {
      ...KITCHEN,
      activeRuleVersion: { version: 2, sizeRules: [{ pizzaSizeId: 's-m' }] },
    };
    const { service, aiServiceClient } = build({
      rows: [other, inGroup('g2', 'o2', 'o2-0-0')],
      kitchen,
    });
    const result = await service.proposePlan({ algorithm: { name: 'baseline', parameters: {} } });
    assert.deepEqual(
      aiServiceClient.calculate.mock.calls[0].arguments[2].queue.pizzas.map((p) => p.id),
      ['o2-0-0'],
    );
    assert.deepEqual(result.diagnostics.warnings, [
      {
        code: 'order_left_out',
        groupId: 'g1',
        orderId: 'o1',
        deliveryMarker: 'M07',
        pizzaIds: ['o1-0-0'],
        reason: LeftOutReason.SIZE_WITHOUT_PREPARATION_RULE,
        sizes: [{ id: 's-menu', name: 'Pequena' }],
      },
    ]);
  });

  it('a simulated pizza without timing rule is still sent, so the AI service refuses it', async () => {
    const kitchen = {
      ...KITCHEN,
      activeRuleVersion: { version: 2, sizeRules: [{ pizzaSizeId: 's-m' }] },
    };
    const item = { size: { id: 's-f', name: 'Family' }, components: [] };
    const { service, aiServiceClient } = build({ kitchen });
    await service.calculatePlan({
      algorithm: { name: 'baseline' },
      simulatedPizzas: [{ id: 'special-1', groupId: 'special-group-1', item }],
    });
    assert.deepEqual(
      aiServiceClient.calculate.mock.calls[0].arguments[2].queue.pizzas.map((p) => p.id),
      ['o1-0-0', 'special-1'],
    );
  });

  it('does not check the sizes of a kitchen without size rules: the AI service reports the kitchen', () => {
    assert.equal(sizesWithRule(KITCHEN), null);
    assert.equal(sizesWithRule(null), null);
    assert.equal(splitPlannable([row()], new Map(), null).leftOut.length, 0);
  });

  it('a started order wins over an unresolved component (one reason per order)', async () => {
    const rows = [
      inGroup('g1', 'o1', 'o1-0-0', 'IN_PROGRESS'),
      customTypeRow('g1', 'o1', 'o1-0-1'),
      inGroup('g2', 'o2', 'o2-0-0'),
    ];
    const { leftOut } = splitPlannable(rows);
    assert.deepEqual(
      leftOut.map((l) => l.reason),
      [LeftOutReason.WORK_ALREADY_STARTED],
    );
  });

  it('ignores an order with nothing queued (not planning work, no warning)', async () => {
    const rows = [inGroup('g1', 'o1', 'o1-0-0', 'COMPLETED'), inGroup('g2', 'o2', 'o2-0-0')];
    const { plannable, leftOut } = splitPlannable(rows);
    assert.deepEqual(
      plannable.map((r) => r.workItemId),
      ['o2-0-0'],
    );
    assert.deepEqual(leftOut, []);
  });

  it('is 409 NO_PENDING_PIZZAS when nothing is queued at all', async () => {
    const { service, aiServiceClient } = build({
      rows: [inGroup('g1', 'o1', 'o1-0-0', 'COMPLETED')],
    });
    await assert.rejects(
      service.proposePlan({ algorithm: { name: 'baseline', parameters: {} } }),
      (err) => err.status === 409 && err.code === 'NO_PENDING_PIZZAS',
    );
    assert.equal(aiServiceClient.calculate.mock.callCount(), 0);
  });

  it('is 409 NO_PLANNABLE_PIZZAS, with the reasons, when every pending order is left out', async () => {
    const rows = [
      customTypeRow('g1', 'o1', 'o1-0-0'),
      inGroup('g2', 'o2', 'o2-0-0', 'IN_PROGRESS'),
      inGroup('g2', 'o2', 'o2-0-1'),
    ];
    const { service, aiServiceClient } = build({ rows });
    await assert.rejects(
      service.proposePlan({ algorithm: { name: 'baseline', parameters: {} } }),
      (err) =>
        err.status === 409 &&
        err.code === 'NO_PLANNABLE_PIZZAS' &&
        err.details.leftOut.map((l) => l.reason).join() ===
          'component_without_preparation_role,work_already_started',
    );
    assert.equal(aiServiceClient.calculate.mock.callCount(), 0);
  });

  it('returns the AI result untouched when no order is left out', async () => {
    const result = { status: 'ok', diagnostics: { warnings: [] } };
    const { service } = build({ result });
    assert.equal(
      await service.proposePlan({ algorithm: { name: 'baseline', parameters: {} } }),
      result,
    );
  });
});

describe('calculatePlan (BCK14)', () => {
  const baseline = { name: 'baseline', parameters: {} };

  it('returns the result with the exact input sent to the AI service', async () => {
    const { service, aiServiceClient } = build();
    const plan = await service.calculatePlan({ algorithm: baseline });

    const [, request, snapshot] = aiServiceClient.calculate.mock.calls[0].arguments;
    assert.equal(plan.input.request, request);
    assert.equal(plan.input.snapshot, snapshot);
    assert.deepEqual(plan.result, { status: 'ok' });
    assert.equal(plan.snapshotAt, NOW);
    assert.equal(plan.planOrigin, NOW);
  });

  it('starts the plan at planOriginFor, and keeps the time when the data was read', async () => {
    const { service } = build();
    const plan = await service.calculatePlan({
      algorithm: baseline,
      planOriginFor: (at) => new Date(at.getTime() + 90_000),
    });

    assert.equal(plan.planOrigin.toISOString(), '2026-12-10T10:06:30.000Z');
    assert.equal(plan.input.request.planOrigin, '2026-12-10T10:06:30.000Z');
    assert.equal(plan.input.snapshot.meta.retrievedAt, '2026-12-10T10:05:00.000Z');
  });

  it('passes the signal to the AI service client', async () => {
    const { service, aiServiceClient } = build();
    const { signal } = new AbortController();
    await service.calculatePlan({ algorithm: baseline, signal });
    assert.equal(aiServiceClient.calculate.mock.calls[0].arguments[3].signal, signal);
  });
});

describe('calculatePlan with a previous plan (AI08, contract 1.1)', () => {
  const replan = {
    reason: 'NEW_WORK',
    previousPlan: {
      planId: 'plan-0',
      planOrigin: '2026-12-10T10:00:00.000Z',
      dispatchSequence: [],
      activities: [],
    },
  };

  it('sends request.replan, built from the kitchen read for this plan', async () => {
    const { service, aiServiceClient } = build();
    const replanFor = mock.fn(() => replan);
    const { input } = await service.calculatePlan({ algorithm: { name: 'baseline' }, replanFor });
    assert.equal(replanFor.mock.callCount(), 1);
    assert.deepEqual(replanFor.mock.calls[0].arguments, [KITCHEN]);
    const [, request] = aiServiceClient.calculate.mock.calls[0].arguments;
    assert.deepEqual(request.replan, replan);
    assert.deepEqual(input.request.replan, replan);
  });

  it('a first plan has no replan in its request', async () => {
    const { service, aiServiceClient } = build();
    await service.calculatePlan({ algorithm: { name: 'baseline' } });
    const [, request] = aiServiceClient.calculate.mock.calls[0].arguments;
    assert.equal('replan' in request, false);
  });
});

describe('started work with its execution (AI08, contract 1.1, 2.1)', () => {
  const ASSEMBLY = { employeeId: 'emp-1', startedAt: '2026-12-10T10:01:00.000Z', endedAt: null };
  const started = (id, status, groupId = 'g1') =>
    row({ workItemId: id, status, group: { kind: 'ORDER', id: groupId } });

  function buildWith(rows, executions) {
    const built = build({ rows });
    const listExecutions = mock.fn(
      async (ids) => new Map(ids.filter((id) => executions[id]).map((id) => [id, executions[id]])),
    );
    const service = createSchedulePlanningService({
      pizzaQueueService: built.pizzaQueueService,
      loadKitchenConfiguration: built.loadKitchenConfiguration,
      aiServiceClient: built.aiServiceClient,
      listExecutions,
      clock: () => NOW,
      newId: () => 'snap-1',
    });
    return { ...built, service, listExecutions };
  }

  it('plans a group with started work and its executions, all its pizzas included', async () => {
    const rows = [
      started('o1-0-0', 'COMPLETED'),
      started('o1-0-1', 'IN_PROGRESS'),
      row({ workItemId: 'o1-0-2', acceptanceSeq: 3 }),
    ];
    const done = { assembly: { ...ASSEMBLY, endedAt: '2026-12-10T10:01:55.000Z' }, cooking: null };
    const { service, listExecutions } = buildWith(rows, {
      'o1-0-0': done,
      'o1-0-1': { assembly: ASSEMBLY, cooking: null },
    });
    const { input, result } = await service.calculatePlan({ algorithm: { name: 'baseline' } });
    assert.deepEqual(listExecutions.mock.calls[0].arguments, [['o1-0-0', 'o1-0-1']]);
    const pizzas = input.snapshot.queue.pizzas;
    assert.deepEqual(
      pizzas.map((p) => p.id),
      ['o1-0-0', 'o1-0-1', 'o1-0-2'],
    );
    assert.deepEqual(pizzas[0].execution, done);
    assert.deepEqual(pizzas[1].execution, { assembly: ASSEMBLY, cooking: null });
    assert.equal('execution' in pizzas[2], false); // a waiting pizza has no execution
    assert.deepEqual(result.diagnostics?.warnings ?? [], []);
  });

  it('without the execution of a started pizza the order is left out, as before', async () => {
    const rows = [
      started('o1-0-0', 'IN_PROGRESS'),
      row({ workItemId: 'o1-0-1', acceptanceSeq: 2 }),
    ];
    const { service } = buildWith(rows, {});
    await assert.rejects(service.calculatePlan({ algorithm: { name: 'baseline' } }), (err) => {
      assert.equal(err.code, 'NO_PLANNABLE_PIZZAS');
      assert.equal(err.details.leftOut[0].reason, LeftOutReason.WORK_ALREADY_STARTED);
      return true;
    });
  });

  it('sends work in progress of another order, so its employee and oven slot stay busy', async () => {
    const rows = [
      started('o9-0-0', 'IN_PROGRESS', 'g9'),
      row({ workItemId: 'o1-0-0', acceptanceSeq: 2 }),
    ];
    const { service } = buildWith(rows, { 'o9-0-0': { assembly: ASSEMBLY, cooking: null } });
    const { input } = await service.calculatePlan({ algorithm: { name: 'baseline' } });
    assert.deepEqual(
      input.snapshot.queue.groups.map((g) => g.id),
      ['g9', 'g1'],
    );
  });

  it('work in progress alone is nothing to plan', async () => {
    const { service } = buildWith([started('o9-0-0', 'IN_PROGRESS', 'g9')], {
      'o9-0-0': { assembly: ASSEMBLY, cooking: null },
    });
    await assert.rejects(service.calculatePlan({ algorithm: { name: 'baseline' } }), {
      code: 'NO_PENDING_PIZZAS',
    });
  });

  it('asks for executions only when some pizza started', async () => {
    const { service, listExecutions } = buildWith([row()], {});
    await service.calculatePlan({ algorithm: { name: 'baseline' } });
    assert.equal(listExecutions.mock.callCount(), 0);
  });

  it('the default port has no execution: started work stays left out', async () => {
    assert.deepEqual(await noExecutionData(['x']), new Map());
    const { plannable, leftOut } = splitPlannable([
      started('o1-0-0', 'IN_PROGRESS'),
      row({ workItemId: 'o1-0-1', acceptanceSeq: 2 }),
    ]);
    assert.equal(plannable.length, 0);
    assert.equal(leftOut[0].reason, LeftOutReason.WORK_ALREADY_STARTED);
  });
});

describe('simulated pizzas (AI08, special pizza for VIS10)', () => {
  const special = {
    id: 'special-1',
    groupId: 'special-group-1',
    item: {
      size: { id: 's-l', name: 'Large' },
      components: [
        { id: 'c-dough', typeId: 't1', typeName: 'Base Dough', stockUnits: 3, role: 'DOUGH' },
      ],
    },
  };

  it('simulatedRows: the newest work, in a group of its own, released when the data is read', () => {
    const rows = simulatedRows(
      [special],
      [row({ acceptanceSeq: 7 }), row({ acceptanceSeq: 4 })],
      NOW,
    );
    assert.deepEqual(rows, [
      {
        workItemId: 'special-1',
        acceptanceSeq: 8,
        enqueuedAt: NOW,
        status: 'QUEUED',
        order: { id: 'special-group-1', confirmedAt: NOW, deliveryMarker: null },
        group: { id: 'special-group-1' },
        item: special.item,
      },
    ]);
  });

  it('adds the pizza to the queue and marks the request and the snapshot as a simulation', async () => {
    const { service, aiServiceClient } = build();
    const { input } = await service.calculatePlan({
      algorithm: { name: 'baseline' },
      simulatedPizzas: [special],
    });
    const [, request, snapshot] = aiServiceClient.calculate.mock.calls[0].arguments;
    assert.equal(request.simulation, true);
    assert.equal(snapshot.meta.simulated, true);
    assert.deepEqual(
      snapshot.queue.pizzas.map((p) => [p.id, p.groupId, p.acceptanceSeq]),
      [
        ['o1-0-0', 'g1', 1],
        ['special-1', 'special-group-1', 2],
      ],
    );
    assert.deepEqual(snapshot.queue.groups[1], {
      id: 'special-group-1',
      orderId: 'special-group-1',
      // a synthetic group never reserves a marker (BCK12): no delivery type, no assignment
      deliveryType: null,
      deliveryMarker: null,
      markerAssignment: null,
      confirmedAt: NOW.toISOString(),
    });
    assert.deepEqual(input.snapshot, snapshot);
  });

  it('can be simulated in a kitchen without pending pizzas', async () => {
    const { service, aiServiceClient } = build({ rows: [] });
    await service.calculatePlan({ algorithm: { name: 'baseline' }, simulatedPizzas: [special] });
    const [, , snapshot] = aiServiceClient.calculate.mock.calls[0].arguments;
    assert.deepEqual(
      snapshot.queue.pizzas.map((p) => p.id),
      ['special-1'],
    );
  });

  it('a plan without simulated pizzas is not a simulation', async () => {
    const { service, aiServiceClient } = build();
    await service.calculatePlan({ algorithm: { name: 'baseline' } });
    const [, request, snapshot] = aiServiceClient.calculate.mock.calls[0].arguments;
    assert.equal(request.simulation, false);
    assert.equal(snapshot.meta.simulated, false);
  });
});

describe('comparePlans (AI12.14)', () => {
  const plan = (totalWaitingSeconds, totalReadinessGapSeconds, feasible = true) => ({
    status: 'ok',
    objective: { totalWaitingSeconds, totalReadinessGapSeconds },
    diagnostics: { feasible, warnings: [] },
  });
  const entry = (name, ...values) => ({ algorithm: { name }, result: plan(...values) });

  it('calculates every method with one reading of the data, in the order of the request', async () => {
    const { service, pizzaQueueService, loadKitchenConfiguration, aiServiceClient } = build();
    const answers = { baseline: plan(500, 10), 'insertion-local-search': plan(450, 90) };
    let running = 0;
    aiServiceClient.calculate.mock.mockImplementation(async (_kind, request) => {
      running += 1;
      assert.equal(running, 1, 'one calculation at a time');
      await Promise.resolve();
      running -= 1;
      return answers[request.algorithm.name];
    });

    const comparison = await service.comparePlans({
      algorithms: [
        { name: 'baseline', parameters: {} },
        { name: 'insertion-local-search', parameters: { maxEvaluations: 50 } },
      ],
    });

    assert.equal(pizzaQueueService.listPendingOrders.mock.callCount(), 1);
    assert.equal(loadKitchenConfiguration.mock.callCount(), 1);
    const [first, second] = aiServiceClient.calculate.mock.calls.map((c) => c.arguments);
    assert.equal(first[2], second[2], 'the same snapshot');
    assert.equal(first[1].planOrigin, second[1].planOrigin);
    assert.deepEqual(comparison, {
      snapshotId: 'snap-1',
      planOrigin: NOW.toISOString(),
      best: ['insertion-local-search'],
      plans: [
        {
          algorithm: { name: 'baseline', parameters: {} },
          result: answers.baseline,
          error: null,
        },
        {
          algorithm: {
            name: 'insertion-local-search',
            parameters: { maxEvaluations: 50, timeLimitSeconds: 10 },
          },
          result: answers['insertion-local-search'],
          error: null,
        },
      ],
    });
  });

  it('keeps the other plans when the exhaustive search finds nothing in time', async () => {
    const { service, aiServiceClient } = build();
    aiServiceClient.calculate.mock.mockImplementation(async (_kind, { algorithm }) => {
      if (algorithm.name !== 'exhaustive') return plan(500, 10);
      throw new AppError('budget', 422, null, 'AI_SEARCH_BUDGET_EXHAUSTED');
    });
    const { best, plans } = await service.comparePlans({
      algorithms: [{ name: 'exhaustive' }, { name: 'baseline' }],
    });
    assert.deepEqual(best, ['baseline']);
    assert.deepEqual(
      plans.map(({ result, error }) => [result === null, error]),
      [
        [true, { code: 'AI_SEARCH_BUDGET_EXHAUSTED' }],
        [false, null],
      ],
    );
  });

  it('any other error stops the comparison', async () => {
    const { service, aiServiceClient } = build();
    aiServiceClient.calculate.mock.mockImplementation(async () => {
      throw new AppError('down', 503, null, 'AI_SERVICE_UNAVAILABLE');
    });
    const algorithms = [{ name: 'baseline' }, { name: 'constructive' }];
    await assert.rejects(service.comparePlans({ algorithms }), { code: 'AI_SERVICE_UNAVAILABLE' });
    assert.equal(aiServiceClient.calculate.mock.callCount(), 1);
    await assert.rejects(build({ rows: [] }).service.comparePlans({ algorithms }), {
      code: 'NO_PENDING_PIZZAS',
    });
  });

  it('the best plans have the least waiting, then the least gap, and are feasible', () => {
    assert.deepEqual(bestAlgorithms([entry('a', 500, 1), entry('b', 450, 90)]), ['b']);
    assert.deepEqual(bestAlgorithms([entry('a', 450, 90), entry('b', 450, 20)]), ['b']);
    assert.deepEqual(bestAlgorithms([entry('a', 450, 20), entry('b', 450, 20)]), ['a', 'b']);
    assert.deepEqual(bestAlgorithms([entry('a', 10, 0, false), entry('b', 450, 20)]), ['b']);
    assert.deepEqual(bestAlgorithms([entry('a', 10, 0, false), { result: null }]), []);
  });
});
