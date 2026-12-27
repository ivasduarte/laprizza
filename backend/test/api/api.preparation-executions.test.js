import assert from 'node:assert/strict';
import { once } from 'node:events';
import test, { mock } from 'node:test';
import { API_PREFIX, SUPPORTED_API_VERSIONS } from '../../src/api/api-versions.js';
import { openApiSpecs } from '../../src/api/openapi.js';
import { AppError } from '../../src/application/app-error.js';
import { createApp, loadConfig } from '../../src/index.js';
import {
  PERSONAS,
  TEST_JWT_SECRET,
  createAuthMocks,
  createRepositoryStub,
  tokenFor,
} from '../support/auth-fixtures.js';

const PIZZA = '6b0a3e2f8c1d4e5f6a7b8c9d-1-1';
const START = `/pizza-queue/${PIZZA}/start`;
const KEY = '0B7A5F3E-2C1D-4E8F-9A6B-123456789ABC';
const EXECUTION = {
  id: '6750a1b2c3d4e5f6a7b8c950',
  workItemId: PIZZA,
  planVersion: 7,
  startedAt: '2026-12-27T12:00:00.000Z',
  startedBy: PERSONAS.EMPLOYEE._id,
  employeeId: 'emp-2',
  departures: ['DIFFERENT_EMPLOYEE'],
  reason: 'Emp 1 is on a break',
};

/** The whole application, with real authentication and a mocked start service. */
async function setup(t, startExecution = async () => ({ created: true, execution: EXECUTION })) {
  const service = { startExecution: mock.fn(startExecution) };
  const orderRepository = createRepositoryStub({
    findById: async () => null,
    listWorkItems: async () => [],
  });
  const app = createApp(loadConfig({ NODE_ENV: 'test', JWT_SECRET: TEST_JWT_SECRET }), {
    ...createAuthMocks(),
    preparationExecutionService: service,
    orderRepository,
    pizzaComponentTypesRepository: createRepositoryStub({ findByIds: async () => [] }),
    preparationPlanRepository: createRepositoryStub(),
    activePlanControlRepository: createRepositoryStub({
      findControl: async () => ({ activePlanId: null }),
    }),
  });
  const server = app.listen(0);
  t.after(() => server.close());
  await once(server, 'listening');
  const call = async (
    method,
    path,
    { persona = 'EMPLOYEE', key = KEY, body = { employeeId: 'emp-2' } } = {},
  ) => {
    const headers = { 'Content-Type': 'application/json' };
    const token = tokenFor(persona);
    if (token) headers.Authorization = `Bearer ${token}`;
    if (key) headers['Idempotency-Key'] = key;
    const res = await fetch(`http://127.0.0.1:${server.address().port}${API_PREFIX}${path}`, {
      method,
      headers,
      body: method === 'GET' ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  return { call, calls: () => service.startExecution.mock.calls.map((c) => c.arguments[0]) };
}

test('BCK16 API: a start returns the execution with its departures', async (t) => {
  const { call, calls } = await setup(t, async () => ({
    created: true,
    execution: { ...EXECUTION, request: { key: 'secret' } },
  }));

  const res = await call('POST', START, {
    body: { employeeId: ' emp-2 ', reason: ' Emp 1 is on a break ' },
  });

  assert.equal(res.status, 201);
  assert.deepEqual(res.body, EXECUTION, 'the Idempotency-Key is never returned');
  assert.deepEqual(calls(), [
    {
      workItemId: PIZZA,
      employeeId: 'emp-2',
      reason: 'Emp 1 is on a break',
      userId: PERSONAS.EMPLOYEE._id,
      idempotencyKey: KEY.toLowerCase(),
    },
  ]);
});

test('BCK16 API: a retry is 200 with the same execution', async (t) => {
  const { call } = await setup(t, async () => ({ created: false, execution: EXECUTION }));
  const res = await call('POST', START);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, EXECUTION);
});

test('BCK16 API: a departure without a reason is 422 and lists the departures', async (t) => {
  const { call } = await setup(t, async () => {
    throw new AppError(
      'A reason is required to depart from the plan.',
      422,
      { departures: ['DIFFERENT_ORDER', 'OUTSIDE_TIME_TOLERANCE'] },
      'DEPARTURE_REASON_REQUIRED',
    );
  });
  const res = await call('POST', START);
  assert.equal(res.status, 422);
  assert.equal(res.body.error.code, 'DEPARTURE_REASON_REQUIRED');
  assert.deepEqual(res.body.error.details, {
    departures: ['DIFFERENT_ORDER', 'OUTSIDE_TIME_TOLERANCE'],
  });
});

test('BCK16 API: only authenticated staff can start a pizza', async (t) => {
  const { call, calls } = await setup(t);
  assert.equal((await call('POST', START, { persona: 'GUEST' })).status, 401);
  for (const persona of ['CUSTOMER', 'ADMINISTRATOR', 'NO_ROLES']) {
    assert.equal((await call('POST', START, { persona })).status, 403, persona);
  }
  assert.equal(calls().length, 0);
  assert.equal((await call('POST', START, { persona: 'MANAGER' })).status, 201);
});

test('BCK16 API: invalid requests are 400 and never reach the service', async (t) => {
  const { call, calls } = await setup(t);
  const cases = [
    ['/pizza-queue/p1/start', {}, 'BAD_REQUEST'],
    [START, { key: null }, 'IDEMPOTENCY_KEY_REQUIRED'],
    [START, { key: 'not-a-uuid' }, 'IDEMPOTENCY_KEY_REQUIRED'],
    [START, { body: {} }, 'VALIDATION_ERROR'],
    [START, { body: { employeeId: 'emp-1', reason: 'x'.repeat(501) } }, 'VALIDATION_ERROR'],
    // Never provided by the client.
    ...['startedAt', 'startedBy', 'planVersion'].map((field) => [
      START,
      { body: { employeeId: 'emp-1', [field]: '1' } },
      'VALIDATION_ERROR',
    ]),
  ];
  for (const [path, options, code] of cases) {
    const res = await call('POST', path, options);
    assert.deepEqual([res.status, res.body.error.code], [400, code], JSON.stringify(options));
  }
  assert.equal(calls().length, 0);
});

test('BCK16 API: no GET request starts an execution', async (t) => {
  const { call, calls } = await setup(t);
  assert.equal((await call('GET', START)).status, 404);
  for (const path of ['/pizza-queue', '/preparation-plans', `/preparation-plans/${EXECUTION.id}`]) {
    await call('GET', path);
  }
  assert.equal(calls().length, 0);
});

test('BCK16 API: the start is documented in every version, and only as a POST', () => {
  for (const version of SUPPORTED_API_VERSIONS) {
    const path = openApiSpecs[version].paths['/pizza-queue/{workItemId}/start'];
    assert.deepEqual(Object.keys(path), ['post']);
    assert.deepEqual(Object.keys(path.post.responses), [
      '200',
      '201',
      '400',
      '401',
      '403',
      '404',
      '409',
      '422',
    ]);
  }
});
