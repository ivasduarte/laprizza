import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { createPlanningAlertService } from '../../src/application/preparation-plan/planning-alert.service.js';

const NOW = new Date('2026-12-14T12:10:00.000Z');

const order = (id, secondsAgo = 10) => ({
  id,
  confirmedAt: new Date(NOW.getTime() - secondsAgo * 1000),
  deliveryMarker: null,
  pizzas: [{ id: `${id}-1`, status: 'QUEUED', acceptanceSeq: 1 }],
});
const planWith = (...pizzaIds) => ({
  id: 'active',
  input: { snapshot: { queue: { pizzas: pizzaIds.map((id) => ({ id })) } } },
});
const listed = (id, overrides = {}) => ({
  id,
  status: 'PROPOSED',
  feasible: true,
  simulated: false,
  ...overrides,
});

function setup({ orders = [], activePlan = null, plans = [], ...options } = {}) {
  const deps = {
    orderRepository: { listOrdersWithQueuedPizzas: mock.fn(async () => orders) },
    controlRepository: {
      findControl: mock.fn(async () => ({ activePlanId: activePlan ? 'active' : null })),
    },
    planRepository: {
      findPlanById: mock.fn(async () => (activePlan === 'missing' ? null : activePlan)),
      listPlans: mock.fn(async () => plans),
    },
  };
  const service = createPlanningAlertService({ ...deps, clock: { now: () => NOW }, ...options });
  return { service, ...deps };
}

test('BCK14: the alert ignores the orders that are in the Active plan', async () => {
  const { service } = setup({
    orders: [order('planned', 600), order('waiting', 20)],
    activePlan: planWith('planned-1'),
  });

  const alert = await service.getAlert();

  assert.equal(alert.active, false);
  assert.equal(alert.waitingOrders, 1);
  assert.equal(alert.oldestOrder.id, 'waiting');
  assert.equal(alert.oldestOrder.waitingSeconds, 20);
  assert.equal(await service.hasWaitingOrders(), true);
});

test('BCK14: no order waits when the Active plan has all of them', async () => {
  const { service } = setup({ orders: [order('o1', 600)], activePlan: planWith('o1-1') });

  assert.equal((await service.getAlert()).active, false);
  assert.equal(await service.hasWaitingOrders(), false);
});

test('BCK14: without an Active plan, or if it has no data, every queued order waits', async () => {
  for (const activePlan of [null, 'missing', { id: 'active' }]) {
    const { service } = setup({ orders: [order('o1', 600)], activePlan });
    assert.equal((await service.getAlert()).reason, 'WAIT_TIME');
  }
});

test('BCK14: with an empty queue the plans are not read to know if orders wait', async () => {
  const { service, controlRepository } = setup();

  assert.equal(await service.hasWaitingOrders(), false);
  assert.equal(controlRepository.findControl.mock.callCount(), 0);
});

test('BCK14: the alert gives the most recent plan that can still be confirmed', async () => {
  const { service, planRepository } = setup({
    plans: [
      listed('active', { status: 'ACTIVE' }),
      listed('superseded', { status: 'SUPERSEDED' }),
      listed('infeasible', { feasible: false }),
      listed('simulated', { simulated: true }),
      listed('saved', { status: 'SAVED' }),
      listed('older'),
    ],
  });

  assert.equal((await service.getAlert()).latestValidPlanId, 'saved');
  assert.deepEqual(planRepository.listPlans.mock.calls[0].arguments, [
    { expired: false, now: NOW },
  ]);
  assert.equal((await setup().service.getAlert()).latestValidPlanId, null);
});

test('BCK14: the alert uses the configured limits', async () => {
  const orders = [order('o1'), order('o2')];

  const byCount = await setup({ orders, minOrders: 2 }).service.getAlert();
  assert.equal(byCount.reason, 'ORDER_COUNT');
  assert.equal(byCount.minOrders, 2);
  const byTime = await setup({ orders, maxWaitSeconds: 10 }).service.getAlert();
  assert.equal(byTime.reason, 'WAIT_TIME');
});
