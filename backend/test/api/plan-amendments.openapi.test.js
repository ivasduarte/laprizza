import test from 'node:test';
import assert from 'node:assert/strict';
import { openApiSpecs } from '../../src/api/openapi.js';
import { planAmendmentsPaths } from '../../src/api/plan-amendments/plan-amendments.openapi.js';
import { SUPPORTED_API_VERSIONS } from '../../src/api/api-versions.js';
import {
  MAX_AMENDMENT_REASON_LENGTH,
  MAX_AVAILABILITY_CHANGES,
} from '../../src/application/plan-amendment/plan-amendment.service.js';
import { MissingReason } from '../../src/application/plan-amendment/missing-work.service.js';
import {
  AmendmentErrorCode,
  AmendmentStatus,
  AmendmentWarning,
  PizzaChange,
  SupersessionReason,
} from '../../src/domain/plan-amendment/plan-amendment.domain.js';

const AMENDMENTS = '/preparation-plans/amendments';
const ONE = `${AMENDMENTS}/{amendmentId}`;
const CONFIRM = `${ONE}/confirm`;

const operations = () =>
  Object.entries(planAmendmentsPaths).flatMap(([path, item]) =>
    Object.entries(item).map(([method, operation]) => ({ path, method, operation })),
  );

const amendmentSchema = () =>
  planAmendmentsPaths[ONE].get.responses[200].content['application/json'].schema;

test('BCK15: the amendment endpoints are documented in every API version', () => {
  assert.deepEqual(
    operations().map(({ path, method }) => `${method.toUpperCase()} ${path}`),
    [
      'GET /preparation-plans/missing-work',
      `GET ${AMENDMENTS}`,
      `POST ${AMENDMENTS}`,
      `GET ${ONE}`,
      `POST ${CONFIRM}`,
    ],
  );
  for (const version of SUPPORTED_API_VERSIONS) {
    for (const path of Object.keys(planAmendmentsPaths)) {
      assert.ok(openApiSpecs[version].paths[path], `${version} ${path}`);
    }
  }
});

test('BCK15: every endpoint needs a session and declares its path parameters', () => {
  for (const { path, operation } of operations()) {
    assert.deepEqual(operation.security, [{ BearerAuth: [] }], path);
    assert.ok(operation.responses[401] && operation.responses[403], path);
    const names = [...path.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    const declared = (operation.parameters ?? []).filter((p) => p.in === 'path').map((p) => p.name);
    assert.deepEqual(declared, names, path);
  }
});

test('BCK15: the requests that change state need an Idempotency-Key', () => {
  for (const operation of [
    planAmendmentsPaths[AMENDMENTS].post,
    planAmendmentsPaths[CONFIRM].post,
  ]) {
    const header = operation.parameters.find((p) => p.in === 'header');
    assert.equal(header.name, 'Idempotency-Key');
    assert.equal(header.required, true);
  }
});

test('BCK15: the documented limits and enums match the code', () => {
  const body = planAmendmentsPaths[AMENDMENTS].post.requestBody.content['application/json'].schema;
  assert.equal(body.properties.reason.maxLength, MAX_AMENDMENT_REASON_LENGTH);
  assert.equal(body.properties.availabilityChanges.maxItems, MAX_AVAILABILITY_CHANGES);
  assert.deepEqual(body.required, ['expectedActivePlanId', 'reason']);

  const schema = amendmentSchema();
  assert.deepEqual(schema.properties.status.enum, Object.values(AmendmentStatus));
  assert.deepEqual(
    schema.properties.comparison.properties.pizzas.items.properties.change.enum,
    Object.values(PizzaChange),
  );
  assert.deepEqual(
    schema.properties.wouldSupersede.items.properties.reason.enum,
    Object.values(SupersessionReason),
  );
  assert.deepEqual(
    schema.properties.warnings.items.properties.code.enum,
    Object.values(AmendmentWarning),
  );
  const missing =
    planAmendmentsPaths['/preparation-plans/missing-work'].get.responses[200].content[
      'application/json'
    ].schema;
  assert.deepEqual(
    missing.properties.items.items.properties.reason.enum,
    Object.values(MissingReason),
  );
});

test('BCK15: the documented confirmation errors use the codes the service throws', () => {
  const examples =
    planAmendmentsPaths[CONFIRM].post.responses[409].content['application/json'].examples;
  const codes = Object.values(examples).map((example) => example.value.error.code);
  assert.ok(codes.includes(AmendmentErrorCode.AMENDMENT_ALREADY_CONFIRMED));
  assert.ok(codes.includes(AmendmentErrorCode.AMENDMENT_STALE));
  assert.equal(codes.includes('STARTED_WORK_AFFECTED'), false, 'in-progress work never blocks');
  assert.ok(codes.includes('ACTIVE_PLAN_CHANGED'));
  assert.deepEqual(
    planAmendmentsPaths[ONE].get.responses[404].content['application/json'].examples
      .amendmentNotFound.value.error.code,
    AmendmentErrorCode.AMENDMENT_NOT_FOUND,
  );
});
