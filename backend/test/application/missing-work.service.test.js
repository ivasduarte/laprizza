import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  MissingReason,
  createMissingWorkService,
} from '../../src/application/plan-amendment/missing-work.service.js';

const ACTIVE = '6750a1b2c3d4e5f6a7b8c901';
const NOW = new Date('2026-12-16T12:00:00Z');

/** A pizza queue row (BCK12 DTO) of the given order group. */
const row = (workItemId, seq, { group = 'g1', status = 'QUEUED', role = 'TOPPING' } = {}) => ({
  workItemId,
  acceptanceSeq: seq,
  enqueuedAt: new Date(`2026-12-16T11:5${seq}:00Z`),
  status,
  order: {
    id: `order-${group}`,
    confirmedAt: new Date('2026-12-16T11:50:00Z'),
    deliveryType: 'TABLE',
    deliveryMarker: 'M07',
  },
  group: { id: group },
  item: {
    kind: 'PREDEFINED',
    pizza: { productId: 'prod-1', name: 'Margherita' },
    size: { id: 'size-m', name: 'M' },
    components: [{ id: 'c1', typeId: 't1', typeName: 'Topping', role }],
  },
});

function setup({
  rows,
  activePlanId = ACTIVE,
  plannedIds = [],
  listExecutions,
  loadKitchenConfiguration,
}) {
  const pizzaQueueService = {
    listPendingOrders: mock.fn(async () => ({ items: rows, truncated: false, maxOrders: 200 })),
  };
  const planRepository = {
    findPlanById: mock.fn(async (id) =>
      id === ACTIVE
        ? {
            id: ACTIVE,
            planVersion: 4,
            input: { snapshot: { queue: { pizzas: plannedIds.map((pid) => ({ id: pid })) } } },
          }
        : null,
    ),
  };
  const controlRepository = { findControl: mock.fn(async () => ({ activePlanId })) };
  return createMissingWorkService({
    pizzaQueueService,
    planRepository,
    controlRepository,
    listExecutions,
    loadKitchenConfiguration,
    clock: { now: () => NOW },
  });
}

test('BCK15 missing work: queued pizzas the Active plan does not allocate, by acceptance order', async () => {
  const service = setup({
    rows: [row('p3', 3, { group: 'g2' }), row('p1', 1), row('p2', 2)],
    plannedIds: ['p1'],
  });

  const result = await service.getMissingWork();

  assert.equal(result.activePlanId, ACTIVE);
  assert.equal(result.activePlanVersion, 4);
  assert.equal(result.generatedAt, NOW.toISOString());
  assert.deepEqual(
    result.items.map((item) => [item.workItemId, item.reason, item.plannable]),
    [
      ['p2', MissingReason.NOT_IN_ACTIVE_PLAN, true],
      ['p3', MissingReason.NOT_IN_ACTIVE_PLAN, true],
    ],
  );
  assert.equal(result.count, 2);
  assert.equal(result.plannableCount, 2);
  assert.deepEqual(result.items[0].order, {
    id: 'order-g1',
    confirmedAt: '2026-12-16T11:50:00.000Z',
    deliveryType: 'TABLE',
    deliveryMarker: 'M07',
  });
  assert.deepEqual(result.items[0].item, {
    kind: 'PREDEFINED',
    pizza: { productId: 'prod-1', name: 'Margherita' },
    size: { id: 'size-m', name: 'M' },
  });
});

test('BCK15 missing work: without an Active plan every queued pizza is missing', async () => {
  const service = setup({ rows: [row('p1', 1), row('p2', 2)], activePlanId: null });

  const result = await service.getMissingWork();

  assert.equal(result.activePlanId, null);
  assert.deepEqual(
    result.items.map((item) => item.reason),
    [MissingReason.NO_ACTIVE_PLAN, MissingReason.NO_ACTIVE_PLAN],
  );
});

test('BCK15 missing work: orders with started work or unknown components are not plannable', async () => {
  const service = setup({
    rows: [
      row('p1', 1, { group: 'g1', status: 'IN_PROGRESS' }),
      row('p2', 2, { group: 'g1' }),
      row('p3', 3, { group: 'g2', role: null }),
      row('p4', 4, { group: 'g3' }),
    ],
    activePlanId: null,
  });

  const result = await service.getMissingWork();

  assert.deepEqual(
    result.items.map((item) => [item.workItemId, item.plannable, item.blocked]),
    [
      ['p2', false, { reason: 'work_already_started' }],
      ['p3', false, { reason: 'component_without_preparation_role', componentTypes: ['Topping'] }],
      ['p4', true, null],
    ],
  );
  assert.equal(result.plannableCount, 1);
});

test('BCK15 missing work: a size without a timing rule in the active kitchen is not plannable', async () => {
  const service = setup({
    rows: [row('p1', 1)],
    activePlanId: null,
    loadKitchenConfiguration: async () => ({
      activeRuleVersion: { version: 1, sizeRules: [{ pizzaSizeId: 'size-s' }] },
    }),
  });

  const [item] = (await service.getMissingWork()).items;

  assert.equal(item.plannable, false);
  assert.deepEqual(item.blocked, {
    reason: 'size_without_preparation_rule',
    sizes: [{ id: 'size-m', name: 'M' }],
  });
});

test('BCK15 missing work: nothing is missing when the Active plan allocates every queued pizza', async () => {
  const service = setup({ rows: [row('p1', 1)], plannedIds: ['p1'] });

  const result = await service.getMissingWork();

  assert.deepEqual(result.items, []);
  assert.equal(result.count, 0);
});

test('BCK16: a queued pizza is plannable when the started pizza of its order has an execution', async () => {
  const listExecutions = mock.fn(async () => new Map([['p1', { assembly: {}, cooking: null }]]));
  const rows = [row('p1', 1, { status: 'IN_PROGRESS' }), row('p2', 2)];

  const { items } = await setup({ rows, listExecutions }).getMissingWork();

  assert.deepEqual(
    items.map((item) => [item.workItemId, item.plannable]),
    [['p2', true]],
  );
  assert.deepEqual(listExecutions.mock.calls[0].arguments, [['p1']]);
});
