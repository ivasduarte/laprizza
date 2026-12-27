import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { API_PREFIX } from '../../src/api/api-versions.js';
import { createApp, loadConfig } from '../../src/index.js';
import Order from '../../src/infrastructure/orders/order.model.js';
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
 * Integration test (BCK16): the start endpoint as wired in index.js, over HTTP, with orders and
 * stock in a real MongoDB. The Active plan and the kitchen are fixed.
 */
const ORDER_ID = '6750a1b2c3d4e5f6a7b8c9d0';
const PIZZA = `${ORDER_ID}-1-1`;
const DOUGH = '6750a1b2c3d4e5f6a7b8c901';
const PLAN_ID = '6750a1b2c3d4e5f6a7b8c902';
const kitchen = {
  id: 'kitchen-1',
  resourceConfigVersion: 1,
  operationalResources: ['emp-1', 'emp-2'].map((id) => ({
    id,
    type: 'ASSEMBLY_EMPLOYEE',
    capacity: 1,
    availability: true,
  })),
  resourceAvailabilityOverrides: [],
  ruleVersions: [{ version: 1, sizeRules: [] }],
};
const activePlan = {
  id: PLAN_ID,
  planVersion: 7,
  planOrigin: new Date(),
  input: { snapshot: { kitchenConfiguration: kitchen, queue: { pizzas: [{ id: PIZZA }] } } },
  result: { activities: [{ pizzaId: PIZZA, assembly: { employeeId: 'emp-1', startOffset: 0 } }] },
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
      preparationPlanRepository: createRepositoryStub({ findPlanById: async () => activePlan }),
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

async function start(body, key = randomUUID()) {
  const url = `http://127.0.0.1:${server.address().port}${API_PREFIX}/pizza-queue/${PIZZA}/start`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${tokenFor('EMPLOYEE')}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': key,
    },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}
const stockLeft = async () => (await Stock.findOne({ productId: DOUGH }).lean()).quantity;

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
