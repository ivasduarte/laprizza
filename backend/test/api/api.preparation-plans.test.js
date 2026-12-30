import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { AppError } from '../../src/application/app-error.js';
import { toSnapshotKitchenConfiguration } from '../../src/application/ai-data/ai-data.service.js';
import { permissionsFor } from '../../src/domain/auth/permissions.domain.js';
import { Roles } from '../../src/domain/users/users.domain.js';
import { errorHandler } from '../../src/api/middleware/error-handler.js';
import preparationPlansRouterFactory from '../../src/api/preparation-plans/preparation-plans.routes.js';
import {
  createApp,
  loadConfig,
  reconcilePreparationPlans,
  startAutomaticGeneration,
} from '../../src/index.js';
import { SUPPORTED_API_VERSIONS, apiPrefix } from '../../src/api/api-versions.js';
import { TEST_JWT_SECRET, createAuthMocks, tokenFor } from '../support/auth-fixtures.js';

const PLAN = '6750a1b2c3d4e5f6a7b8c901';
const ACTIVE = '6750a1b2c3d4e5f6a7b8c902';
const MANAGER = '6750a1b2c3d4e5f6a7b8c9ff';
const KEY = '0B7A5F3E-2C1D-4E8F-9A6B-123456789ABC';
const ORIGIN = '2026-12-08T12:01:30.000Z';

const plan = (overrides = {}) => ({
  id: PLAN,
  status: 'SAVED',
  generationMode: 'MANUAL',
  simulated: false,
  feasible: true,
  planOrigin: new Date(ORIGIN),
  validUntil: new Date(ORIGIN),
  expired: false,
  planVersion: 3,
  input: { pizzas: [] },
  result: { activities: [] },
  saveRequest: { key: KEY, userId: MANAGER, requestHash: 'secret-hash' },
  activationRequest: null,
  ...overrides,
});

function fakeService() {
  return {
    listPlans: mock.fn(async () => [plan({ input: undefined, result: undefined })]),
    getPlan: mock.fn(async () => plan()),
    getActivePlanId: mock.fn(async () => ACTIVE),
    savePlan: mock.fn(async () => plan()),
    activatePlan: mock.fn(async () => plan({ id: ACTIVE, status: 'ACTIVE' })),
  };
}

/** The router alone, with the principal of the given roles (no authentication needed). */
const STATUS = {
  enabled: true,
  changedAt: '2026-12-09T12:00:20.000Z',
  changedBy: MANAGER,
  nextSlotAt: '2026-12-09T12:01:00.000Z',
  lastSlot: null,
  lastStatus: null,
  lastErrorCode: null,
};

function fakeAutomatic() {
  return {
    getStatus: mock.fn(async () => STATUS),
    setEnabled: mock.fn(async () => ({ changed: true, previous: {}, status: STATUS })),
  };
}

async function start(
  roles = [Roles.MANAGER],
  service = fakeService(),
  automatic = null,
  generation = null,
  alert = null,
) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.principal = { guest: false, userId: MANAGER, roles, permissions: permissionsFor(roles) };
    next();
  });
  app.use(
    '/preparation-plans',
    preparationPlansRouterFactory({
      preparationPlanService: service,
      ...(automatic ? { automaticGenerationService: automatic } : {}),
      ...(generation ? { planGenerationService: generation } : {}),
      ...(alert ? { planningAlertService: alert } : {}),
    }),
  );
  app.use(errorHandler);
  const server = app.listen(0);
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/preparation-plans`;
  const send = async (method, path = '', { body, key } = {}) => {
    const headers = { 'Content-Type': 'application/json' };
    if (key) headers['Idempotency-Key'] = key;
    const res = await fetch(`${base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return {
      status: res.status,
      body: await res.json().catch(() => null),
      location: res.headers.get('location'),
      retryAfter: res.headers.get('retry-after'),
    };
  };
  return { service, send, close: () => server.close() };
}

const activation = { expectedActivePlanId: ACTIVE, reason: 'Lunch rush' };

test('BCK14 API: the list passes the filters and marks the Active plan', async (t) => {
  const { service, send, close } = await start();
  t.after(close);

  const res = await send('GET', '?status=SAVED&expired=false');

  assert.equal(res.status, 200);
  assert.deepEqual(service.listPlans.mock.calls[0].arguments, [
    { status: 'SAVED', expired: false },
  ]);
  assert.equal(res.body[0].id, PLAN);
  assert.equal(res.body[0].active, false);
  assert.equal('input' in res.body[0], false);
});

test('BCK14 API: invalid list filters are 400 VALIDATION_ERROR', async (t) => {
  const { service, send, close } = await start();
  t.after(close);

  for (const query of ['?status=DRAFT', '?expired=maybe', '?other=1']) {
    const res = await send('GET', query);
    assert.equal(res.status, 400, query);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR', query);
  }
  assert.equal(service.listPlans.mock.callCount(), 0);
});

test('BCK14 API: a plan is returned with its input and result, never with its keys', async (t) => {
  const { service, send, close } = await start();
  t.after(close);

  const res = await send('GET', `/${PLAN}`);

  assert.equal(res.status, 200);
  assert.deepEqual(service.getPlan.mock.calls[0].arguments, [PLAN]);
  assert.deepEqual(res.body.input, { pizzas: [] });
  assert.equal(res.body.validUntil, ORIGIN);
  assert.equal(res.body.active, false);
  assert.equal('saveRequest' in res.body, false);
  assert.equal('activationRequest' in res.body, false);
  assert.equal(JSON.stringify(res.body).includes('secret-hash'), false);
});

test('BCK14 API: the detail of the Active plan says it is Active', async (t) => {
  const service = fakeService();
  service.getPlan.mock.mockImplementation(async () => plan({ id: ACTIVE, status: 'ACTIVE' }));
  const { send, close } = await start([Roles.MANAGER], service);
  t.after(close);

  const res = await send('GET', `/${ACTIVE}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.active, true);
  assert.equal(service.getActivePlanId.mock.callCount(), 1);
});

test('BCK14 API: an invalid id is 400 and the errors of the service keep their status', async (t) => {
  const service = fakeService();
  service.getPlan.mock.mockImplementation(async () => {
    throw new AppError('Preparation plan not found.', 404, null, 'PLAN_NOT_FOUND');
  });
  const { send, close } = await start([Roles.MANAGER], service);
  t.after(close);

  assert.equal((await send('GET', '/not-an-id')).status, 400);
  const missing = await send('GET', `/${PLAN}`);
  assert.equal(missing.status, 404);
  assert.equal(missing.body.error.code, 'PLAN_NOT_FOUND');
});

test('BCK14 API: saving needs an Idempotency-Key and passes the user and the key', async (t) => {
  const { service, send, close } = await start();
  t.after(close);

  const missing = await send('POST', `/${PLAN}/save`);
  const invalid = await send('POST', `/${PLAN}/save`, { key: 'not-a-uuid' });
  const saved = await send('POST', `/${PLAN}/save`, { key: KEY });

  for (const res of [missing, invalid]) {
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'IDEMPOTENCY_KEY_REQUIRED');
  }
  assert.equal(saved.status, 200);
  assert.equal(saved.body.status, 'SAVED');
  assert.deepEqual(service.savePlan.mock.calls[0].arguments, [
    { planId: PLAN, userId: MANAGER, idempotencyKey: KEY.toLowerCase() },
  ]);
  assert.equal(service.savePlan.mock.callCount(), 1);
});

test('BCK14 API: activation passes the expected Active plan, the reason and the key', async (t) => {
  const { service, send, close } = await start();
  t.after(close);

  const res = await send('POST', `/${PLAN}/activate`, {
    key: KEY,
    body: { ...activation, reason: '  Lunch rush ', price: 0 },
  });
  const first = await send('POST', `/${PLAN}/activate`, {
    key: KEY,
    body: { expectedActivePlanId: null, reason: 'First plan' },
  });

  assert.equal(res.status, 200);
  assert.equal(res.body.active, true);
  assert.deepEqual(service.activatePlan.mock.calls[0].arguments, [
    {
      planId: PLAN,
      expectedActivePlanId: ACTIVE,
      reason: 'Lunch rush',
      userId: MANAGER,
      idempotencyKey: KEY.toLowerCase(),
    },
  ]);
  assert.equal(first.status, 200);
  assert.equal(service.activatePlan.mock.calls[1].arguments[0].expectedActivePlanId, null);
});

test('BCK14 API: an invalid activation is 400 and never reaches the service', async (t) => {
  const { service, send, close } = await start();
  t.after(close);

  for (const body of [
    {},
    { reason: 'Lunch rush' },
    { expectedActivePlanId: 'x', reason: 'Lunch rush' },
    { expectedActivePlanId: ACTIVE },
    { expectedActivePlanId: ACTIVE, reason: '   ' },
    { expectedActivePlanId: ACTIVE, reason: 'x'.repeat(501) },
  ]) {
    const res = await send('POST', `/${PLAN}/activate`, { key: KEY, body });
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal(res.body.error.code, 'VALIDATION_ERROR', JSON.stringify(body));
  }
  const noKey = await send('POST', `/${PLAN}/activate`, { body: activation });
  assert.equal(noKey.body.error.code, 'IDEMPOTENCY_KEY_REQUIRED');
  assert.equal(service.activatePlan.mock.callCount(), 0);
});

test('BCK14 API: a conflict of the service is returned with its code', async (t) => {
  const service = fakeService();
  service.activatePlan.mock.mockImplementation(async () => {
    throw new AppError('The Active plan changed.', 409, null, 'ACTIVE_PLAN_CHANGED');
  });
  const { send, close } = await start([Roles.MANAGER], service);
  t.after(close);

  const res = await send('POST', `/${PLAN}/activate`, { key: KEY, body: activation });

  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, 'ACTIVE_PLAN_CHANGED');
});

test('BCK14 API: staff consult the plans but cannot save or activate them', async (t) => {
  const { service, send, close } = await start([Roles.EMPLOYEE]);
  t.after(close);

  assert.equal((await send('GET')).status, 200);
  assert.equal((await send('GET', `/${PLAN}`)).status, 200);
  const save = await send('POST', `/${PLAN}/save`, { key: KEY });
  const activate = await send('POST', `/${PLAN}/activate`, { key: KEY, body: activation });

  for (const res of [save, activate]) {
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'FORBIDDEN');
  }
  assert.equal(service.savePlan.mock.callCount(), 0);
  assert.equal(service.activatePlan.mock.callCount(), 0);
});

test('BCK14 API: Customers and Administrators cannot read the plans', async (t) => {
  for (const roles of [[Roles.CUSTOMER], [Roles.ADMINISTRATOR]]) {
    const { send, close } = await start(roles);
    t.after(close);
    assert.equal((await send('GET')).status, 403, roles.join());
  }
});

test('BCK14 API: errors of the list and of saving are passed to the error handler', async (t) => {
  const service = fakeService();
  service.listPlans.mock.mockImplementation(async () => {
    throw new Error('Database offline');
  });
  service.savePlan.mock.mockImplementation(async () => {
    throw new AppError('Reused.', 409, null, 'IDEMPOTENCY_KEY_REUSED');
  });
  const { send, close } = await start([Roles.MANAGER], service);
  t.after(close);
  const consoleError = t.mock.method(console, 'error', () => {});

  const list = await send('GET');
  const save = await send('POST', `/${PLAN}/save`, { key: KEY });

  assert.equal(list.status, 500);
  assert.equal(JSON.stringify(list.body).includes('Database offline'), false);
  assert.equal(consoleError.mock.callCount(), 1);
  assert.equal(save.status, 409);
  assert.equal(save.body.error.code, 'IDEMPOTENCY_KEY_REUSED');
});

test('BCK14 API: the plans are served in every API version, as the BCK12 orders', async (t) => {
  const service = fakeService();
  const app = createApp(loadConfig({ NODE_ENV: 'test', JWT_SECRET: TEST_JWT_SECRET }), {
    ...createAuthMocks(),
    preparationPlanService: service,
  });
  const server = app.listen(0);
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;

  for (const version of SUPPORTED_API_VERSIONS) {
    const url = `${base}${apiPrefix(version)}/preparation-plans`;
    const manager = await fetch(url, {
      headers: { Authorization: `Bearer ${tokenFor('MANAGER')}` },
    });
    const guest = await fetch(url);
    assert.equal(manager.status, 200, version);
    assert.equal(guest.status, 401, version);
  }
  assert.equal(service.listPlans.mock.callCount(), SUPPORTED_API_VERSIONS.length);
});

test('BCK14: start-up reconciles the plan states and never stops the API on a failure', async () => {
  const logger = { error: mock.fn() };
  const done = { reconcileWithControl: async () => ({ activated: 1, superseded: 2 }) };
  const failing = {
    reconcileWithControl: async () => {
      throw new Error('Database offline');
    },
  };

  assert.deepEqual(await reconcilePreparationPlans(done, logger), { activated: 1, superseded: 2 });
  assert.equal(await reconcilePreparationPlans(failing, logger), null);
  assert.match(logger.error.mock.calls[0].arguments[0], /could not reconcile the plan states/);
});

test('BCK14 (D10): the Manager reads the automatic generation option', async (t) => {
  const automatic = fakeAutomatic();
  const { service, send, close } = await start([Roles.MANAGER], fakeService(), automatic);
  t.after(close);

  const res = await send('GET', '/automatic-generation');

  assert.equal(res.status, 200);
  assert.deepEqual(res.body, STATUS);
  // The fixed path is not taken as a plan id.
  assert.equal(service.getPlan.mock.callCount(), 0);
});

test('BCK14 (D10): the Manager turns the option on or off with its user id', async (t) => {
  const automatic = fakeAutomatic();
  const { send, close } = await start([Roles.MANAGER], fakeService(), automatic);
  t.after(close);

  const res = await send('PUT', '/automatic-generation', { body: { enabled: false, other: 1 } });

  assert.equal(res.status, 200);
  assert.deepEqual(res.body, STATUS);
  assert.deepEqual(automatic.setEnabled.mock.calls[0].arguments, [
    { enabled: false, userId: MANAGER },
  ]);
});

test('BCK14 (D10): an invalid option is 400 and never reaches the service', async (t) => {
  const automatic = fakeAutomatic();
  const { send, close } = await start([Roles.MANAGER], fakeService(), automatic);
  t.after(close);

  for (const body of [{}, { enabled: 'true' }, { enabled: 1 }, { enabled: null }]) {
    const res = await send('PUT', '/automatic-generation', { body });
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal(res.body.error.code, 'VALIDATION_ERROR', JSON.stringify(body));
  }
  assert.equal(automatic.setEnabled.mock.callCount(), 0);
});

test('BCK14 (D10): staff cannot read or change the automatic generation option', async (t) => {
  const automatic = fakeAutomatic();
  const { send, close } = await start([Roles.EMPLOYEE], fakeService(), automatic);
  t.after(close);

  assert.equal((await send('GET', '/automatic-generation')).status, 403);
  assert.equal(
    (await send('PUT', '/automatic-generation', { body: { enabled: true } })).status,
    403,
  );
  assert.equal(automatic.getStatus.mock.callCount(), 0);
  assert.equal(automatic.setEnabled.mock.callCount(), 0);
});

test('BCK14 (D10): errors of the automatic generation service go to the error handler', async (t) => {
  const automatic = fakeAutomatic();
  automatic.getStatus.mock.mockImplementation(async () => {
    throw new AppError('Unavailable.', 503, null, 'SERVICE_UNAVAILABLE');
  });
  automatic.setEnabled.mock.mockImplementation(async () => {
    throw new AppError('Unavailable.', 503, null, 'SERVICE_UNAVAILABLE');
  });
  const { send, close } = await start([Roles.MANAGER], fakeService(), automatic);
  t.after(close);
  const consoleError = t.mock.method(console, 'error', () => {});

  assert.equal((await send('GET', '/automatic-generation')).status, 503);
  assert.equal(
    (await send('PUT', '/automatic-generation', { body: { enabled: true } })).status,
    503,
  );
  assert.equal(consoleError.mock.callCount(), 2);
});

test('BCK14 (D10): without its service, the router has no automatic generation routes', async (t) => {
  const { send, close } = await start();
  t.after(close);

  // Taken by /:id, whose id is invalid.
  assert.equal((await send('GET', '/automatic-generation')).status, 400);
  assert.equal(
    (await send('PUT', '/automatic-generation', { body: { enabled: true } })).status,
    404,
  );
});

test('BCK14 (D10): the app mounts the automatic generation option in every API version', async (t) => {
  const app = createApp(loadConfig({ NODE_ENV: 'test', JWT_SECRET: TEST_JWT_SECRET }), {
    ...createAuthMocks(),
    planGenerationRepository: { findLastGeneration: async () => null },
  });
  const server = app.listen(0);
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const headers = { Authorization: `Bearer ${tokenFor('MANAGER')}` };

  for (const version of SUPPORTED_API_VERSIONS) {
    const res = await fetch(`${base}${apiPrefix(version)}/preparation-plans/automatic-generation`, {
      headers,
    });
    assert.equal(res.status, 200, version);
    // Always off when the back end starts.
    assert.equal((await res.json()).enabled, false, version);
  }
  assert.ok(app.locals.automaticGenerationService);
});

test('BCK14 (D10): the app generates and stores an automatic plan in its slot', async (t) => {
  t.mock.method(console, 'info', () => {});
  const schedulePlanningService = {
    calculatePlan: mock.fn(async ({ algorithm, planOriginFor }) => {
      const snapshotAt = new Date('2026-12-13T12:00:00.000Z');
      return {
        snapshotAt,
        planOrigin: planOriginFor(snapshotAt),
        input: {
          request: { algorithm },
          snapshot: {
            meta: { snapshotId: 'snap-1' },
            kitchenConfiguration: { id: 'kc-1', resourceConfigVersion: 1 },
            queue: { pizzas: [{ id: 'p1' }] },
          },
        },
        result: {
          dispatchSequence: ['p1'],
          activities: [{ pizzaId: 'p1' }],
          diagnostics: { feasible: true },
        },
      };
    }),
  };
  let activePlanId = null;
  const preparationPlanRepository = {
    createPlan: mock.fn(async () => ({ id: PLAN })),
    findPlanById: async () => ({
      id: ACTIVE,
      input: { snapshot: { queue: { pizzas: [{ id: 'p1' }] } } },
    }),
  };
  const planGenerationRepository = {
    findLastGeneration: async () => null,
    reserveSlot: mock.fn(async () => ({ status: 'RUNNING' })),
    finishGeneration: mock.fn(async () => ({})),
  };
  const app = createApp(loadConfig({ NODE_ENV: 'test', JWT_SECRET: TEST_JWT_SECRET }), {
    ...createAuthMocks(),
    schedulePlanningService,
    preparationPlanRepository,
    planGenerationRepository,
    activePlanControlRepository: { findControl: async () => ({ activePlanId }) },
    orderRepository: {
      listOrdersWithQueuedPizzas: async () => [
        {
          id: 'o1',
          confirmedAt: new Date('2026-12-13T11:59:00.000Z'),
          deliveryMarker: null,
          pizzas: [{ id: 'p1', status: 'QUEUED', acceptanceSeq: 1 }],
        },
      ],
    },
  });
  const automatic = app.locals.automaticGenerationService;
  t.after(() => automatic.stop());

  await automatic.setEnabled({ enabled: true, userId: MANAGER });
  // The Active plan already has the only queued pizza: there is nothing new to plan.
  activePlanId = ACTIVE;
  assert.equal(await automatic.runSlot(new Date('2026-12-13T11:59:00.000Z')), 'NO_WAITING_ORDERS');
  assert.equal(planGenerationRepository.reserveSlot.mock.callCount(), 0);
  activePlanId = null;
  assert.equal(await automatic.runSlot(new Date('2026-12-13T12:00:00.000Z')), 'CREATED');

  const [stored] = preparationPlanRepository.createPlan.mock.calls[0].arguments;
  const [reserved] = planGenerationRepository.reserveSlot.mock.calls[0].arguments;
  assert.equal(stored.generationMode, 'AUTOMATIC');
  assert.equal(stored.algorithm.name, 'baseline');
  assert.equal(stored.correlationId, reserved.correlationId);
  assert.ok(
    schedulePlanningService.calculatePlan.mock.calls[0].arguments[0].signal instanceof AbortSignal,
  );
  const [finished] = planGenerationRepository.finishGeneration.mock.calls[0].arguments;
  assert.equal(finished.status, 'CREATED');
  assert.equal(finished.planId, PLAN);
});

test('BCK14 (D10): start-up checks interrupted generations and never stops the API on a failure', async () => {
  const logger = { error: mock.fn() };

  assert.equal(await startAutomaticGeneration({ start: async () => 2 }, logger), 2);
  const failing = {
    start: async () => {
      throw new Error('Database offline');
    },
  };
  assert.equal(await startAutomaticGeneration(failing, logger), null);
  assert.match(logger.error.mock.calls[0].arguments[0], /could not check interrupted generations/);
});

function fakeGeneration(created = true) {
  return {
    generateManualPlan: mock.fn(async () => ({
      plan: plan({
        status: 'PROPOSED',
        planVersion: null,
        saveRequest: null,
        generationRequest: { key: KEY, userId: MANAGER, requestHash: 'secret-hash' },
      }),
      created,
    })),
  };
}

const startGeneration = (generation = fakeGeneration(), roles = [Roles.MANAGER]) =>
  start(roles, fakeService(), null, generation);

test('BCK14 API: the Manager generates a plan with the chosen algorithm and horizon', async (t) => {
  const generation = fakeGeneration();
  const { send, close } = await startGeneration(generation);
  t.after(close);
  const body = {
    algorithm: { name: 'exhaustive', parameters: { timeLimitSeconds: 30 } },
    horizonSeconds: 600,
  };

  const res = await send('POST', '', { body, key: KEY });

  assert.equal(res.status, 201);
  assert.equal(res.location, `/preparation-plans/${PLAN}`);
  assert.equal(res.body.id, PLAN);
  assert.equal(res.body.status, 'PROPOSED');
  assert.equal(res.body.active, false);
  assert.ok(res.body.input && res.body.result);
  assert.equal(JSON.stringify(res.body).includes('secret-hash'), false);

  const [params] = generation.generateManualPlan.mock.calls[0].arguments;
  const { correlationId, ...rest } = params;
  assert.deepEqual(rest, { ...body, userId: MANAGER, idempotencyKey: KEY.toLowerCase() });
  assert.match(correlationId, /^[0-9a-f-]{36}$/);
});

test('AI12: a plan can be generated with each heuristic', async (t) => {
  const generation = fakeGeneration();
  const { send, close } = await startGeneration(generation);
  t.after(close);
  const algorithms = [
    { name: 'constructive', parameters: {} },
    { name: 'insertion-local-search', parameters: { maxEvaluations: 500, timeLimitSeconds: 30 } },
    { name: 'best-of-both', parameters: { maxEvaluations: 500, timeLimitSeconds: 30 } },
  ];

  for (const algorithm of algorithms) {
    assert.equal((await send('POST', '', { body: { algorithm }, key: KEY })).status, 201);
  }
  const received = generation.generateManualPlan.mock.calls.map((c) => c.arguments[0].algorithm);
  assert.deepEqual(received, algorithms);
});

test('BCK14 API: without options, a plan uses baseline and a 30 minute horizon', async (t) => {
  const generation = fakeGeneration();
  const { send, close } = await startGeneration(generation);
  t.after(close);

  for (const body of [undefined, {}, { algorithm: { name: 'baseline' } }]) {
    assert.equal((await send('POST', '', { body, key: KEY })).status, 201);
  }
  for (const { arguments: args } of generation.generateManualPlan.mock.calls) {
    assert.deepEqual(args[0].algorithm, { name: 'baseline', parameters: {} });
    assert.equal(args[0].horizonSeconds, 1800);
  }
});

test('BCK14 API: a retried generation is 200 with the same plan, without Location', async (t) => {
  const { send, close } = await startGeneration(fakeGeneration(false));
  t.after(close);

  const res = await send('POST', '', { body: {}, key: KEY });
  assert.equal(res.status, 200);
  assert.equal(res.body.id, PLAN);
  assert.equal(res.location, null);
});

test('BCK14 API: an invalid generation is 400 and never reaches the service', async (t) => {
  const generation = fakeGeneration();
  const { send, close } = await startGeneration(generation);
  t.after(close);
  const exhaustive = (timeLimitSeconds) => ({
    algorithm: { name: 'exhaustive', parameters: { timeLimitSeconds } },
  });

  const invalid = [
    { algorithm: { name: 'magic' } },
    { algorithm: {} },
    { algorithm: { name: 'baseline', parameters: { timeLimitSeconds: 5 } } },
    exhaustive(0),
    exhaustive(31), // more than the time reserved for the calculation
    exhaustive(1.5),
    { algorithm: { name: 'constructive', parameters: { timeLimitSeconds: 5 } } },
    { algorithm: { name: 'insertion-local-search', parameters: { timeLimitSeconds: 31 } } },
    { algorithm: { name: 'insertion-local-search', parameters: { maxEvaluations: 0 } } },
    { horizonSeconds: 59 },
    { horizonSeconds: 14401 },
    { horizonSeconds: 90.5 },
    { horizon: 600 },
  ];
  for (const body of invalid) {
    const res = await send('POST', '', { body, key: KEY });
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal(res.body.error.code, 'VALIDATION_ERROR', JSON.stringify(body));
  }
  for (const key of [undefined, 'not-a-uuid']) {
    const res = await send('POST', '', { body: {}, key });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'IDEMPOTENCY_KEY_REQUIRED');
  }
  assert.equal(generation.generateManualPlan.mock.callCount(), 0);

  for (const horizonSeconds of [60, 14400]) {
    assert.equal((await send('POST', '', { body: { horizonSeconds }, key: KEY })).status, 201);
  }
});

test('BCK14 API: only the Manager generates plans', async (t) => {
  for (const role of [Roles.EMPLOYEE, Roles.CUSTOMER, Roles.ADMINISTRATOR]) {
    const generation = fakeGeneration();
    const { send, close } = await startGeneration(generation, [role]);
    t.after(close);
    assert.equal((await send('POST', '', { body: {}, key: KEY })).status, 403, role);
    assert.equal(generation.generateManualPlan.mock.callCount(), 0, role);
  }
});

test('BCK14 API: generation errors keep their status, and a 503 says when to retry', async (t) => {
  const generation = fakeGeneration();
  const { send, close } = await startGeneration(generation);
  t.after(close);
  t.mock.method(console, 'error', () => {});
  const unavailable = new AppError('Down.', 503, { reason: 'x' }, 'AI_SERVICE_UNAVAILABLE');
  unavailable.retryAfterSeconds = 5;

  const cases = [
    [new AppError('Nothing.', 409, null, 'NO_PENDING_PIZZAS'), 409, 'NO_PENDING_PIZZAS'],
    [new AppError('Incomplete.', 422, null, 'AI_INVALID_DATA'), 422, 'AI_INVALID_DATA'],
    [unavailable, 503, 'SERVICE_UNAVAILABLE'],
    [new AppError('Slow.', 504, null, 'AI_SERVICE_TIMEOUT'), 504, 'GATEWAY_TIMEOUT'],
  ];
  for (const [error, status, code] of cases) {
    generation.generateManualPlan.mock.mockImplementationOnce(async () => {
      throw error;
    });
    const res = await send('POST', '', { body: {}, key: KEY });
    assert.equal(res.status, status);
    assert.equal(res.body.error.code, code);
    assert.equal(res.retryAfter, status === 503 ? '5' : null);
  }
});

test('BCK14 API: without its service, the router does not generate plans', async (t) => {
  const { send, close } = await start();
  t.after(close);
  assert.equal((await send('POST', '', { body: {}, key: KEY })).status, 404);
});

test('BCK14 API: the app generates plans in every API version', async (t) => {
  const generation = fakeGeneration();
  const app = createApp(loadConfig({ NODE_ENV: 'test', JWT_SECRET: TEST_JWT_SECRET }), {
    ...createAuthMocks(),
    planGenerationService: generation,
    preparationPlanService: fakeService(),
  });
  const server = app.listen(0);
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  await once(server, 'listening');

  for (const version of SUPPORTED_API_VERSIONS) {
    const path = `${apiPrefix(version)}/preparation-plans`;
    const res = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenFor('MANAGER')}`, 'Idempotency-Key': KEY },
    });
    assert.equal(res.status, 201, version);
    assert.equal(res.headers.get('location'), `${path}/${PLAN}`);
  }
  assert.equal(generation.generateManualPlan.mock.callCount(), SUPPORTED_API_VERSIONS.length);
});

test('BCK14 API: the app checks the current kitchen and pizzas before an activation', async (t) => {
  const kitchen = { _id: 'kc-1', name: 'Kitchen', content: { resourceConfigVersion: 1 } };
  let currentKitchen = kitchen;
  let pizzaStatus = 'QUEUED';
  const saved = plan({
    planOrigin: new Date(Date.now() + 60_000),
    input: {
      snapshot: {
        kitchenConfiguration: toSnapshotKitchenConfiguration(kitchen),
        queue: { groups: [{ id: 'g1', orderId: 'o1' }], pizzas: [{ id: 'o1-1' }] },
      },
    },
  });
  const activePlanControlRepository = {
    findControl: async () => ({ activePlanId: null }),
    replaceActivePlan: mock.fn(async () => ({ activePlanId: PLAN })),
  };
  const app = createApp(loadConfig({ NODE_ENV: 'test', JWT_SECRET: TEST_JWT_SECRET }), {
    ...createAuthMocks(),
    activePlanControlRepository,
    preparationPlanRepository: {
      findPlanById: async () => saved,
      findPlanByRequest: async () => null,
      markActive: async () => ({ ...saved, status: 'ACTIVE' }),
      listPlans: async () => [],
    },
    aiDataRepository: { getActiveKitchenConfiguration: async () => currentKitchen },
    orderRepository: {
      listWorkItemStates: async () => [
        { id: 'o1-1', status: pizzaStatus, orderStatus: 'CONFIRMED' },
      ],
    },
  });
  const server = app.listen(0);
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  await once(server, 'listening');
  const [version] = SUPPORTED_API_VERSIONS;
  const url = `http://127.0.0.1:${server.address().port}${apiPrefix(version)}/preparation-plans/${PLAN}/activate`;
  const activate = async () => {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenFor('MANAGER')}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': KEY,
      },
      body: JSON.stringify({ expectedActivePlanId: null, reason: 'Lunch rush' }),
    });
    return { status: res.status, body: await res.json() };
  };

  currentKitchen = { ...kitchen, content: { resourceConfigVersion: 2 } };
  const kitchenChanged = await activate();
  assert.equal(kitchenChanged.status, 409);
  assert.equal(kitchenChanged.body.error.code, 'STALE_PLAN');
  assert.deepEqual(kitchenChanged.body.error.details, { reason: 'kitchen_changed' });

  currentKitchen = kitchen;
  pizzaStatus = 'IN_PROGRESS';
  const pizzaStarted = await activate();
  assert.equal(pizzaStarted.status, 409);
  assert.deepEqual(pizzaStarted.body.error.details, {
    reason: 'pizzas_not_waiting',
    pizzaIds: ['o1-1'],
  });
  assert.equal(activePlanControlRepository.replaceActivePlan.mock.callCount(), 0);

  pizzaStatus = 'QUEUED';
  const activated = await activate();
  assert.equal(activated.status, 200);
  assert.equal(activated.body.status, 'ACTIVE');
  assert.equal(activePlanControlRepository.replaceActivePlan.mock.callCount(), 1);
});

const ALERT = {
  active: true,
  reason: 'WAIT_TIME',
  waitingOrders: 2,
  oldestOrder: {
    id: PLAN,
    deliveryMarker: 'M07',
    confirmedAt: '2026-12-14T12:00:00.000Z',
    waitingSeconds: 200,
  },
  minOrders: 5,
  maxWaitSeconds: 180,
  latestValidPlanId: null,
};
const fakeAlert = () => ({ getAlert: mock.fn(async () => ALERT) });

const startAlert = ({
  roles = [Roles.MANAGER],
  automatic = fakeAutomatic(),
  alert = fakeAlert(),
} = {}) => start(roles, fakeService(), automatic, null, alert);

test('BCK14 API: the Manager reads the alert with the state of the automatic generation', async (t) => {
  const { service, send, close } = await startAlert();
  t.after(close);

  const res = await send('GET', '/planning-alert');

  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { ...ALERT, automaticGeneration: STATUS });
  // It is not taken for the id of a plan.
  assert.equal(service.getPlan.mock.callCount(), 0);
});

test('BCK14 API: only the Manager reads the alert', async (t) => {
  for (const role of [Roles.EMPLOYEE, Roles.CUSTOMER, Roles.ADMINISTRATOR]) {
    const alert = fakeAlert();
    const { send, close } = await startAlert({ roles: [role], alert });
    t.after(close);
    assert.equal((await send('GET', '/planning-alert')).status, 403, role);
    assert.equal(alert.getAlert.mock.callCount(), 0, role);
  }
});

test('BCK14 API: errors of the alert and of the generation state go to the error handler', async (t) => {
  t.mock.method(console, 'error', () => {});
  const offline = async () => {
    throw new Error('Database offline');
  };
  const cases = [
    { alert: { getAlert: offline } },
    { automatic: { ...fakeAutomatic(), getStatus: offline } },
  ];
  for (const params of cases) {
    const { send, close } = await startAlert(params);
    t.after(close);
    const res = await send('GET', '/planning-alert');
    assert.equal(res.status, 500);
    assert.equal(JSON.stringify(res.body).includes('offline'), false);
  }
});

test('BCK14 API: without its service, the router has no alert route', async (t) => {
  const { send, close } = await start();
  t.after(close);
  assert.equal((await send('GET', '/planning-alert')).status, 400); // taken by /:id
});

test('BCK14 API: the app calculates the alert from its data in every API version', async (t) => {
  const order = (id, pizzaId, secondsAgo) => ({
    id,
    confirmedAt: new Date(Date.now() - secondsAgo * 1000),
    deliveryMarker: null,
    pizzas: [{ id: pizzaId, status: 'QUEUED', acceptanceSeq: 1 }],
  });
  const app = createApp(loadConfig({ NODE_ENV: 'test', JWT_SECRET: TEST_JWT_SECRET }), {
    ...createAuthMocks(),
    planGenerationRepository: { findLastGeneration: async () => null },
    orderRepository: {
      listOrdersWithQueuedPizzas: async () => [
        order('planned', 'p1', 900),
        order('waiting', 'p2', 200),
      ],
    },
    activePlanControlRepository: { findControl: async () => ({ activePlanId: ACTIVE }) },
    preparationPlanRepository: {
      findPlanById: async () => ({
        id: ACTIVE,
        input: { snapshot: { queue: { pizzas: [{ id: 'p1' }] } } },
      }),
      listPlans: async () => [plan({ id: PLAN, status: 'SAVED' })],
    },
  });
  const server = app.listen(0);
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  await once(server, 'listening');

  for (const version of SUPPORTED_API_VERSIONS) {
    const url = `http://127.0.0.1:${server.address().port}${apiPrefix(version)}/preparation-plans/planning-alert`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${tokenFor('MANAGER')}` } });
    const body = await res.json();
    assert.equal(res.status, 200, version);
    assert.equal(body.reason, 'WAIT_TIME');
    assert.equal(body.waitingOrders, 1);
    assert.equal(body.oldestOrder.id, 'waiting');
    assert.equal(body.latestValidPlanId, PLAN);
    assert.equal(body.automaticGeneration.enabled, false);
  }
});

test('BCK14: the app e-mails the Managers about its waiting orders, once', async () => {
  const told = new Set();
  const emailService = { send: mock.fn(async () => {}) };
  const app = createApp(loadConfig({ NODE_ENV: 'test', JWT_SECRET: TEST_JWT_SECRET }), {
    ...createAuthMocks(),
    emailService,
    listManagerEmails: async () => ['manager@laprizza.pt'],
    planningAlertNoticeRepository: {
      startNotice: async ({ reason }) => !told.has(reason) && Boolean(told.add(reason)),
      endNotice: async ({ reason }) => told.delete(reason),
    },
    orderRepository: {
      listOrdersWithQueuedPizzas: async () => [
        {
          id: 'o1',
          confirmedAt: new Date(Date.now() - 200_000),
          deliveryMarker: 'M07',
          pizzas: [{ id: 'p1', status: 'QUEUED', acceptanceSeq: 1 }],
        },
      ],
    },
    activePlanControlRepository: { findControl: async () => ({ activePlanId: null }) },
    preparationPlanRepository: { listPlans: async () => [] },
  });

  assert.equal(await app.locals.planningAlertNotifier.check(), 1);
  assert.equal(await app.locals.planningAlertNotifier.check(), 0);

  const [message] = emailService.send.mock.calls[0].arguments;
  assert.equal(message.to, 'manager@laprizza.pt');
  assert.match(message.text, /A encomenda M07 está à espera há 3 minutos\./);
});

// --- AI08 / VIS10: special pizza simulation -------------------------------------------------

const MARGHERITA = 'de01b000000000000000000b';
const SIZE_L = 'de01a0000000000000000003';
const DOUGH = 'de01b0000000000000000001';
const HAM = 'de01b0000000000000000004';

function fakeSimulation() {
  return {
    simulate: mock.fn(async () => ({
      simulated: true,
      feasible: true,
      previousPlanId: ACTIVE,
      specialPizza: { pizzaId: 'special-1', groupId: 'special-group-1' },
      result: { activities: [] },
    })),
  };
}

/** The router alone with the simulation service, like start(). */
async function startSimulation(simulation = fakeSimulation(), roles = [Roles.MANAGER]) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.principal = { guest: false, userId: MANAGER, roles, permissions: permissionsFor(roles) };
    next();
  });
  app.use(
    '/preparation-plans',
    preparationPlansRouterFactory({
      preparationPlanService: fakeService(),
      specialPizzaSimulationService: simulation,
    }),
  );
  app.use(errorHandler);
  const server = app.listen(0);
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/preparation-plans/special-pizza-simulations`;
  const post = async (body) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return {
      status: res.status,
      body: await res.json().catch(() => null),
      location: res.headers.get('location'),
    };
  };
  return { simulation, post, close: () => server.close() };
}

const personalized = {
  kind: 'PERSONALIZED',
  pizzaProductId: MARGHERITA,
  sizeId: SIZE_L,
  componentIds: [DOUGH, HAM],
};

test('AI08 API: the Manager simulates a special pizza without an Idempotency-Key; nothing is stored', async (t) => {
  const { simulation, post, close } = await startSimulation();
  t.after(close);

  const res = await post({ pizza: personalized });

  assert.equal(res.status, 200);
  assert.equal(res.location, null);
  assert.equal(res.body.simulated, true);
  assert.deepEqual(res.body.specialPizza, { pizzaId: 'special-1', groupId: 'special-group-1' });
  const [params] = simulation.simulate.mock.calls[0].arguments;
  // The defaults of a generation.
  assert.deepEqual(params, {
    pizza: personalized,
    algorithm: { name: 'baseline', parameters: {} },
    horizonSeconds: 1800,
  });
});

test('AI08 API: a predefined special pizza and the generation options are passed on', async (t) => {
  const { simulation, post, close } = await startSimulation();
  t.after(close);
  const body = {
    pizza: { kind: 'PREDEFINED', pizzaProductId: MARGHERITA, sizeId: SIZE_L },
    algorithm: { name: 'exhaustive', parameters: { timeLimitSeconds: 5 } },
    horizonSeconds: 600,
  };

  assert.equal((await post(body)).status, 200);
  assert.deepEqual(simulation.simulate.mock.calls[0].arguments[0], body);
});

test('AI12 API: a special pizza is simulated with a heuristic', async (t) => {
  const { simulation, post, close } = await startSimulation();
  t.after(close);
  const algorithm = { name: 'insertion-local-search', parameters: { maxEvaluations: 500 } };

  assert.equal((await post({ pizza: personalized, algorithm })).status, 200);
  assert.deepEqual(simulation.simulate.mock.calls[0].arguments[0].algorithm, algorithm);
});

test('VIS09 API: the request id of a special pizza is passed on', async (t) => {
  const { simulation, post, close } = await startSimulation();
  t.after(close);
  const requestId = '3f2b8c1e-5d4a-4b6f-9c7d-1a2b3c4d5e6f';

  assert.equal((await post({ pizza: personalized, requestId })).status, 200);
  assert.equal(simulation.simulate.mock.calls[0].arguments[0].requestId, requestId);
});

test('AI08 API: an invalid simulation is 400 and never reaches the service', async (t) => {
  const { simulation, post, close } = await startSimulation();
  t.after(close);
  const predefined = { kind: 'PREDEFINED', pizzaProductId: MARGHERITA, sizeId: SIZE_L };

  const invalid = [
    undefined,
    {},
    { pizza: { ...personalized, kind: 'HALF_AND_HALF' } },
    { pizza: { ...personalized, componentIds: [] } },
    { pizza: { ...personalized, componentIds: undefined } }, // personalized without components
    { pizza: { ...predefined, componentIds: [DOUGH] } }, // predefined with components
    { pizza: { ...personalized, sizeId: 'L' } },
    { pizza: { ...personalized, quantity: 2 } },
    { pizza: personalized, horizonSeconds: 59 },
    { pizza: personalized, requestId: 'special-1' },
    { pizza: personalized, requestId: '' },
    { pizza: personalized, delivery: { type: 'TABLE', marker: 'M01' } },
  ];
  for (const body of invalid) {
    const res = await post(body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  }
  assert.equal(simulation.simulate.mock.callCount(), 0);
});

test('AI08 API: only the Manager (plans:generate) simulates', async (t) => {
  const { simulation, post, close } = await startSimulation(fakeSimulation(), [Roles.EMPLOYEE]);
  t.after(close);

  assert.equal((await post({ pizza: personalized })).status, 403);
  assert.equal(simulation.simulate.mock.callCount(), 0);
});

test('AI08 API: the errors of the simulation keep their status and code', async (t) => {
  const simulation = {
    simulate: mock.fn(async () => {
      throw new AppError(
        'The special pizza has components that the preparation rules do not cover.',
        422,
        { componentTypes: ['Extras'] },
        'SPECIAL_PIZZA_NOT_PLANNABLE',
      );
    }),
  };
  const { post, close } = await startSimulation(simulation);
  t.after(close);

  const res = await post({ pizza: personalized });
  assert.equal(res.status, 422);
  assert.equal(res.body.error.code, 'SPECIAL_PIZZA_NOT_PLANNABLE');
});

test('AI08: the app mounts the special pizza simulation in every API version', async (t) => {
  const specialPizzaSimulationService = fakeSimulation();
  const app = createApp(loadConfig({ NODE_ENV: 'test', JWT_SECRET: TEST_JWT_SECRET }), {
    ...createAuthMocks(),
    specialPizzaSimulationService,
  });
  const server = app.listen(0);
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;

  for (const version of SUPPORTED_API_VERSIONS) {
    const res = await fetch(
      `${base}${apiPrefix(version)}/preparation-plans/special-pizza-simulations`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenFor('MANAGER')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ pizza: personalized }),
      },
    );
    assert.equal(res.status, 200, version);
  }
  assert.equal(
    specialPizzaSimulationService.simulate.mock.callCount(),
    SUPPORTED_API_VERSIONS.length,
  );
});

test('AI08: an availability change recorded through the API asks for a revised plan', async (t) => {
  const KITCHEN = '6750a1b2c3d4e5f6a7b8c9aa';
  const kitchen = {
    _id: KITCHEN,
    __v: 0,
    name: 'Kitchen',
    isActive: true,
    content: {
      operationalResources: [
        { id: 'oven-01', type: 'OVEN', capacity: 4, availability: true, elementId: 'oven-01' },
      ],
    },
  };
  const availabilityReplanService = { onAvailabilityChanged: mock.fn(async () => 'PROPOSED') };
  const app = createApp(loadConfig({ NODE_ENV: 'test', JWT_SECRET: TEST_JWT_SECRET }), {
    ...createAuthMocks(),
    availabilityReplanService,
    kitchenConfigurationRepository: {
      findById: async () => kitchen,
      appendAvailabilityOverrideAtomic: async (_id, _version, override) => ({
        ...kitchen,
        content: { ...kitchen.content, resourceAvailabilityOverrides: [override] },
      }),
    },
  });
  const server = app.listen(0);
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  await once(server, 'listening');

  const res = await fetch(
    `http://127.0.0.1:${server.address().port}${apiPrefix('v2')}/kitchen-configurations/${KITCHEN}/availability-changes`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenFor('MANAGER')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        resourceId: 'oven-01',
        available: false,
        reason: 'Maintenance',
        effectiveAt: new Date(Date.now() + 600_000).toISOString(),
      }),
    },
  );

  assert.equal(res.status, 201, JSON.stringify(await res.clone().json()));
  assert.equal(availabilityReplanService.onAvailabilityChanged.mock.callCount(), 1);
  const [params] = availabilityReplanService.onAvailabilityChanged.mock.calls[0].arguments;
  assert.equal(params.kitchenConfiguration.isActive, true);
  assert.equal(params.change.resourceId, 'oven-01');
  assert.equal(params.change.available, false);
});
