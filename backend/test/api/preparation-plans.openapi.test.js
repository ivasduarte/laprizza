import test from 'node:test';
import assert from 'node:assert/strict';
import { openApiSpecs } from '../../src/api/openapi.js';
import { preparationPlansPaths } from '../../src/api/preparation-plans/preparation-plans.openapi.js';
import { SUPPORTED_API_VERSIONS } from '../../src/api/api-versions.js';
import {
  DEFAULT_COMPUTATION_BUDGET_SECONDS,
  PlanStatus,
} from '../../src/domain/preparation-plan/preparation-plan.domain.js';
import { PLAN_ALLOCATION_CONFLICT } from '../../src/application/preparation-plan/activation-checks.js';
import {
  AlertReason,
  evaluateAlert,
} from '../../src/domain/preparation-plan/planning-alert.domain.js';
import { DEFAULT_HORIZON_SECONDS } from '../../src/application/preparation-plan/plan-generation.service.js';
import {
  MAX_HORIZON_SECONDS,
  MIN_HORIZON_SECONDS,
} from '../../src/api/preparation-plans/preparation-plans.routes.js';

const SAVE = '/preparation-plans/{id}/save';
const ACTIVATE = '/preparation-plans/{id}/activate';
const AUTOMATIC = '/preparation-plans/automatic-generation';
const ALERT = '/preparation-plans/planning-alert';
const SIMULATION = '/preparation-plans/special-pizza-simulations';

const operations = () =>
  Object.entries(preparationPlansPaths).flatMap(([path, item]) =>
    Object.entries(item).map(([method, operation]) => ({ path, method, operation })),
  );

test('BCK14: the plan endpoints are documented in every API version', () => {
  assert.deepEqual(
    operations().map(({ path, method }) => `${method.toUpperCase()} ${path}`),
    [
      'GET /preparation-plans',
      'POST /preparation-plans',
      `GET ${AUTOMATIC}`,
      `PUT ${AUTOMATIC}`,
      `GET ${ALERT}`,
      `POST ${SIMULATION}`,
      'GET /preparation-plans/{id}',
      `POST ${SAVE}`,
      `POST ${ACTIVATE}`,
    ],
  );
  for (const version of SUPPORTED_API_VERSIONS) {
    for (const path of Object.keys(preparationPlansPaths)) {
      assert.ok(openApiSpecs[version].paths[path], `${version} ${path}`);
    }
  }
});

test('BCK14: every plan endpoint needs a session and declares its path parameters', () => {
  for (const { path, operation } of operations()) {
    assert.deepEqual(operation.security, [{ BearerAuth: [] }], path);
    assert.ok(operation.responses[401] && operation.responses[403], path);
    const names = [...path.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    const declared = (operation.parameters ?? []).filter((p) => p.in === 'path').map((p) => p.name);
    assert.deepEqual(declared, names, path);
  }
});

test('BCK14: save and activate require an Idempotency-Key and document their error codes', () => {
  const codes = (operation, status) =>
    Object.values(operation.responses[status].content['application/json'].examples).map(
      (example) => example.value.error.code,
    );
  for (const path of [SAVE, ACTIVATE]) {
    const operation = preparationPlansPaths[path].post;
    const key = operation.parameters.find((p) => p.name === 'Idempotency-Key');
    assert.equal(key.in, 'header', path);
    assert.equal(key.required, true, path);
    assert.equal(key.schema.format, 'uuid', path);
    assert.ok(codes(operation, 409).includes('IDEMPOTENCY_KEY_REUSED'), path);
    assert.ok(codes(operation, 409).includes('STALE_PLAN'), path);
    assert.ok(codes(operation, 422).includes('SIMULATED_PLAN'), path);
  }
  assert.ok(codes(preparationPlansPaths[ACTIVATE].post, 409).includes('ACTIVE_PLAN_CHANGED'));
  assert.ok(codes(preparationPlansPaths[ACTIVATE].post, 409).includes(PLAN_ALLOCATION_CONFLICT));
});

test('BCK14: the documented plan matches the API', () => {
  const schema =
    preparationPlansPaths['/preparation-plans/{id}'].get.responses[200].content['application/json']
      .schema;
  assert.deepEqual(schema.properties.status.enum, Object.values(PlanStatus));
  assert.ok(schema.properties.active);
  // Idempotency-Keys and request hashes are never returned.
  assert.equal('saveRequest' in schema.properties, false);
  assert.equal('activationRequest' in schema.properties, false);
  assert.equal('generationRequest' in schema.properties, false);

  const body = preparationPlansPaths[ACTIVATE].post.requestBody.content['application/json'].schema;
  assert.deepEqual(body.required, ['expectedActivePlanId', 'reason']);
  assert.equal(body.properties.expectedActivePlanId.nullable, true);
  assert.equal(body.properties.reason.maxLength, 500);
});

test('BCK14 (D10): the automatic generation option is documented for the Manager', () => {
  const { get, put } = preparationPlansPaths[AUTOMATIC];
  const status = get.responses[200].content['application/json'].schema;

  assert.deepEqual(Object.keys(status.properties), [
    'enabled',
    'changedAt',
    'changedBy',
    'nextSlotAt',
    'lastSlot',
    'lastStatus',
    'lastErrorCode',
  ]);
  assert.deepEqual(status.properties.lastStatus.enum, [
    'RUNNING',
    'CREATED',
    'FAILED',
    'DISCARDED',
  ]);
  assert.equal(put.responses[200].content['application/json'].schema, status);

  const body = put.requestBody.content['application/json'].schema;
  assert.deepEqual(body.required, ['enabled']);
  assert.equal(body.properties.enabled.type, 'boolean');
  assert.match(get.responses[403].description, /plans:generate/);
  assert.match(put.responses[403].description, /plans:generate/);
});

test('BCK14: the documented generation options match the API limits', () => {
  const { post } = preparationPlansPaths['/preparation-plans'];
  const { properties } = post.requestBody.content['application/json'].schema;
  const { name, parameters } = properties.algorithm.properties;

  assert.equal(post.requestBody.required, false);
  assert.deepEqual(Object.keys(properties), ['algorithm', 'horizonSeconds']);
  assert.deepEqual(name.enum, [
    'baseline',
    'exhaustive',
    'constructive',
    'insertion-local-search',
    'best-of-both',
  ]);
  assert.deepEqual(Object.keys(parameters.properties), ['timeLimitSeconds', 'maxEvaluations']);
  assert.equal(parameters.properties.timeLimitSeconds.maximum, DEFAULT_COMPUTATION_BUDGET_SECONDS);
  assert.equal(properties.horizonSeconds.minimum, MIN_HORIZON_SECONDS);
  assert.equal(properties.horizonSeconds.maximum, MAX_HORIZON_SECONDS);
  assert.equal(properties.horizonSeconds.default, DEFAULT_HORIZON_SECONDS);
});

test('BCK14: the generation documents its key, new and retried plans, and errors', () => {
  const { post } = preparationPlansPaths['/preparation-plans'];
  const codes = (status) =>
    Object.values(post.responses[status].content['application/json'].examples).map(
      (example) => example.value.error.code,
    );

  assert.equal(post.parameters.find((p) => p.name === 'Idempotency-Key').required, true);
  assert.ok(post.responses[200] && post.responses[201].headers.Location);
  assert.deepEqual(codes(409), [
    'NO_PENDING_PIZZAS',
    'NO_PLANNABLE_PIZZAS',
    'KITCHEN_CONFIGURATION_NOT_ACTIVE',
    'IDEMPOTENCY_KEY_REUSED',
  ]);
  assert.deepEqual(codes(422), ['AI_INVALID_DATA', 'AI_SEARCH_BUDGET_EXHAUSTED']);
  assert.deepEqual(codes(503), ['SERVICE_UNAVAILABLE']);
  assert.deepEqual(codes(504), ['GATEWAY_TIMEOUT']);
});

test('BCK14: the documented alert matches the API', () => {
  const { get } = preparationPlansPaths[ALERT];
  const { properties } = get.responses[200].content['application/json'].schema;
  const now = new Date();
  const alert = evaluateAlert([{ id: 'o1', confirmedAt: now, deliveryMarker: null }], now);

  assert.deepEqual(Object.keys(properties), [
    ...Object.keys(alert),
    'latestValidPlanId',
    'automaticGeneration',
  ]);
  assert.deepEqual(Object.keys(properties.oldestOrder.properties), Object.keys(alert.oldestOrder));
  assert.deepEqual(properties.reason.enum, Object.values(AlertReason));
  for (const field of ['reason', 'oldestOrder', 'latestValidPlanId']) {
    assert.equal(properties[field].nullable, true, field);
  }
  assert.match(get.responses[403].description, /plans:generate/);
});

test('AI08: the special pizza simulation is documented: no key, nothing stored, its errors', () => {
  const { post } = preparationPlansPaths[SIMULATION];
  const codes = (status) =>
    Object.values(post.responses[status].content['application/json'].examples).map(
      (example) => example.value.error.code,
    );
  const body = post.requestBody.content['application/json'].schema;
  const generation =
    preparationPlansPaths['/preparation-plans'].post.requestBody.content['application/json'].schema;

  assert.equal(post.parameters, undefined); // no Idempotency-Key
  assert.equal(post.requestBody.required, true);
  assert.deepEqual(body.required, ['pizza']);
  assert.deepEqual(body.properties.pizza.required, ['kind', 'pizzaProductId', 'sizeId']);
  assert.deepEqual(body.properties.pizza.properties.kind.enum, ['PREDEFINED', 'PERSONALIZED']);
  assert.equal(body.properties.algorithm, generation.properties.algorithm);
  assert.equal(body.properties.horizonSeconds, generation.properties.horizonSeconds);
  assert.equal(body.properties.requestId.format, 'uuid');

  const result = post.responses[200].content['application/json'].schema;
  assert.equal('id' in result.properties, false);
  assert.ok(result.properties.specialPizza && result.properties.previousPlanId);
  assert.equal(post.responses[201], undefined);
  assert.deepEqual(codes(422), ['SPECIAL_PIZZA_NOT_PLANNABLE', 'AI_INVALID_DATA']);
  assert.deepEqual(codes(409), ['KITCHEN_CONFIGURATION_NOT_ACTIVE']);
  assert.match(post.responses[403].description, /plans:generate/);
});
