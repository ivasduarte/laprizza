import test from 'node:test';
import assert from 'node:assert/strict';
import { openApiSpecs } from '../../src/api/openapi.js';
import { SUPPORTED_API_VERSIONS } from '../../src/api/api-versions.js';
import { PreparationRole } from '../../src/domain/pizza-component-type/pizza-component-types.domain.js';

const operation = (spec) => spec.paths['/planning/schedule']?.post;

test('AI07: POST /planning/schedule is documented in every API version', () => {
  for (const version of SUPPORTED_API_VERSIONS) {
    const op = operation(openApiSpecs[version]);
    assert.ok(op, `missing in ${version}`);
    assert.deepEqual(op.security, [{ BearerAuth: [] }]);
  }
});

test('AI07: the documented request matches the validated one', () => {
  const body = operation(openApiSpecs.v2).requestBody.content['application/json'].schema;
  const algorithm = body.properties.algorithm;
  assert.deepEqual(body.required, ['algorithm']);
  assert.deepEqual(algorithm.properties.name.enum, [
    'baseline',
    'exhaustive',
    'constructive',
    'insertion-local-search',
    'best-of-both',
  ]);
  const limit = algorithm.properties.parameters.properties.timeLimitSeconds;
  assert.equal(limit.minimum, 1);
  assert.equal(limit.maximum, 300);
  assert.equal(limit.default, 10);
  const evaluations = algorithm.properties.parameters.properties.maxEvaluations;
  assert.deepEqual(
    [evaluations.minimum, evaluations.maximum, evaluations.default],
    [1, 1_000_000, 20_000],
  );
});

test('AI07: every answer of the route is documented', () => {
  const responses = Object.keys(operation(openApiSpecs.v2).responses).sort();
  assert.deepEqual(responses, ['200', '400', '401', '403', '409', '422', '503', '504']);
  const conflicts = Object.values(
    operation(openApiSpecs.v2).responses[409].content['application/json'].examples,
  ).map((e) => e.value.error.code);
  assert.deepEqual(conflicts, [
    'KITCHEN_CONFIGURATION_NOT_ACTIVE',
    'NO_PENDING_PIZZAS',
    'NO_PLANNABLE_PIZZAS',
  ]);
});

test('AI07: the plan example is consistent with its own tables and objective', () => {
  const plan = operation(openApiSpecs.v2).responses[200].content['application/json'].example;
  for (const a of plan.activities) {
    assert.equal(a.assembly.endOffset - a.assembly.startOffset, a.assembly.duration);
    assert.equal(a.cooking.endOffset - a.cooking.startOffset, a.cooking.duration);
    assert.ok(a.cooking.startOffset >= a.assembly.endOffset);
    assert.ok(Number.isInteger(a.releaseOffset) && a.releaseOffset >= 0);
    assert.ok(a.assembly.startOffset >= a.releaseOffset);
  }
  const total = (key) => plan.tables.reduce((sum, t) => sum + t[key], 0);
  for (const t of plan.tables) {
    assert.equal(t.waitingSeconds, t.lastReadyOffset - t.confirmedOffset);
    assert.equal(t.readinessGapSeconds, t.lastReadyOffset - t.firstReadyOffset);
  }
  assert.equal(plan.objective.totalWaitingSeconds, total('waitingSeconds'));
  assert.equal(plan.objective.totalReadinessGapSeconds, total('readinessGapSeconds'));
  assert.equal(
    plan.objective.planFinishSeconds,
    Math.max(...plan.activities.map((a) => a.cooking.endOffset)),
  );
});

test('AI07: the pizza queue documents the preparation role of each component', () => {
  const item =
    openApiSpecs.v2.paths['/pizza-queue'].get.responses[200].content['application/json'].schema
      .items.properties.item;
  const role = item.properties.components.items.properties.role;
  assert.deepEqual(role.enum, Object.values(PreparationRole));
  assert.equal(role.nullable, true);
});

test('WEB11: the pizza queue documents the marker assignment of each order', () => {
  const order =
    openApiSpecs.v2.paths['/pizza-queue'].get.responses[200].content['application/json'].schema
      .items.properties.order;
  const assignment = order.properties.markerAssignment;
  assert.equal(assignment.nullable, true);
  assert.deepEqual(Object.keys(assignment.properties), ['code', 'assignedAt', 'releasedAt']);
});

test('AI12.14: the comparison is documented with its limits and every answer', () => {
  for (const version of SUPPORTED_API_VERSIONS) {
    const op = openApiSpecs[version].paths['/planning/schedule/comparison'].post;
    const { algorithms } = op.requestBody.content['application/json'].schema.properties;
    assert.deepEqual([algorithms.minItems, algorithms.maxItems], [2, 5]);
    assert.equal(algorithms.items.properties.parameters.properties.timeLimitSeconds.maximum, 30);
    assert.deepEqual(Object.keys(op.responses).sort(), [
      '200',
      '400',
      '401',
      '403',
      '409',
      '422',
      '503',
      '504',
    ]);
    assert.deepEqual(op.responses[200].content['application/json'].schema.required, [
      'snapshotId',
      'planOrigin',
      'best',
      'plans',
    ]);
  }
});
