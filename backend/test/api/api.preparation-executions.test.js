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
async function setup(
  t,
  startExecution = async () => ({ created: true, execution: EXECUTION }),
  activityProgressService = {},
) {
  const service = { startExecution: mock.fn(startExecution) };
  const orderRepository = createRepositoryStub({
    findById: async () => null,
    listWorkItems: async () => [],
  });
  const app = createApp(loadConfig({ NODE_ENV: 'test', JWT_SECRET: TEST_JWT_SECRET }), {
    ...createAuthMocks(),
    preparationExecutionService: service,
    activityProgressService,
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

const PROGRESS = {
  id: EXECUTION.id,
  workItemId: PIZZA,
  planVersion: 7,
  activities: [
    {
      operationId: `${EXECUTION.id}:assembly`,
      stage: 'ASSEMBLY',
      status: 'COMPLETED',
      resource: { employeeId: 'emp-2' },
      startedAt: '2026-12-27T12:00:00.000Z',
      startedBy: PERSONAS.EMPLOYEE._id,
      endedAt: '2026-12-27T12:01:00.000Z',
      endedBy: PERSONAS.EMPLOYEE._id,
      planVersion: 7,
      differences: {
        startDelaySeconds: 0,
        endDelaySeconds: 5,
        plannedDurationSeconds: 55,
        actualDurationSeconds: 60,
        resources: ['DIFFERENT_EMPLOYEE'],
      },
    },
    {
      operationId: `${EXECUTION.id}:cooking`,
      stage: 'COOKING',
      status: 'PLANNED',
      resource: null,
      startedAt: null,
      startedBy: null,
      endedAt: null,
      endedBy: null,
      planVersion: null,
      differences: null,
    },
  ],
  completedAt: null,
};
const READ = `/pizza-queue/${PIZZA}/execution`;
const END_BODY = { executionId: EXECUTION.id };
const COOKING_BODY = { ...END_BODY, ovenId: 'oven-1', slot: 2 };
const EVENTS = [
  ['endAssembly', `/pizza-queue/${PIZZA}/assembly/end`, END_BODY],
  ['startCooking', `/pizza-queue/${PIZZA}/cooking/start`, COOKING_BODY],
  ['endCooking', `/pizza-queue/${PIZZA}/cooking/end`, END_BODY],
];

/** The whole application with a mocked progress service. */
async function setupProgress(t, record = async () => ({ created: true, execution: PROGRESS })) {
  const service = {
    endAssembly: mock.fn(record),
    startCooking: mock.fn(record),
    endCooking: mock.fn(record),
    findExecution: mock.fn(async () => PROGRESS),
  };
  const { call } = await setup(t, undefined, service);
  const recorded = () =>
    EVENTS.reduce((total, [method]) => total + service[method].mock.callCount(), 0);
  return { call, service, recorded };
}

test('BCK17 API: each event reaches its operation with the user of the session', async (t) => {
  const { call, service, recorded } = await setupProgress(t, async () => ({
    created: true,
    execution: {
      ...PROGRESS,
      request: { key: 'secret' },
      activities: PROGRESS.activities.map((a) => ({ ...a, endRequest: { key: 'secret' } })),
    },
  }));
  for (const [method, path, body] of EVENTS) {
    const res = await call('POST', path, { body });
    assert.equal(res.status, 200, method);
    assert.deepEqual(res.body, PROGRESS, `${method}: the Idempotency-Keys are never returned`);
    assert.deepEqual(service[method].mock.calls[0].arguments, [
      {
        ...body,
        workItemId: PIZZA,
        userId: PERSONAS.EMPLOYEE._id,
        idempotencyKey: KEY.toLowerCase(),
      },
    ]);
  }
  assert.equal(recorded(), 3);
});

test('BCK17 API: a retry has the same answer', async (t) => {
  const { call } = await setupProgress(t, async () => ({ created: false, execution: PROGRESS }));
  const [, path, body] = EVENTS[0];
  assert.deepEqual(await call('POST', path, { body }), { status: 200, body: PROGRESS });
});

test('BCK17 API: a refusal keeps its code and the current execution', async (t) => {
  for (const [status, code] of [
    [409, 'COOKING_ALREADY_STARTED'],
    [422, 'OVEN_NOT_FOUND'],
  ]) {
    const { call } = await setupProgress(t, async () => {
      throw new AppError('Refused.', status, { execution: PROGRESS }, code);
    });
    const [, path, body] = EVENTS[1];
    const res = await call('POST', path, { body });
    assert.deepEqual(res, {
      status,
      body: { error: { status, code, message: 'Refused.', details: { execution: PROGRESS } } },
    });
  }
});

test('BCK17 API: only authenticated staff record or read the progress', async (t) => {
  const { call, service, recorded } = await setupProgress(t);
  const requests = [...EVENTS.map(([, path, body]) => ['POST', path, body]), ['GET', READ]];
  for (const [method, path, body] of requests) {
    assert.equal((await call(method, path, { persona: 'GUEST', body })).status, 401, path);
    for (const persona of ['CUSTOMER', 'ADMINISTRATOR', 'NO_ROLES']) {
      assert.equal((await call(method, path, { persona, body })).status, 403, `${persona} ${path}`);
    }
  }
  assert.equal(recorded() + service.findExecution.mock.callCount(), 0);
  for (const [method, path, body] of requests) {
    assert.equal((await call(method, path, { persona: 'MANAGER', body })).status, 200, path);
  }
});

test('BCK17 API: invalid events are 400 and never reach the service', async (t) => {
  const { call, recorded } = await setupProgress(t);
  for (const [method, path, body] of EVENTS) {
    const cases = [
      [path.replace(PIZZA, 'p1'), {}, 'BAD_REQUEST'],
      [path, { key: null }, 'IDEMPOTENCY_KEY_REQUIRED'],
      [path, { body: { ...body, executionId: undefined } }, 'VALIDATION_ERROR'],
      [path, { body: { ...body, executionId: { $ne: null } } }, 'VALIDATION_ERROR'],
      // Never provided by the client.
      ...['startedAt', 'endedAt', 'endedBy', 'planVersion', 'userId', 'workItemId'].map((field) => [
        path,
        { body: { ...body, [field]: '1' } },
        'VALIDATION_ERROR',
      ]),
    ];
    for (const [target, options, code] of cases) {
      const res = await call('POST', target, { body, ...options });
      assert.deepEqual(
        [res.status, res.body.error.code],
        [400, code],
        `${method} ${JSON.stringify(options)}`,
      );
    }
  }
  const [, cooking] = EVENTS[1];
  for (const invalid of [{ slot: 0 }, { slot: 1.5 }, { slot: undefined }, { ovenId: ' ' }]) {
    const res = await call('POST', cooking, { body: { ...COOKING_BODY, ...invalid } });
    assert.equal(res.body.error.code, 'VALIDATION_ERROR', JSON.stringify(invalid));
  }
  for (const [, path] of [EVENTS[0], EVENTS[2]]) {
    const res = await call('POST', path, { body: COOKING_BODY });
    assert.equal(res.status, 400, 'the oven slot is only accepted when the cooking starts');
  }
  assert.equal(recorded(), 0);
});

test('BCK17 API: reading the execution records nothing', async (t) => {
  const { call, service, recorded } = await setupProgress(t);
  assert.deepEqual(await call('GET', READ), { status: 200, body: PROGRESS });
  assert.deepEqual(service.findExecution.mock.calls[0].arguments, [PIZZA]);
  assert.equal((await call('GET', '/pizza-queue/p1/execution')).status, 400);
  for (const [, path] of EVENTS) assert.equal((await call('GET', path)).status, 404);
  assert.equal(recorded(), 0);
});

test('BCK17 API: the progress is documented in every version', () => {
  const documented = (path) => Object.entries(path).map(([m, o]) => [m, Object.keys(o.responses)]);
  const refusals = ['400', '401', '403', '404', '409'];
  for (const version of SUPPORTED_API_VERSIONS) {
    const paths = openApiSpecs[version].paths;
    const of = (operation) => documented(paths[`/pizza-queue/{workItemId}/${operation}`]);
    assert.deepEqual(of('assembly/end'), [['post', ['200', ...refusals]]]);
    assert.deepEqual(of('cooking/start'), [['post', ['200', ...refusals, '422']]]);
    assert.deepEqual(of('cooking/end'), [['post', ['200', ...refusals]]]);
    assert.deepEqual(of('execution'), [['get', ['200', '400', '401', '403', '404']]]);
  }
});
