import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { AppError } from '../../src/application/app-error.js';
import { permissionsFor } from '../../src/domain/auth/permissions.domain.js';
import { Roles } from '../../src/domain/users/users.domain.js';
import { errorHandler } from '../../src/api/middleware/error-handler.js';
import planAmendmentsRouterFactory from '../../src/api/plan-amendments/plan-amendments.routes.js';
import { createApp, loadConfig } from '../../src/index.js';
import { SUPPORTED_API_VERSIONS, apiPrefix } from '../../src/api/api-versions.js';
import { TEST_JWT_SECRET, createAuthMocks, tokenFor } from '../support/auth-fixtures.js';

const AMENDMENT = '6750a1b2c3d4e5f6a7b8c950';
const ACTIVE = '6750a1b2c3d4e5f6a7b8c901';
const MANAGER = '6750a1b2c3d4e5f6a7b8c9ff';
const KEY = '0B7A5F3E-2C1D-4E8F-9A6B-123456789ABC';

const amendment = (overrides = {}) => ({
  id: AMENDMENT,
  status: 'PENDING',
  reason: 'Oven 2 broke down',
  baseActivePlanId: ACTIVE,
  revisionPlanId: '6750a1b2c3d4e5f6a7b8c910',
  comparison: { pizzas: [] },
  wouldSupersede: [{ id: ACTIVE, reason: 'replaced_active' }],
  creationRequest: { key: KEY, userId: MANAGER, requestHash: 'secret-hash' },
  ...overrides,
});

function fakeServices() {
  return {
    planAmendmentService: {
      listAmendments: mock.fn(async () => [amendment()]),
      getAmendment: mock.fn(async () => amendment()),
      createAmendment: mock.fn(async () => ({ amendment: amendment(), created: true })),
      confirmAmendment: mock.fn(async () => amendment({ status: 'CONFIRMED' })),
    },
    missingWorkService: {
      getMissingWork: mock.fn(async () => ({ activePlanId: ACTIVE, count: 0, items: [] })),
    },
  };
}

/** The router alone, with the principal of the given roles (no authentication needed). */
async function start(roles = [Roles.MANAGER], services = fakeServices()) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.principal = { guest: false, userId: MANAGER, roles, permissions: permissionsFor(roles) };
    next();
  });
  app.use('/preparation-plans', planAmendmentsRouterFactory(services));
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
    };
  };
  return { ...services, send, close: () => server.close() };
}

const validBody = () => ({
  expectedActivePlanId: ACTIVE,
  reason: 'Oven 2 broke down',
  availabilityChanges: [
    {
      resourceId: 'oven-2',
      available: false,
      startAt: '2026-12-16T12:05:00.000Z',
      endAt: '2026-12-16T12:45:00.000Z',
    },
  ],
});

test('BCK15 API: the missing work is returned as the service builds it', async (t) => {
  const { missingWorkService, send, close } = await start([Roles.EMPLOYEE]);
  t.after(close);

  const res = await send('GET', '/missing-work');

  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { activePlanId: ACTIVE, count: 0, items: [] });
  assert.equal(missingWorkService.getMissingWork.mock.callCount(), 1);
});

test('BCK15 API: a preview is 201 with Location, defaults and the lower-case key', async (t) => {
  const { planAmendmentService, send, close } = await start();
  t.after(close);

  const res = await send('POST', '/amendments', { body: validBody(), key: KEY });

  assert.equal(res.status, 201);
  assert.match(res.location, new RegExp(`/preparation-plans/amendments/${AMENDMENT}$`));
  assert.equal(res.body.id, AMENDMENT);
  assert.equal('creationRequest' in res.body, false, 'keys and hashes are never returned');
  const params = planAmendmentService.createAmendment.mock.calls[0].arguments[0];
  assert.equal(params.userId, MANAGER);
  assert.equal(params.idempotencyKey, KEY.toLowerCase());
  assert.equal(params.horizonSeconds, 1800);
  assert.deepEqual(params.algorithm, { name: 'baseline', parameters: {} });
  assert.equal(params.availabilityChanges.length, 1);
  assert.equal(typeof params.correlationId, 'string');
});

test('AI12: a preview accepts each heuristic, with its budget', async (t) => {
  const { planAmendmentService, send, close } = await start();
  t.after(close);
  const algorithms = [
    { name: 'constructive', parameters: {} },
    { name: 'insertion-local-search', parameters: { maxEvaluations: 1, timeLimitSeconds: 30 } },
  ];

  for (const algorithm of algorithms) {
    const body = { ...validBody(), algorithm };
    assert.equal((await send('POST', '/amendments', { body, key: KEY })).status, 201);
  }
  assert.deepEqual(
    planAmendmentService.createAmendment.mock.calls.map((call) => call.arguments[0].algorithm),
    algorithms,
  );
});

test('BCK15 API: a retried preview is 200 without Location', async (t) => {
  const services = fakeServices();
  services.planAmendmentService.createAmendment = mock.fn(async () => ({
    amendment: amendment(),
    created: false,
  }));
  const { send, close } = await start([Roles.MANAGER], services);
  t.after(close);

  const res = await send('POST', '/amendments', { body: validBody(), key: KEY });

  assert.equal(res.status, 200);
  assert.equal(res.location, null);
});

test('BCK15 API: a preview without a valid Idempotency-Key is 400', async (t) => {
  const { planAmendmentService, send, close } = await start();
  t.after(close);

  for (const key of [undefined, 'not-a-uuid']) {
    const res = await send('POST', '/amendments', { body: validBody(), key });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'IDEMPOTENCY_KEY_REQUIRED');
  }
  assert.equal(planAmendmentService.createAmendment.mock.callCount(), 0);
});

test('BCK15 API: invalid previews are 400 VALIDATION_ERROR and never reach the service', async (t) => {
  const { planAmendmentService, send, close } = await start();
  t.after(close);
  const change = validBody().availabilityChanges[0];
  const many = Array.from({ length: 21 }, () => change);

  const bodies = [
    { ...validBody(), unknown: 1 },
    { ...validBody(), reason: undefined },
    { ...validBody(), expectedActivePlanId: undefined },
    { ...validBody(), expectedActivePlanId: 'abc' },
    { ...validBody(), horizonSeconds: 30 },
    { ...validBody(), algorithm: { name: 'random' } },
    { ...validBody(), algorithm: { name: 'constructive', parameters: { maxEvaluations: 5 } } },
    {
      ...validBody(),
      algorithm: { name: 'insertion-local-search', parameters: { timeLimitSeconds: 31 } },
    },
    { ...validBody(), availabilityChanges: many },
    { ...validBody(), availabilityChanges: [{ ...change, effectiveAt: change.startAt }] },
    { ...validBody(), availabilityChanges: [{ ...change, endAt: undefined }] },
    { ...validBody(), availabilityChanges: [{ ...change, available: 'false' }] },
    { ...validBody(), availabilityChanges: [{ ...change, resourceId: '' }] },
  ];
  for (const body of bodies) {
    const res = await send('POST', '/amendments', { body, key: KEY });
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal(res.body.error.code, 'VALIDATION_ERROR', JSON.stringify(body));
  }
  assert.equal(planAmendmentService.createAmendment.mock.callCount(), 0);
});

test('BCK15 API: the list passes the filter and refuses unknown ones', async (t) => {
  const { planAmendmentService, send, close } = await start([Roles.EMPLOYEE]);
  t.after(close);

  const res = await send('GET', '/amendments?status=PENDING');
  assert.equal(res.status, 200);
  assert.deepEqual(planAmendmentService.listAmendments.mock.calls[0].arguments, [
    { status: 'PENDING' },
  ]);
  assert.equal('creationRequest' in res.body[0], false);

  for (const query of ['?status=DRAFT', '?other=1']) {
    const invalid = await send('GET', `/amendments${query}`);
    assert.equal(invalid.status, 400, query);
  }
});

test('BCK15 API: one amendment by id; an invalid id is 400 and a missing one 404', async (t) => {
  const services = fakeServices();
  services.planAmendmentService.getAmendment = mock.fn(async (amendmentId) => {
    if (amendmentId === AMENDMENT) return amendment();
    throw new AppError('Plan amendment not found.', 404, null, 'AMENDMENT_NOT_FOUND');
  });
  const { send, close } = await start([Roles.EMPLOYEE], services);
  t.after(close);

  assert.equal((await send('GET', `/amendments/${AMENDMENT}`)).status, 200);
  assert.equal((await send('GET', '/amendments/abc')).status, 400);
  const missing = await send('GET', `/amendments/${ACTIVE}`);
  assert.equal(missing.status, 404);
  assert.equal(missing.body.error.code, 'AMENDMENT_NOT_FOUND');
});

test('BCK15 API: the confirmation passes the reviewed Active plan and the key', async (t) => {
  const { planAmendmentService, send, close } = await start();
  t.after(close);

  const res = await send('POST', `/amendments/${AMENDMENT}/confirm`, {
    body: { expectedActivePlanId: ACTIVE, ignored: true },
    key: KEY,
  });

  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'CONFIRMED');
  assert.deepEqual(planAmendmentService.confirmAmendment.mock.calls[0].arguments[0], {
    amendmentId: AMENDMENT,
    expectedActivePlanId: ACTIVE,
    userId: MANAGER,
    idempotencyKey: KEY.toLowerCase(),
  });
});

test('BCK15 API: a confirmation needs expectedActivePlanId (null allowed) and a key', async (t) => {
  const { planAmendmentService, send, close } = await start();
  t.after(close);

  const missing = await send('POST', `/amendments/${AMENDMENT}/confirm`, { body: {}, key: KEY });
  assert.equal(missing.status, 400);
  assert.equal(missing.body.error.code, 'VALIDATION_ERROR');
  const noKey = await send('POST', `/amendments/${AMENDMENT}/confirm`, {
    body: { expectedActivePlanId: null },
  });
  assert.equal(noKey.body.error.code, 'IDEMPOTENCY_KEY_REQUIRED');
  const ok = await send('POST', `/amendments/${AMENDMENT}/confirm`, {
    body: { expectedActivePlanId: null },
    key: KEY,
  });
  assert.equal(ok.status, 200);
  assert.equal(planAmendmentService.confirmAmendment.mock.callCount(), 1);
});

test('BCK15 API: service conflicts keep their code and details', async (t) => {
  const services = fakeServices();
  services.planAmendmentService.confirmAmendment = mock.fn(async () => {
    throw new AppError(
      'The kitchen configuration changed since the amendment was calculated; create a new amendment.',
      409,
      { reason: 'kitchen_changed', changesRecorded: false },
      'AMENDMENT_STALE',
    );
  });
  const { send, close } = await start([Roles.MANAGER], services);
  t.after(close);

  const res = await send('POST', `/amendments/${AMENDMENT}/confirm`, {
    body: { expectedActivePlanId: ACTIVE },
    key: KEY,
  });

  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, 'AMENDMENT_STALE');
  assert.deepEqual(res.body.error.details, { reason: 'kitchen_changed', changesRecorded: false });
});

test('BCK15 API: staff read; only the Manager previews and confirms', async (t) => {
  const { planAmendmentService, send, close } = await start([Roles.EMPLOYEE]);
  t.after(close);

  assert.equal((await send('GET', '/amendments')).status, 200);
  const preview = await send('POST', '/amendments', { body: validBody(), key: KEY });
  const confirmation = await send('POST', `/amendments/${AMENDMENT}/confirm`, {
    body: { expectedActivePlanId: ACTIVE },
    key: KEY,
  });

  assert.equal(preview.status, 403);
  assert.equal(confirmation.status, 403);
  assert.equal(planAmendmentService.createAmendment.mock.callCount(), 0);
  assert.equal(planAmendmentService.confirmAmendment.mock.callCount(), 0);
});

test('BCK15 API: the app serves the routes in every API version, before the BCK14 /:id route', async (t) => {
  const services = fakeServices();
  const app = createApp(loadConfig({ NODE_ENV: 'test', JWT_SECRET: TEST_JWT_SECRET }), {
    ...createAuthMocks(),
    ...services,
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
    const prefix = `${base}${apiPrefix(version)}/preparation-plans`;
    const missing = await fetch(`${prefix}/missing-work`, { headers });
    const list = await fetch(`${prefix}/amendments`, { headers });
    const guest = await fetch(`${prefix}/missing-work`);
    assert.equal(missing.status, 200, version);
    assert.equal(list.status, 200, version);
    assert.equal(guest.status, 401, version);
  }
  assert.equal(
    services.missingWorkService.getMissingWork.mock.callCount(),
    SUPPORTED_API_VERSIONS.length,
  );
});
