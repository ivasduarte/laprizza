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
    if (role)
      req.principal = {
        guest: false,
        userId: 'u1',
        roles: [role],
        permissions: ROLE_PERMISSIONS[role],
      };
    next();
  });
  app.use(
    '/planning',
    planningRouterFactory({
      schedulePlanningService,
      planningService: {},
      aiServiceClient: {},
      aiDataRepository: {},
    }),
  );
  app.use((err, _req, res, _next) => {
    res
      .status(err.status ?? 500)
      .json({ error: { code: err.code ?? null, details: err.details ?? null } });
  });
  const server = app.listen(0);
  return { server, once: once(server, 'listening') };
}

let server;
let baseUrl;
let service;

test.before(async () => {
  service = {
    proposePlan: mock.fn(async () => ({ status: 'ok', dispatchSequence: [] })),
    comparePlans: mock.fn(async () => ({ best: [], plans: [] })),
  };
  const started = createServer(service);
  await started.once;
  server = started.server;
  baseUrl = `http://127.0.0.1:${server.address().port}/planning`;
});
test.after(() => {
  server.close();
  server.closeAllConnections();
});
test.beforeEach(() => {
  service.proposePlan.mock.resetCalls();
  service.comparePlans.mock.resetCalls();
});

async function post(body, role, path = '/schedule') {
  const res = await fetch(`${baseUrl}${path}`, {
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
  const res = await post(
    { algorithm: { name: 'exhaustive', parameters: { timeLimitSeconds: 30 } } },
    Roles.MANAGER,
  );
  assert.equal(res.status, 200);
  assert.deepEqual(service.proposePlan.mock.calls[0].arguments[0].algorithm.parameters, {
    timeLimitSeconds: 30,
  });
});

test('AI12: the heuristics are chosen by name; the budget is only for the ones with insertion', async () => {
  const accepted = [
    [{ name: 'constructive' }, {}],
    [{ name: 'insertion-local-search' }, {}],
    [
      {
        name: 'insertion-local-search',
        parameters: { maxEvaluations: 1_000_000, timeLimitSeconds: 300 },
      },
      { maxEvaluations: 1_000_000, timeLimitSeconds: 300 },
    ],
    [{ name: 'best-of-both' }, {}],
    [{ name: 'best-of-both', parameters: { maxEvaluations: 1 } }, { maxEvaluations: 1 }],
  ];
  for (const [algorithm, parameters] of accepted) {
    service.proposePlan.mock.resetCalls();
    assert.equal((await post({ algorithm }, Roles.MANAGER)).status, 200, JSON.stringify(algorithm));
    assert.deepEqual(service.proposePlan.mock.calls[0].arguments[0].algorithm, {
      name: algorithm.name,
      parameters,
    });
  }
});

test('AI12: an algorithm or a budget outside the allow-list is 400, with the field', async () => {
  const insertion = (parameters) => ({ name: 'insertion-local-search', parameters });
  const invalid = [
    [{ name: 'insertion_local_search' }, 'algorithm.name'],
    [{ name: 'Constructive' }, 'algorithm.name'],
    [{ name: 'halt.' }, 'algorithm.name'],
    [
      { name: 'constructive', parameters: { maxEvaluations: 5 } },
      'algorithm.parameters.maxEvaluations',
    ],
    [
      { name: 'exhaustive', parameters: { maxEvaluations: 5 } },
      'algorithm.parameters.maxEvaluations',
    ],
    [insertion({ maxEvaluations: 0 }), 'algorithm.parameters.maxEvaluations'],
    [insertion({ maxEvaluations: 1_000_001 }), 'algorithm.parameters.maxEvaluations'],
    [insertion({ maxEvaluations: 1.5 }), 'algorithm.parameters.maxEvaluations'],
    [insertion({ timeLimitSeconds: 301 }), 'algorithm.parameters.timeLimitSeconds'],
    [insertion({ seed: 1 }), 'algorithm.parameters.seed'],
    [{ name: 'best_of_both' }, 'algorithm.name'],
    [
      { name: 'best-of-both', parameters: { maxEvaluations: 0 } },
      'algorithm.parameters.maxEvaluations',
    ],
    [
      { name: 'best-of-both', parameters: { timeLimitSeconds: 301 } },
      'algorithm.parameters.timeLimitSeconds',
    ],
    [
      { name: 'best-of-both', parameters: { winner: 'constructive' } },
      'algorithm.parameters.winner',
    ],
    [insertion('halt'), 'algorithm.parameters'],
  ];
  for (const [algorithm, field] of invalid) {
    const res = await post({ algorithm }, Roles.MANAGER);
    assert.equal(res.status, 400, JSON.stringify(algorithm));
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    assert.deepEqual(
      res.body.error.details.map((d) => d.field),
      [field],
    );
  }
  assert.equal(service.proposePlan.mock.callCount(), 0);
});

test('AI12: infeasible, timeout and unavailable are different answers', async () => {
  const constructive = { algorithm: { name: 'constructive' } };
  service.proposePlan.mock.mockImplementationOnce(async () => ({
    status: 'ok',
    diagnostics: { feasible: false },
  }));
  const infeasible = await post(constructive, Roles.MANAGER);
  assert.equal(infeasible.status, 200);
  assert.equal(infeasible.body.diagnostics.feasible, false);

  for (const [status, code] of [
    [504, 'AI_SERVICE_TIMEOUT'],
    [503, 'AI_SERVICE_UNAVAILABLE'],
  ]) {
    service.proposePlan.mock.mockImplementationOnce(async () => {
      throw new AppError('failed', status, null, code);
    });
    const res = await post(constructive, Roles.MANAGER);
    assert.deepEqual([res.status, res.body.error.code], [status, code]);
  }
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

test('AI12.14: a comparison takes two or more different algorithms', async () => {
  const compare = (algorithms, role = Roles.MANAGER) =>
    post({ algorithms }, role, '/schedule/comparison');
  const [baseline, insertion] = [{ name: 'baseline' }, { name: 'insertion-local-search' }];

  assert.equal((await compare([baseline, insertion], null)).status, 401);
  assert.equal((await compare([baseline, insertion], Roles.EMPLOYEE)).status, 403);
  assert.equal(service.comparePlans.mock.callCount(), 0);

  const budget = { ...insertion, parameters: { maxEvaluations: 5, timeLimitSeconds: 30 } };
  assert.deepEqual(await compare([baseline, budget]), {
    status: 200,
    body: { best: [], plans: [] },
  });
  assert.deepEqual(service.comparePlans.mock.calls[0].arguments[0], {
    algorithms: [{ name: 'baseline', parameters: {} }, budget],
  });

  service.comparePlans.mock.resetCalls();
  const invalid = [
    [undefined, 'algorithms'],
    [[baseline], 'algorithms'],
    [[baseline, baseline], 'algorithms.1'],
    [[baseline, { name: 'magic' }], 'algorithms.1.name'],
    [
      [baseline, { ...insertion, parameters: { timeLimitSeconds: 31 } }],
      'algorithms.1.parameters.timeLimitSeconds',
    ],
  ];
  for (const [algorithms, field] of invalid) {
    const res = await compare(algorithms);
    assert.equal(res.status, 400, field);
    assert.deepEqual(
      res.body.error.details.map((d) => d.field),
      [field],
    );
  }
  assert.equal(service.comparePlans.mock.callCount(), 0);
});
