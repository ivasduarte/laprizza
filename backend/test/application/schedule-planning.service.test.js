import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  LeftOutReason,
  createSchedulePlanningService,
  splitPlannable,
  toSchedulingQueue,
} from '../../src/application/planning/schedule-planning.service.js';
import { AppError } from '../../src/application/app-error.js';

const row = (overrides = {}) => ({
  workItemId: 'o1-0-0',
  acceptanceSeq: 1,
  enqueuedAt: new Date('2026-12-10T10:00:00Z'),
  status: 'QUEUED',
  order: { id: 'o1', confirmedAt: new Date('2026-12-10T10:00:00Z'), deliveryType: 'TABLE', deliveryMarker: 'M07' },
  group: { kind: 'ORDER', id: 'g1' },
  item: {
    size: { id: 's-m', name: 'Medium' },
    components: [
      { id: 'c-dough', name: 'Dough', typeId: 't1', typeName: 'Base Dough', assemblyOrder: 1, stockUnits: 2, role: 'DOUGH' },
      { id: 'c-ham', name: 'Ham', typeId: 't4', typeName: 'Topping', assemblyOrder: 4, stockUnits: 1, role: 'TOPPING' },
    ],
  },
  ...overrides,
});

const KITCHEN = { id: 'kc-1', resourceConfigVersion: 3, activeRuleVersion: { version: 2, sizeRules: [] } };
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
      row({ workItemId: 'o2-0-0', acceptanceSeq: 3, group: { kind: 'ORDER', id: 'g2' }, order: { id: 'o2', confirmedAt: new Date('2026-12-10T10:00:10Z'), deliveryMarker: null } }),
    ]);
    assert.deepEqual(queue.groups, [
      { id: 'g1', orderId: 'o1', deliveryMarker: 'M07', confirmedAt: '2026-12-10T10:00:00.000Z' },
      { id: 'g2', orderId: 'o2', deliveryMarker: null, confirmedAt: '2026-12-10T10:00:10.000Z' },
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

  it('keeps a reused marker as two separate groups', () => {
    const other = row({ workItemId: 'o9-0-0', acceptanceSeq: 9, group: { kind: 'ORDER', id: 'g9' }, order: { id: 'o9', confirmedAt: new Date('2026-12-10T11:00:00Z'), deliveryMarker: 'M07' } });
    const { groups } = toSchedulingQueue([row(), other]);
    assert.deepEqual(groups.map((g) => g.id), ['g1', 'g9']);
    assert.deepEqual(groups.map((g) => g.deliveryMarker), ['M07', 'M07']);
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
    assert.deepEqual(snapshot.meta, { snapshotId: 'snap-1', retrievedAt: '2026-12-10T10:05:00.000Z', simulated: false });
    assert.equal(snapshot.kitchenConfiguration, KITCHEN);
    assert.equal(snapshot.queue.pizzas.length, 1);
  });

  it('applies the default time limit to the exhaustive search, but keeps an explicit one', async () => {
    const a = build();
    await a.service.proposePlan({ algorithm: { name: 'exhaustive', parameters: {} } });
    assert.deepEqual(a.aiServiceClient.calculate.mock.calls[0].arguments[1].algorithm.parameters, { timeLimitSeconds: 10 });
    const b = build();
    await b.service.proposePlan({ algorithm: { name: 'exhaustive', parameters: { timeLimitSeconds: 25 } } });
    assert.deepEqual(b.aiServiceClient.calculate.mock.calls[0].arguments[1].algorithm.parameters, { timeLimitSeconds: 25 });
  });

  it('needs an active kitchen configuration and does not call the AI service without it', async () => {
    const { service, aiServiceClient } = build({ kitchen: null });
    await assert.rejects(
      service.proposePlan({ algorithm: { name: 'baseline', parameters: {} } }),
      (err) => err instanceof AppError && err.status === 409 && err.code === 'KITCHEN_CONFIGURATION_NOT_ACTIVE',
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
    aiServiceClient.calculate = mock.fn(async () => { throw failure; });
    await assert.rejects(service.proposePlan({ algorithm: { name: 'baseline', parameters: {} } }), (err) => err === failure);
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
      result: { status: 'ok', diagnostics: { feasible: true, errors: [], warnings: [{ code: 'x' }] } },
    });
    const result = await service.proposePlan({ algorithm: { name: 'baseline', parameters: {} } });

    const snapshot = aiServiceClient.calculate.mock.calls[0].arguments[2];
    assert.deepEqual(snapshot.queue.pizzas.map((p) => p.id), ['o2-0-0']);
    assert.deepEqual(snapshot.queue.groups.map((g) => g.id), ['g2']);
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
    const rows = [inGroup('g1', 'o1', 'o1-0-0', 'COMPLETED'), inGroup('g1', 'o1', 'o1-0-1'), inGroup('g2', 'o2', 'o2-0-0')];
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
    assert.deepEqual(aiServiceClient.calculate.mock.calls[0].arguments[2].queue.pizzas.map((p) => p.id), ['o2-0-0']);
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

  it('a started order wins over an unresolved component (one reason per order)', async () => {
    const rows = [inGroup('g1', 'o1', 'o1-0-0', 'IN_PROGRESS'), customTypeRow('g1', 'o1', 'o1-0-1'), inGroup('g2', 'o2', 'o2-0-0')];
    const { leftOut } = splitPlannable(rows);
    assert.deepEqual(leftOut.map((l) => l.reason), [LeftOutReason.WORK_ALREADY_STARTED]);
  });

  it('ignores an order with nothing queued (not planning work, no warning)', async () => {
    const rows = [inGroup('g1', 'o1', 'o1-0-0', 'COMPLETED'), inGroup('g2', 'o2', 'o2-0-0')];
    const { plannable, leftOut } = splitPlannable(rows);
    assert.deepEqual(plannable.map((r) => r.workItemId), ['o2-0-0']);
    assert.deepEqual(leftOut, []);
  });

  it('is 409 NO_PENDING_PIZZAS when nothing is queued at all', async () => {
    const { service, aiServiceClient } = build({ rows: [inGroup('g1', 'o1', 'o1-0-0', 'COMPLETED')] });
    await assert.rejects(
      service.proposePlan({ algorithm: { name: 'baseline', parameters: {} } }),
      (err) => err.status === 409 && err.code === 'NO_PENDING_PIZZAS',
    );
    assert.equal(aiServiceClient.calculate.mock.callCount(), 0);
  });

  it('is 409 NO_PLANNABLE_PIZZAS, with the reasons, when every pending order is left out', async () => {
    const rows = [customTypeRow('g1', 'o1', 'o1-0-0'), inGroup('g2', 'o2', 'o2-0-0', 'IN_PROGRESS'), inGroup('g2', 'o2', 'o2-0-1')];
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
    assert.equal(await service.proposePlan({ algorithm: { name: 'baseline', parameters: {} } }), result);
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
