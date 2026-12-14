import test from 'node:test';
import assert from 'node:assert/strict';
import { DomainError } from '../../src/domain/domain-error.js';
import {
  DEFAULT_COMPUTATION_BUDGET_SECONDS,
  DEFAULT_REVIEW_SECONDS,
  GenerationMode,
  PlanErrorCode,
  PlanStatus,
  assertCanActivate,
  assertCanSave,
  assertCanSupersede,
  canTransition,
  isExpired,
  offsetSeconds,
  planOriginFor,
} from '../../src/domain/preparation-plan/preparation-plan.domain.js';

const SNAPSHOT_AT = new Date('2026-12-04T12:00:00.250Z');
const ORIGIN = new Date('2026-12-04T12:01:30.250Z');
const BEFORE_ORIGIN = new Date('2026-12-04T12:01:30.249Z');

const plan = (overrides = {}) => ({
  status: PlanStatus.PROPOSED,
  simulated: false,
  feasible: true,
  planOrigin: ORIGIN,
  ...overrides,
});

const rejectsWith = (code) => (err) => {
  assert.ok(err instanceof DomainError);
  assert.equal(err.code, code);
  assert.match(err.message, /^Invalid preparation plan: /);
  return true;
};

test('BCK14: the states, generation modes and error codes are fixed', () => {
  assert.deepEqual(Object.values(PlanStatus), ['PROPOSED', 'SAVED', 'ACTIVE', 'SUPERSEDED']);
  assert.deepEqual(Object.values(GenerationMode), ['AUTOMATIC', 'MANUAL']);
  assert.deepEqual(Object.values(PlanErrorCode), [
    'INVALID_PLAN_TRANSITION',
    'STALE_PLAN',
    'SIMULATED_PLAN',
    'PLAN_INFEASIBLE',
  ]);
  for (const values of [PlanStatus, GenerationMode, PlanErrorCode]) {
    assert.ok(Object.isFrozen(values));
  }
  assert.equal(DEFAULT_COMPUTATION_BUDGET_SECONDS, 30);
  assert.equal(DEFAULT_REVIEW_SECONDS, 60);
});

test('BCK14: only the lifecycle transitions of the statement are allowed', () => {
  const { PROPOSED, SAVED, ACTIVE, SUPERSEDED } = PlanStatus;
  const allowed = [
    [PROPOSED, SAVED],
    [SAVED, ACTIVE],
    [SAVED, SUPERSEDED], // D5: a saved plan is replaced without having been Active
    [ACTIVE, SUPERSEDED],
  ];
  for (const from of Object.values(PlanStatus)) {
    for (const to of Object.values(PlanStatus)) {
      const expected = allowed.some(([a, b]) => a === from && b === to);
      assert.equal(canTransition(from, to), expected, `${from} -> ${to}`);
    }
  }
  assert.equal(canTransition('UNKNOWN', SAVED), false);
  assert.equal(canTransition(undefined, SAVED), false);
});

test('BCK14: the plan origin leaves 30 s for the calculation and 60 s for the review', () => {
  assert.deepEqual(planOriginFor(SNAPSHOT_AT), ORIGIN);
  assert.deepEqual(
    planOriginFor(SNAPSHOT_AT, { computationBudgetSeconds: 10, reviewSeconds: 120 }),
    new Date('2026-12-04T12:02:10.250Z'),
  );
  // The snapshot time keeps its milliseconds: it is an operational timestamp.
  assert.equal(planOriginFor(SNAPSHOT_AT).getUTCMilliseconds(), 250);
});

test('BCK14: the plan origin rejects invalid input', () => {
  for (const snapshotAt of [undefined, null, '2026-12-04T12:00:00Z', new Date('invalid')]) {
    assert.throws(() => planOriginFor(snapshotAt), /valid date/);
  }
  for (const options of [
    { computationBudgetSeconds: 0 },
    { computationBudgetSeconds: -1 },
    { computationBudgetSeconds: 1.5 },
    { reviewSeconds: 0 },
    { reviewSeconds: '60' },
  ]) {
    assert.throws(() => planOriginFor(SNAPSHOT_AT, options), /positive whole seconds/);
  }
});

test('BCK14: a plan expires at its origin, not one millisecond before', () => {
  assert.equal(isExpired(plan(), BEFORE_ORIGIN), false);
  assert.equal(isExpired(plan(), ORIGIN), true);
  assert.equal(isExpired(plan(), new Date('2026-12-04T13:00:00Z')), true);
});

test('BCK14 (D7): offsets are whole seconds from the origin, rounded as requested', () => {
  const at = (iso) => new Date(iso);
  // 2.4 s after the origin
  assert.equal(offsetSeconds(at('2026-12-04T12:01:32.650Z'), ORIGIN, 'down'), 2);
  assert.equal(offsetSeconds(at('2026-12-04T12:01:32.650Z'), ORIGIN, 'up'), 3);
  // 2.4 s before the origin: negative offsets are allowed
  assert.equal(offsetSeconds(at('2026-12-04T12:01:27.850Z'), ORIGIN, 'down'), -3);
  assert.equal(offsetSeconds(at('2026-12-04T12:01:27.850Z'), ORIGIN, 'up'), -2);
  // Exact seconds are not changed, and the origin itself is 0 (never -0)
  assert.equal(offsetSeconds(at('2026-12-04T12:00:00.250Z'), ORIGIN, 'down'), -90);
  assert.ok(Object.is(offsetSeconds(ORIGIN, ORIGIN, 'up'), 0));
  assert.ok(Object.is(offsetSeconds(at('2026-12-04T12:01:29.500Z'), ORIGIN, 'up'), 0));
});

test('BCK14 (D7): offsets reject invalid dates and unknown rounding', () => {
  assert.throws(() => offsetSeconds(new Date('invalid'), ORIGIN, 'down'), /valid dates/);
  assert.throws(() => offsetSeconds(ORIGIN, undefined, 'down'), /valid dates/);
  assert.throws(() => offsetSeconds(ORIGIN, ORIGIN, 'nearest'), /Unknown rounding/);
});

test('BCK14: a valid, feasible and operational PROPOSED plan can be saved', () => {
  assert.doesNotThrow(() => assertCanSave(plan(), BEFORE_ORIGIN));
});

test('BCK14: saving is refused for the wrong state, a simulation, an expired or an infeasible plan', () => {
  for (const status of [PlanStatus.SAVED, PlanStatus.ACTIVE, PlanStatus.SUPERSEDED]) {
    assert.throws(
      () => assertCanSave(plan({ status }), BEFORE_ORIGIN),
      rejectsWith(PlanErrorCode.INVALID_PLAN_TRANSITION),
    );
  }
  assert.throws(
    () => assertCanSave(plan({ simulated: true }), BEFORE_ORIGIN),
    rejectsWith(PlanErrorCode.SIMULATED_PLAN),
  );
  assert.throws(() => assertCanSave(plan(), ORIGIN), rejectsWith(PlanErrorCode.STALE_PLAN));
  assert.throws(
    () => assertCanSave(plan({ feasible: false }), BEFORE_ORIGIN),
    rejectsWith(PlanErrorCode.PLAN_INFEASIBLE),
  );
});

test('BCK14: the state is checked before the other rules', () => {
  // An expired, infeasible simulation that was already saved still reports the wrong state.
  const saved = plan({ status: PlanStatus.SAVED, simulated: true, feasible: false });
  assert.throws(
    () => assertCanSave(saved, ORIGIN),
    rejectsWith(PlanErrorCode.INVALID_PLAN_TRANSITION),
  );
});

test('BCK14: only a valid, operational SAVED plan can be activated', () => {
  const saved = plan({ status: PlanStatus.SAVED });
  assert.doesNotThrow(() => assertCanActivate(saved, BEFORE_ORIGIN));

  for (const status of [PlanStatus.PROPOSED, PlanStatus.ACTIVE, PlanStatus.SUPERSEDED]) {
    assert.throws(
      () => assertCanActivate(plan({ status }), BEFORE_ORIGIN),
      rejectsWith(PlanErrorCode.INVALID_PLAN_TRANSITION),
    );
  }
  assert.throws(
    () => assertCanActivate({ ...saved, simulated: true }, BEFORE_ORIGIN),
    rejectsWith(PlanErrorCode.SIMULATED_PLAN),
  );
  assert.throws(() => assertCanActivate(saved, ORIGIN), rejectsWith(PlanErrorCode.STALE_PLAN));
});

test('BCK14: a SAVED or ACTIVE plan can be superseded, even after its validity ended', () => {
  assert.doesNotThrow(() => assertCanSupersede(plan({ status: PlanStatus.SAVED })));
  assert.doesNotThrow(() => assertCanSupersede(plan({ status: PlanStatus.ACTIVE })));
  for (const status of [PlanStatus.PROPOSED, PlanStatus.SUPERSEDED]) {
    assert.throws(
      () => assertCanSupersede(plan({ status })),
      rejectsWith(PlanErrorCode.INVALID_PLAN_TRANSITION),
    );
  }
  assert.throws(() => assertCanSupersede(undefined), /unknown plan cannot become SUPERSEDED/);
});
