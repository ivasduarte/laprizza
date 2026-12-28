import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { createActivityProgressService } from '../../src/application/preparation-execution/activity-progress.service.js';
import { createPreparationExecutionService } from '../../src/application/preparation-execution/preparation-execution.service.js';
import Order from '../../src/infrastructure/orders/order.model.js';
import * as orderRepository from '../../src/infrastructure/orders/order.repository.js';
import AssemblyEmployee from '../../src/infrastructure/preparation-execution/assembly-employee.model.js';
import * as assemblyEmployeeRepository from '../../src/infrastructure/preparation-execution/assembly-employee.repository.js';
import Stock from '../../src/infrastructure/stock/stock.model.js';
import { startMongo, STARTUP_TIMEOUT_MS } from '../support/mongo-container.js';

/**
 * Integration tests (BCK16): simultaneous starts with orders and stock in a real MongoDB. The
 * plan and the kitchen are fixed, because the start only reads them. The last ones cover the open
 * assembly of each employee (BCK17).
 */
const NOW = new Date('2026-12-26T12:00:00Z');
const DOUGH = '6750a1b2c3d4e5f6a7b8c901';
const PIZZAS = ['p1', 'p2'];
const kitchen = {
  id: 'kitchen-1',
  resourceConfigVersion: 1,
  operationalResources: PIZZAS.map((id) => ({
    id: `emp-${id}`,
    type: 'ASSEMBLY_EMPLOYEE',
    capacity: 1,
  })),
};
const activePlan = {
  planVersion: 7,
  planOrigin: NOW,
  input: {
    snapshot: { kitchenConfiguration: kitchen, queue: { pizzas: PIZZAS.map((id) => ({ id })) } },
  },
  result: {
    activities: PIZZAS.map((id) => ({
      pizzaId: id,
      assembly: { employeeId: `emp-${id}`, startOffset: 0, endOffset: 55 },
    })),
  },
};
const service = createPreparationExecutionService({
  loadKitchenConfiguration: async () => kitchen,
  startToleranceSeconds: 60,
  planRepository: { findPlanById: async () => activePlan },
  controlRepository: { findControl: async () => ({ activePlanId: 'plan-1' }) },
  clock: { now: () => now },
});
const progress = createActivityProgressService({
  loadKitchenConfiguration: async () => kitchen,
  planRepository: { findPlanByVersion: async () => activePlan },
  clock: { now: () => now },
});
let now = NOW;
let mongo;

before(
  async () => {
    mongo = await startMongo();
  },
  { timeout: STARTUP_TIMEOUT_MS },
);
after(async () => {
  await mongo?.stop();
});

beforeEach(async () => {
  now = NOW;
  await Promise.all([Order.deleteMany({}), Stock.deleteMany({}), AssemblyEmployee.deleteMany({})]);
  await Order.create({
    owner: { type: 'GUEST' },
    submissionKey: 's1',
    requestHash: 'h1',
    status: 'CONFIRMED',
    confirmedAt: NOW,
    deliveryType: 'NON_TABLE',
    group: { kind: 'ORDER', id: 'g1' },
    items: [
      {
        index: 0,
        kind: 'PREDEFINED',
        quantity: 2,
        pizza: { productId: 'x', name: 'Margherita' },
        size: { id: 'm', name: 'Medium' },
        components: [
          {
            id: DOUGH,
            name: 'Dough',
            typeId: 't1',
            typeName: 'Dough',
            assemblyOrder: 1,
            stockUnits: 2,
            price: 1,
          },
        ],
        unitPrice: 9,
        lineTotal: 18,
      },
    ],
    total: 18,
    workItems: PIZZAS.map((id, i) => ({
      id,
      itemIndex: 0,
      unitIndex: i + 1,
      acceptanceSeq: i + 1,
      enqueuedAt: NOW,
      status: 'QUEUED',
    })),
  });
});

const start = (workItemId, idempotencyKey) =>
  service.startExecution({
    workItemId,
    employeeId: `emp-${workItemId}`,
    userId: 'user-1',
    idempotencyKey,
  });
const setStock = (quantity) => Stock.create({ productId: DOUGH, quantity });
const stockLeft = async () => (await Stock.findOne({ productId: DOUGH }).lean()).quantity;

test('10 simultaneous retries of one start give one execution and one deduction', async () => {
  await setStock(100);
  const results = await Promise.all(Array.from({ length: 10 }, () => start('p1', 'k1')));

  assert.equal(results.filter(({ created }) => created).length, 1);
  assert.equal(new Set(results.map(({ execution }) => execution.id)).size, 1);
  assert.equal(await stockLeft(), 98);
  assert.deepEqual(await start('p1', 'k1'), { ...results[0], created: false });
  assert.equal(await stockLeft(), 98);
});

test('10 simultaneous starts with different keys: one is stored, the others are refused', async () => {
  await setStock(100);
  const results = await Promise.allSettled(
    Array.from({ length: 10 }, (_, i) => start('p1', `k${i}`)),
  );

  assert.equal(results.filter(({ status }) => status === 'fulfilled').length, 1);
  for (const { status, reason } of results) {
    if (status === 'rejected') assert.equal(reason.code, 'PIZZA_NOT_QUEUED');
  }
  assert.equal(await stockLeft(), 98);
});

test('with stock for one pizza, only one of two pizzas starts', async () => {
  await setStock(2);
  const results = await Promise.allSettled([start('p1', 'k1'), start('p2', 'k2')]);

  assert.deepEqual(results.map(({ status }) => status).sort(), ['fulfilled', 'rejected']);
  assert.equal(results.find((r) => r.reason).reason.code, 'STOCK_INSUFFICIENT');
  assert.equal(await stockLeft(), 0);
  const order = await orderRepository.findByWorkItemId('p1');
  assert.equal(order.status, 'IN_PREPARATION');
  assert.deepEqual(
    order.workItems.map((w) => [w.status, w.stockDeducted, Boolean(w.execution)]).sort(),
    [
      ['IN_PROGRESS', true, true],
      ['QUEUED', false, false],
    ],
  );
});

test('a start refused for lack of stock changes nothing', async () => {
  await setStock(1);
  const before = await orderRepository.findByWorkItemId('p1');
  await assert.rejects(start('p1', 'k1'), { code: 'STOCK_INSUFFICIENT' });
  assert.deepEqual(await orderRepository.findByWorkItemId('p1'), before);
  assert.equal(await stockLeft(), 1);
});

/** Every pizza with the employee of p1: for p2 that departs from the plan. */
const startWithSameEmployee = (workItemId, idempotencyKey) =>
  service.startExecution({
    workItemId,
    employeeId: 'emp-p1',
    reason: 'Colleague on a break',
    userId: 'user-1',
    idempotencyKey,
  });
const endAssembly = (workItemId, executionId) =>
  progress.endAssembly({ workItemId, executionId, userId: 'user-1', idempotencyKey: null });
const busyWith = (workItemId) => ({
  code: 'EMPLOYEE_BUSY',
  details: { employeeId: 'emp-p1', workItemId },
});

test('BCK17: of simultaneous starts of two pizzas by one employee, exactly one is stored', async () => {
  await setStock(100);
  const results = await Promise.allSettled(
    Array.from({ length: 10 }, (_, i) => startWithSameEmployee(PIZZAS[i % 2], `k${i}`)),
  );

  const started = results.filter(({ status }) => status === 'fulfilled');
  assert.equal(started.length, 1);
  const { workItemId } = started[0].value.execution;
  for (const { reason } of results.filter((result) => result.reason)) {
    assert.ok(['EMPLOYEE_BUSY', 'PIZZA_NOT_QUEUED'].includes(reason.code), reason.code);
    if (reason.code === 'EMPLOYEE_BUSY') assert.equal(reason.details.workItemId, workItemId);
  }
  assert.equal(await stockLeft(), 98);
});

test('BCK17: the employee starts another pizza once the assembly has ended', async () => {
  await setStock(100);
  const { execution } = await startWithSameEmployee('p1', 'k1');
  await assert.rejects(startWithSameEmployee('p2', 'k2'), busyWith('p1'));
  assert.equal(await stockLeft(), 98);

  now = new Date(NOW.getTime() + 55_000);
  await endAssembly('p1', execution.id);
  assert.equal((await startWithSameEmployee('p2', 'k2')).created, true);
});

test('BCK17: an assembly that was open before this rule blocks its employee until it ends', async () => {
  await setStock(100);
  const { execution } = await startWithSameEmployee('p1', 'k1');
  await AssemblyEmployee.deleteMany({}); // as it was stored before the rule
  await assert.rejects(startWithSameEmployee('p2', 'k2'), busyWith('p1'));

  now = new Date(NOW.getTime() + 55_000);
  await endAssembly('p1', execution.id);
  assert.equal((await startWithSameEmployee('p2', 'k2')).created, true);
});

test('BCK17: an employee is freed by a refused start and recovered after a lost one', async () => {
  await setStock(1);
  await assert.rejects(start('p1', 'k1'), { code: 'STOCK_INSUFFICIENT' });
  assert.equal(await assemblyEmployeeRepository.findHolder('emp-p1'), null);

  await Stock.updateOne({ productId: DOUGH }, { quantity: 100 });
  // The process stopped after the reservation: no start was stored.
  await assemblyEmployeeRepository.reserve('emp-p1', {
    reservationId: 'lost',
    executionId: 'lost',
    workItemId: 'p1',
    reservedAt: NOW,
  });
  await assert.rejects(startWithSameEmployee('p2', 'k2'), busyWith('p1'));
  now = new Date(NOW.getTime() + 60_001);
  assert.equal((await startWithSameEmployee('p2', 'k2')).created, true);
});
