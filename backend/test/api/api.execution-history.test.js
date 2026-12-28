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
import { executionId, ORDER_ID, pizzaId } from '../support/execution-history-fixtures.js';

const KEY = '0B7A5F3E-2C1D-4E8F-9A6B-123456789ABC';
const ENTRY = { id: executionId(1), workItemId: pizzaId(1), status: 'COMPLETED' };
const PAGE = { items: [ENTRY], page: 1, pageSize: 25, total: 1 };

const HISTORY = '/preparation-executions';
const DETAIL = `${HISTORY}/${ENTRY.id}`;
const COMPLETE = `/pizza-queue/${ENTRY.workItemId}/complete`;
const CORRECT = `${DETAIL}/corrections`;
const COMPLETE_BODY = { executionId: ENTRY.id };
const CORRECT_BODY = {
  revision: 0,
  reason: 'Recorded late',
  cooking: { endedAt: '2026-12-27T12:02:15Z' },
};

/** The whole application, with real authentication and a mocked history service. */
async function setup(t, overrides = {}) {
  const service = {
    searchExecutions: mock.fn(async () => PAGE),
    findExecution: mock.fn(async () => ENTRY),
    completePizza: mock.fn(async () => ENTRY),
    correctExecution: mock.fn(async () => ENTRY),
    ...overrides,
  };
  const app = createApp(loadConfig({ NODE_ENV: 'test', JWT_SECRET: TEST_JWT_SECRET }), {
    ...createAuthMocks(),
    executionHistoryService: service,
    orderRepository: createRepositoryStub(),
    preparationPlanRepository: createRepositoryStub(),
    activePlanControlRepository: createRepositoryStub(),
  });
  const server = app.listen(0);
  t.after(() => server.close());
  await once(server, 'listening');
  const call = async (method, path, { persona = 'MANAGER', key = KEY, body } = {}) => {
    const token = tokenFor(persona);
    const res = await fetch(`http://127.0.0.1:${server.address().port}${API_PREFIX}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(key ? { 'Idempotency-Key': key } : {}),
      },
      body: body && JSON.stringify(body),
    });
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  const argumentsOf = (name, index = 0) => service[name].mock.calls[index].arguments[0];
  const total = () => Object.values(service).reduce((sum, fn) => sum + fn.mock.callCount(), 0);
  return { call, service, argumentsOf, total };
}

test('BCK18 API: the completion uses the user of the session', async (t) => {
  const { call, argumentsOf } = await setup(t);
  const res = await call('POST', COMPLETE, { persona: 'EMPLOYEE', body: COMPLETE_BODY });
  assert.deepEqual(res, { status: 200, body: ENTRY });
  assert.deepEqual(argumentsOf('completePizza'), {
    workItemId: ENTRY.workItemId,
    executionId: ENTRY.id,
    userId: PERSONAS.EMPLOYEE._id,
    idempotencyKey: KEY.toLowerCase(),
  });
});

test('BCK18 API: a correction reaches the service with its times as dates', async (t) => {
  const { call, argumentsOf } = await setup(t);
  const body = { ...CORRECT_BODY, assembly: { startedAt: '2026-12-27T13:00:00.5+01:00' } };
  assert.equal((await call('POST', CORRECT, { body })).status, 200);
  assert.deepEqual(argumentsOf('correctExecution'), {
    revision: 0,
    reason: 'Recorded late',
    assembly: { startedAt: new Date('2026-12-27T12:00:00.500Z') },
    cooking: { endedAt: new Date('2026-12-27T12:02:15Z') },
    executionId: ENTRY.id,
    userId: PERSONAS.MANAGER._id,
    idempotencyKey: KEY.toLowerCase(),
  });
});

test('BCK18 API: the history accepts every filter and has a default page', async (t) => {
  const { call, argumentsOf } = await setup(t);
  assert.deepEqual(await call('GET', HISTORY), { status: 200, body: PAGE });
  assert.deepEqual(argumentsOf('searchExecutions'), { page: 1, pageSize: 25 });

  const query = new URLSearchParams({
    from: '2026-12-27T00:00:00+00:00',
    to: '2026-12-28T00:00:00Z',
    orderId: ORDER_ID,
    resourceId: 'oven-1',
    status: 'COMPLETED',
    page: '2',
    pageSize: '100',
  });
  assert.equal((await call('GET', `${HISTORY}?${query}`)).status, 200);
  assert.deepEqual(argumentsOf('searchExecutions', 1), {
    from: new Date('2026-12-27T00:00:00Z'),
    to: new Date('2026-12-28T00:00:00Z'),
    orderId: ORDER_ID,
    resourceId: 'oven-1',
    status: 'COMPLETED',
    page: 2,
    pageSize: 100,
  });
  assert.deepEqual(await call('GET', DETAIL), { status: 200, body: ENTRY });
});

test('BCK18 API: staff complete; only the Manager reads and corrects the history', async (t) => {
  const { call, total } = await setup(t);
  const history = [
    ['GET', HISTORY],
    ['GET', DETAIL],
    ['POST', CORRECT, CORRECT_BODY],
  ];
  const requests = [['POST', COMPLETE, COMPLETE_BODY], ...history];
  for (const [method, path, body] of requests) {
    assert.equal((await call(method, path, { persona: 'GUEST', body })).status, 401, path);
    for (const persona of ['CUSTOMER', 'ADMINISTRATOR', 'NO_ROLES']) {
      assert.equal((await call(method, path, { persona, body })).status, 403, `${persona} ${path}`);
    }
  }
  for (const [method, path, body] of history) {
    assert.equal((await call(method, path, { persona: 'EMPLOYEE', body })).status, 403, path);
  }
  assert.equal(total(), 0);

  assert.equal(
    (await call('POST', COMPLETE, { persona: 'EMPLOYEE', body: COMPLETE_BODY })).status,
    200,
  );
  for (const [method, path, body] of requests) {
    assert.equal((await call(method, path, { persona: 'MANAGER', body })).status, 200, path);
  }
});

test('BCK18 API: invalid requests are 400 and never reach the service', async (t) => {
  const { call, total } = await setup(t);
  const invalid = async (method, path, options, code = 'VALIDATION_ERROR') => {
    const res = await call(method, path, options);
    const label = `${method} ${path} ${JSON.stringify(options)}`;
    assert.deepEqual([res.status, res.body.error.code], [400, code], label);
  };

  await invalid('POST', '/pizza-queue/p1/complete', { body: COMPLETE_BODY }, 'BAD_REQUEST');
  await invalid('GET', `${HISTORY}/x`, {}, 'BAD_REQUEST');
  await invalid('POST', `${HISTORY}/x/corrections`, { body: CORRECT_BODY }, 'BAD_REQUEST');
  for (const [path, body] of [
    [COMPLETE, COMPLETE_BODY],
    [CORRECT, CORRECT_BODY],
  ]) {
    await invalid('POST', path, { key: null, body }, 'IDEMPOTENCY_KEY_REQUIRED');
    // Never provided by the client.
    for (const field of ['completedAt', 'completedBy', 'correctedAt', 'correctedBy', 'status']) {
      await invalid('POST', path, { body: { ...body, [field]: '1' } });
    }
  }
  await invalid('POST', COMPLETE, { body: {} });

  for (const body of [
    { ...CORRECT_BODY, cooking: undefined },
    { ...CORRECT_BODY, revision: undefined },
    { ...CORRECT_BODY, revision: -1 },
    { ...CORRECT_BODY, reason: '  ' },
    { ...CORRECT_BODY, reason: 'x'.repeat(501) },
    { ...CORRECT_BODY, cooking: {} },
    { ...CORRECT_BODY, cooking: { slot: 0 } },
    { ...CORRECT_BODY, cooking: { startedBy: 'x' } },
    { ...CORRECT_BODY, cooking: { ovenId: { $ne: null } } },
    // The offset is required: without it the time would depend on the server.
    { ...CORRECT_BODY, cooking: { endedAt: '2026-12-27T12:02:15' } },
    { ...CORRECT_BODY, cooking: { endedAt: '2026-13-27T12:02:15Z' } },
  ]) {
    await invalid('POST', CORRECT, { body });
  }

  for (const query of [
    'from=2026-12-27',
    'from=2026-12-28T00:00:00Z&to=2026-12-27T00:00:00Z',
    'from=2026-12-27T00:00:00Z&to=2026-12-27T00:00:00Z',
    'orderId=x',
    'status=QUEUED',
    'status=COMPLETED&status=IN_PROGRESS',
    'resourceId=',
    'resourceId[$ne]=x',
    'page=0',
    'pageSize=101',
    'other=1',
  ]) {
    await invalid('GET', `${HISTORY}?${query}`);
  }
  assert.equal(total(), 0);
});

test('BCK18 API: a refusal keeps its code and details', async (t) => {
  const details = { execution: ENTRY, pendingStages: ['COOKING'] };
  const { call } = await setup(t, {
    completePizza: mock.fn(async () => {
      throw new AppError('Not finished.', 409, details, 'ACTIVITIES_NOT_FINISHED');
    }),
  });
  assert.deepEqual(await call('POST', COMPLETE, { body: COMPLETE_BODY }), {
    status: 409,
    body: {
      error: { status: 409, code: 'ACTIVITIES_NOT_FINISHED', message: 'Not finished.', details },
    },
  });
});

test('BCK18 API: no completed execution can be replaced, changed or deleted directly', async (t) => {
  const { call, total } = await setup(t);
  for (const method of ['PUT', 'PATCH', 'DELETE']) {
    assert.equal((await call(method, DETAIL, { body: {} })).status, 404, method);
  }
  assert.equal(total(), 0);
});

test('BCK18 API: every operation is documented in every version', () => {
  for (const version of SUPPORTED_API_VERSIONS) {
    const { paths } = openApiSpecs[version];
    const statuses = (path, method) => Object.keys(paths[path][method].responses);
    assert.deepEqual(statuses('/pizza-queue/{workItemId}/complete', 'post'), [
      '200',
      '400',
      '401',
      '403',
      '404',
      '409',
    ]);
    assert.deepEqual(statuses(HISTORY, 'get'), ['200', '400', '401', '403']);
    assert.deepEqual(statuses(`${HISTORY}/{executionId}`, 'get'), [
      '200',
      '400',
      '401',
      '403',
      '404',
    ]);
    assert.deepEqual(statuses(`${HISTORY}/{executionId}/corrections`, 'post'), [
      '200',
      '400',
      '401',
      '403',
      '404',
      '409',
      '422',
    ]);
  }
});
