import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { mock } from 'node:test';
import planningRouterFactory from '../../src/api/planning/planning.routes.js';
import { AppError } from '../../src/application/app-error.js';
import { ROLE_PERMISSIONS } from '../../src/domain/auth/permissions.domain.js';
import { Roles } from '../../src/domain/users/users.domain.js';

/** The real router with a stubbed use case; a principal is injected (the real middleware accepts it). */
function createServer(schedulePlanningService) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const role = req.headers['x-test-role'];
    if (role) req.principal = { guest: false, userId: 'u1', roles: [role], permissions: ROLE_PERMISSIONS[role] };
    next();
  });
  app.use(
    '/planning',
    planningRouterFactory({ schedulePlanningService, planningService: {}, aiServiceClient: {}, aiDataRepository: {} }),
  );
  app.use((err, _req, res, _next) => {
    res.status(err.status ?? 500).json({ error: { code: err.code ?? null, details: err.details ?? null } });
  });
  const server = app.listen(0);
  return { server, once: once(server, 'listening') };
}

let server;
let baseUrl;
let service;

test.before(async () => {
  service = { proposePlan: mock.fn(async () => ({ status: 'ok', dispatchSequence: [] })) };
  const started = createServer(service);
  await started.once;
  server = started.server;
  baseUrl = `http://127.0.0.1:${server.address().port}/planning`;
});
test.after(() => {
  server.close();
  server.closeAllConnections();
});
test.beforeEach(() => service.proposePlan.mock.resetCalls());

async function post(body, role) {
  const res = await fetch(`${baseUrl}/schedule`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(role ? { 'X-Test-Role': role } : {}) },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

const baseline = { algorithm: { name: 'baseline' } };

test('planning a schedule needs authentication and the planning permission', async () => {
  assert.equal((await post(baseline)).status, 401);
  assert.equal((await post(baseline, Roles.EMPLOYEE)).status, 403);
  assert.equal((await post(baseline, Roles.CUSTOMER)).status, 403);
  assert.equal(service.proposePlan.mock.callCount(), 0);
});

test('a manager gets the plan; baseline parameters default to {}', async () => {
  const res = await post(baseline, Roles.MANAGER);
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'ok');
  assert.deepEqual(service.proposePlan.mock.calls[0].arguments[0], {
    algorithm: { name: 'baseline', parameters: {} },
  });
});

test('exhaustive accepts a time limit', async () => {
  const res = await post({ algorithm: { name: 'exhaustive', parameters: { timeLimitSeconds: 30 } } }, Roles.MANAGER);
  assert.equal(res.status, 200);
  assert.deepEqual(service.proposePlan.mock.calls[0].arguments[0].algorithm.parameters, { timeLimitSeconds: 30 });
});

test('invalid requests are 400 and never reach the use case', async () => {
  const invalid = [
    {},
    { algorithm: {} },
    { algorithm: { name: 'magic' } },
    { algorithm: { name: 'exhaustive', parameters: { timeLimitSeconds: 0 } } },
    { algorithm: { name: 'exhaustive', parameters: { timeLimitSeconds: 301 } } },
    { algorithm: { name: 'exhaustive', parameters: { budget: 5 } } },
    { algorithm: { name: 'baseline', parameters: { timeLimitSeconds: 5 } } },
    { algorithm: { name: 'baseline' }, planOrigin: '2020-01-01T00:00:00Z' },
  ];
  for (const body of invalid) {
    const res = await post(body, Roles.MANAGER);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  }
  assert.equal(service.proposePlan.mock.callCount(), 0);
});

test('use case and AI service errors keep their status and code', async () => {
  service.proposePlan.mock.mockImplementationOnce(async () => {
    throw new AppError('no pizzas', 409, null, 'NO_PENDING_PIZZAS');
  });
  const conflict = await post(baseline, Roles.MANAGER);
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.error.code, 'NO_PENDING_PIZZAS');

  service.proposePlan.mock.mockImplementationOnce(async () => {
    throw new AppError('bad', 422, { kind: 'snapshot', problems: [] }, 'AI_INVALID_DATA');
  });
  const invalid = await post(baseline, Roles.MANAGER);
  assert.equal(invalid.status, 422);
  assert.equal(invalid.body.error.details.kind, 'snapshot');
});
