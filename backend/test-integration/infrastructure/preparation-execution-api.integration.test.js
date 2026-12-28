import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { API_PREFIX } from '../../src/api/api-versions.js';
import { createApp, loadConfig } from '../../src/index.js';
import Order from '../../src/infrastructure/orders/order.model.js';
import OvenSlot from '../../src/infrastructure/preparation-execution/oven-slot.model.js';
import Stock from '../../src/infrastructure/stock/stock.model.js';
import {
  PERSONAS,
  TEST_JWT_SECRET,
  createAuthMocks,
  createRepositoryStub,
  tokenFor,
} from '../../test/support/auth-fixtures.js';
import { startMongo, STARTUP_TIMEOUT_MS } from '../support/mongo-container.js';

/**
 * Integration test (BCK16, BCK17): the start and progress endpoints as wired in index.js, over
 * HTTP, with orders, stock and oven slots in a real MongoDB. The Active plan and the kitchen are
 * fixed.
 */
const ORDER_ID = '6750a1b2c3d4e5f6a7b8c9d0';
const PIZZA = `${ORDER_ID}-1-1`;
const DOUGH = '6750a1b2c3d4e5f6a7b8c901';
const PLAN_ID = '6750a1b2c3d4e5f6a7b8c902';
const kitchen = {
  id: 'kitchen-1',
  resourceConfigVersion: 1,
  operationalResources: [
    ...['emp-1', 'emp-2'].map((id) => ({
      id,
      type: 'ASSEMBLY_EMPLOYEE',
      capacity: 1,
      availability: true,
    })),
    { id: 'oven-1', type: 'OVEN', capacity: 2, availability: true },
  ],
  resourceAvailabilityOverrides: [],
  ruleVersions: [{ version: 1, sizeRules: [] }],
};
const activePlan = {
  id: PLAN_ID,
  planVersion: 7,
  planOrigin: new Date(),
  input: { snapshot: { kitchenConfiguration: kitchen, queue: { pizzas: [{ id: PIZZA }] } } },
  result: {
    activities: [
      {
        pizzaId: PIZZA,
        assembly: { employeeId: 'emp-1', startOffset: 0, endOffset: 55 },
        cooking: { ovenId: 'oven-1', slot: 1, startOffset: 55, endOffset: 135 },
      },
    ],
  },
};
let mongo;
let server;

before(
  async () => {
    mongo = await startMongo();
    await Stock.create({ productId: DOUGH, quantity: 10 });
    await Order.create({
      _id: ORDER_ID,
      owner: { type: 'GUEST' },
      submissionKey: 's1',
      requestHash: 'h1',
      status: 'CONFIRMED',
      confirmedAt: new Date(),
      deliveryType: 'NON_TABLE',
      group: { kind: 'ORDER', id: ORDER_ID },
      items: [
        {
          index: 0,
          kind: 'PREDEFINED',
          quantity: 1,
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
          lineTotal: 9,
        },
      ],
      total: 9,
      workItems: [
        {
          id: PIZZA,
          itemIndex: 0,
          unitIndex: 1,
          acceptanceSeq: 1,
          enqueuedAt: new Date(),
          status: 'QUEUED',
        },
      ],
    });
    const app = createApp(loadConfig({ NODE_ENV: 'test', JWT_SECRET: TEST_JWT_SECRET }), {
      ...createAuthMocks(),
      aiDataRepository: createRepositoryStub({
        getActiveKitchenConfiguration: async () => ({ _id: kitchen.id, content: kitchen }),
      }),
      preparationPlanRepository: createRepositoryStub({
        findPlanById: async () => activePlan,
        findPlanByVersion: async () => activePlan,
      }),
      activePlanControlRepository: createRepositoryStub({
        findControl: async () => ({ activePlanId: PLAN_ID }),
      }),
    });
    server = app.listen(0);
    await once(server, 'listening');
  },
  { timeout: STARTUP_TIMEOUT_MS },
);
after(async () => {
  server?.close();
  await mongo?.stop();
});

async function call(method, operation, body, key) {
  const url = `http://127.0.0.1:${server.address().port}${API_PREFIX}/pizza-queue/${PIZZA}/${operation}`;
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${tokenFor('EMPLOYEE')}`,
      'Content-Type': 'application/json',
      ...(key ? { 'Idempotency-Key': key } : {}),
    },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}
const start = (body, key = randomUUID()) => call('POST', 'start', body, key);
const record = (operation, body, key = randomUUID()) => call('POST', operation, body, key);
const read = () => call('GET', 'execution');
const stockLeft = async () => (await Stock.findOne({ productId: DOUGH }).lean()).quantity;

test('a pizza that has not started has no execution to read', async () => {
  const { status, body } = await read();
  assert.deepEqual([status, body.error.code], [404, 'EXECUTION_NOT_FOUND']);
});

test('departure without a reason, start, retry and second start over HTTP', async () => {
  const refused = await start({ employeeId: 'emp-2' });
  assert.equal(refused.body.error.code, 'DEPARTURE_REASON_REQUIRED');
  assert.equal(refused.status, 422);
  assert.deepEqual(refused.body.error.details, { departures: ['DIFFERENT_EMPLOYEE'] });
  assert.equal(await stockLeft(), 10);

  const key = randomUUID();
  const body = { employeeId: 'emp-2', reason: 'Emp 1 is on a break' };
  const started = await start(body, key);
  assert.equal(started.status, 201);
  const { id, startedAt, ...execution } = started.body;
  assert.match(id, /^[0-9a-f]{24}$/);
  assert.ok(Math.abs(Date.now() - new Date(startedAt)) < 60_000);
  assert.deepEqual(execution, {
    workItemId: PIZZA,
    planVersion: 7,
    startedBy: PERSONAS.EMPLOYEE._id,
    employeeId: 'emp-2',
    departures: ['DIFFERENT_EMPLOYEE'],
    reason: 'Emp 1 is on a break',
  });

  assert.deepEqual(await start(body, key), { status: 200, body: started.body });
  const reused = await start({ employeeId: 'emp-1' }, key);
  assert.deepEqual([reused.status, reused.body.error.code], [409, 'IDEMPOTENCY_KEY_REUSED']);
  const second = await start(body);
  assert.deepEqual([second.status, second.body.error.code], [409, 'PIZZA_NOT_QUEUED']);

  assert.equal(await stockLeft(), 8);
  const order = await Order.findById(ORDER_ID).lean();
  assert.deepEqual([order.status, order.workItems[0].status], ['IN_PREPARATION', 'IN_PROGRESS']);
});

test('assembly end, cooking start and cooking end over HTTP', async () => {
  const statuses = ({ body }) => body.activities.map(({ status }) => status);
  const code = ({ status, body }) => [status, body.error.code];
  const initial = await read();
  assert.deepEqual([initial.status, ...statuses(initial)], [200, 'IN_PROGRESS', 'PLANNED']);
  const executionId = initial.body.id;
  const oven = { executionId, ovenId: 'oven-1', slot: 2 };

  const early = await record('cooking/start', oven);
  assert.deepEqual(code(early), [409, 'ASSEMBLY_NOT_ENDED']);
  assert.deepEqual(early.body.error.details.execution, initial.body, 'nothing changed');

  const key = randomUUID();
  const assembled = await record('assembly/end', { executionId }, key);
  assert.deepEqual([assembled.status, ...statuses(assembled)], [200, 'COMPLETED', 'PLANNED']);
  assert.deepEqual(await record('assembly/end', { executionId }, key), assembled, 'a retry');
  assert.deepEqual(code(await record('assembly/end', { executionId })), [
    409,
    'ASSEMBLY_ALREADY_ENDED',
  ]);

  assert.deepEqual(code(await record('cooking/start', { ...oven, slot: 3 })), [
    422,
    'OVEN_SLOT_NOT_FOUND',
  ]);
  const simultaneous = await Promise.all([
    record('cooking/start', oven),
    record('cooking/start', oven),
  ]);
  assert.deepEqual(simultaneous.map(({ status }) => status).sort(), [200, 409]);
  const cooking = (await read()).body.activities[1];
  assert.deepEqual(
    [cooking.operationId, cooking.status, cooking.resource, cooking.startedBy],
    [`${executionId}:cooking`, 'IN_PROGRESS', { ovenId: 'oven-1', slot: 2 }, PERSONAS.EMPLOYEE._id],
  );
  assert.deepEqual(cooking.differences.resources, ['DIFFERENT_SLOT']);
  assert.equal(await OvenSlot.countDocuments({ 'active.executionId': executionId }), 1);

  const cooked = await record('cooking/end', { executionId });
  assert.deepEqual([cooked.status, ...statuses(cooked)], [200, 'COMPLETED', 'COMPLETED']);
  assert.deepEqual(await read(), cooked);
  assert.equal(await OvenSlot.countDocuments({ 'active.executionId': executionId }), 0);

  assert.equal(await stockLeft(), 8);
  const order = await Order.findById(ORDER_ID).lean();
  assert.deepEqual([order.status, order.workItems[0].status], ['IN_PREPARATION', 'IN_PROGRESS']);
});
