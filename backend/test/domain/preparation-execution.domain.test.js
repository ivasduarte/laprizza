import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DepartureType,
  ExecutionErrorCode,
  ExecutionStartError,
  MAX_REASON_LENGTH,
  startExecution,
} from '../../src/domain/preparation-execution/preparation-execution.domain.js';
import { DomainError } from '../../src/domain/domain-error.js';

const ORIGIN = new Date('2026-12-26T12:00:00.000Z');
const after = (seconds) => new Date(ORIGIN.getTime() + seconds * 1000);
const TOLERANCE = 60;

const activity = (pizzaId, employeeId, startOffset) => ({
  pizzaId,
  assembly: { employeeId, startOffset, endOffset: startOffset + 55 },
  cooking: {
    ovenId: 'oven-1',
    slot: 1,
    startOffset: startOffset + 55,
    endOffset: startOffset + 135,
  },
});

// emp-1 prepares p1 and then p2; emp-2 prepares p3 in parallel.
const ACTIVITIES = [
  activity('p1', 'emp-1', 0),
  activity('p2', 'emp-1', 55),
  activity('p3', 'emp-2', 10),
];

const mockPlan = (overrides = {}) => ({
  id: 'plan-1',
  status: 'ACTIVE',
  planVersion: 7,
  planOrigin: ORIGIN,
  input: { snapshot: { queue: { pizzas: ACTIVITIES.map((a) => ({ id: a.pizzaId })) } } },
  result: { activities: ACTIVITIES },
  ...overrides,
});

const mockKitchen = (overrides = []) => ({
  operationalResources: [
    { id: 'emp-1', type: 'ASSEMBLY_EMPLOYEE', capacity: 1, availability: true },
    { id: 'emp-2', type: 'ASSEMBLY_EMPLOYEE', capacity: 1, availability: true },
    { id: 'oven-1', type: 'OVEN', capacity: 4, availability: true },
  ],
  resourceAvailabilityOverrides: overrides,
});

const state = (id, status = 'QUEUED', orderStatus = 'CONFIRMED') => ({ id, status, orderStatus });

const start = (input = {}) =>
  startExecution({
    id: 'exec-1',
    workItem: state('p1'),
    workItemStates: [state('p1'), state('p2'), state('p3')],
    activePlan: mockPlan(),
    kitchen: mockKitchen(),
    employeeId: 'emp-1',
    responsibleUserId: 'user-1',
    startedAt: ORIGIN,
    startToleranceSeconds: TOLERANCE,
    ...input,
  });

const refusal = (code, details) => (err) => {
  assert.ok(err instanceof ExecutionStartError);
  assert.ok(err instanceof DomainError);
  assert.equal(err.code, code);
  if (details !== undefined) assert.deepEqual(err.details, details);
  return true;
};

test('BCK16 domain: a start that follows the plan needs no reason', () => {
  assert.deepEqual(start(), {
    id: 'exec-1',
    workItemId: 'p1',
    planVersion: 7,
    startedAt: ORIGIN,
    responsibleUserId: 'user-1',
    employeeId: 'emp-1',
    departures: [],
    reason: null,
  });
});

test('BCK16 domain: only a queued pizza can start', () => {
  for (const status of ['IN_PROGRESS', 'COMPLETED', 'UNKNOWN']) {
    assert.throws(
      () => start({ workItem: state('p1', status, 'IN_PREPARATION') }),
      refusal(ExecutionErrorCode.PIZZA_NOT_QUEUED, { workItemId: 'p1', status }),
    );
  }
});

test('BCK16 domain: the order must be confirmed or in preparation', () => {
  assert.equal(start({ workItem: state('p1', 'QUEUED', 'IN_PREPARATION') }).workItemId, 'p1');
  for (const orderStatus of ['READY', 'SERVED', 'CANCELLED']) {
    assert.throws(
      () => start({ workItem: state('p1', 'QUEUED', orderStatus) }),
      refusal(ExecutionErrorCode.ORDER_NOT_STARTABLE, { workItemId: 'p1', orderStatus }),
    );
  }
});

test('BCK16 domain: without an active plan the start is refused', () => {
  for (const activePlan of [
    null,
    mockPlan({ status: 'SAVED' }),
    mockPlan({ status: 'SUPERSEDED' }),
  ]) {
    assert.throws(() => start({ activePlan }), refusal(ExecutionErrorCode.NO_ACTIVE_PLAN));
  }
});

test('BCK16 domain: a pizza outside the active plan, or without a planned assembly, is refused', () => {
  const details = (workItemId) => ({ workItemId, planVersion: 7 });
  assert.throws(
    () => start({ workItem: state('p9') }),
    refusal(ExecutionErrorCode.PIZZA_NOT_IN_ACTIVE_PLAN, details('p9')),
  );
  assert.throws(
    () => start({ activePlan: mockPlan({ result: { activities: [] } }) }),
    refusal(ExecutionErrorCode.PIZZA_NOT_IN_ACTIVE_PLAN, details('p1')),
  );
});

test('BCK16 domain: the employee must be an assembly employee of the kitchen', () => {
  for (const employeeId of ['emp-9', 'oven-1', undefined]) {
    assert.throws(
      () => start({ employeeId }),
      refusal(ExecutionErrorCode.EMPLOYEE_NOT_FOUND, { employeeId }),
    );
  }
  assert.throws(() => start({ kitchen: {} }), refusal(ExecutionErrorCode.EMPLOYEE_NOT_FOUND));
});

test('BCK16 domain: the employee must be available at the start time', () => {
  const kitchen = mockKitchen([
    { resourceId: 'emp-1', available: false, startAt: after(-60), endAt: after(20) },
  ]);
  assert.throws(
    () => start({ kitchen }),
    refusal(ExecutionErrorCode.EMPLOYEE_UNAVAILABLE, { employeeId: 'emp-1' }),
  );
  assert.equal(start({ kitchen, startedAt: after(20) }).employeeId, 'emp-1');
});

test('BCK16 domain: another employee is a departure', () => {
  assert.deepEqual(start({ employeeId: 'emp-2', reason: 'Swap' }).departures, [
    { type: DepartureType.EMPLOYEE, plannedEmployeeId: 'emp-1', actualEmployeeId: 'emp-2' },
  ]);
});

test('BCK16 domain: starting before an earlier waiting pizza of the same employee is a departure', () => {
  const p2 = { workItem: state('p2'), startedAt: after(55), reason: 'Urgent table' };

  assert.deepEqual(start(p2).departures, [
    { type: DepartureType.ORDER, skippedWorkItemIds: ['p1'] },
  ]);
});

test('BCK16 domain: started, cancelled and other employees pizzas do not change the order', () => {
  const p2 = { workItem: state('p2'), startedAt: after(55) };
  // p3 is planned before p2 and still waits, but for emp-2.
  for (const p1 of [
    state('p1', 'IN_PROGRESS', 'IN_PREPARATION'),
    state('p1', 'COMPLETED', 'READY'),
    state('p1', 'QUEUED', 'CANCELLED'),
  ]) {
    const { departures } = start({ ...p2, workItemStates: [p1, state('p2'), state('p3')] });
    assert.deepEqual(departures, []);
  }
});

test('BCK16 domain: the start time departs from the plan only beyond the tolerance', () => {
  assert.deepEqual(start({ startedAt: after(TOLERANCE) }).departures, []);
  assert.deepEqual(start({ startedAt: after(-TOLERANCE) }).departures, []);

  for (const seconds of [TOLERANCE + 1, -TOLERANCE - 1]) {
    assert.deepEqual(start({ startedAt: after(seconds), reason: 'Rush' }).departures, [
      {
        type: DepartureType.START_TIME,
        plannedStartAt: ORIGIN,
        actualStartAt: after(seconds),
        differenceSeconds: seconds,
      },
    ]);
  }
  assert.equal(
    start({ startedAt: after(1), startToleranceSeconds: 0, reason: 'Rush' }).departures.length,
    1,
  );
});

test('BCK16 domain: a departure without a reason is refused and lists every departure', () => {
  for (const reason of [undefined, null, '', '   ']) {
    assert.throws(
      () => start({ workItem: state('p2'), employeeId: 'emp-2', startedAt: after(300), reason }),
      (err) => {
        assert.equal(err.code, ExecutionErrorCode.DEPARTURE_REASON_REQUIRED);
        assert.deepEqual(
          err.details.departures.map((d) => d.type),
          [DepartureType.EMPLOYEE, DepartureType.ORDER, DepartureType.START_TIME],
        );
        return true;
      },
    );
  }
});

test('BCK16 domain: the reason is trimmed and limited to 500 characters', () => {
  const longest = 'a'.repeat(MAX_REASON_LENGTH);
  assert.equal(MAX_REASON_LENGTH, 500);
  assert.equal(start({ employeeId: 'emp-2', reason: `  ${longest} ` }).reason, longest);
  assert.equal(start({ reason: ' On time ' }).reason, 'On time');
  assert.throws(
    () => start({ employeeId: 'emp-2', reason: `${longest}a` }),
    refusal(ExecutionErrorCode.REASON_TOO_LONG, { maxLength: 500 }),
  );
});

test('BCK16 domain: server data (id, user, time, tolerance) is required', () => {
  assert.throws(() => start({ id: '' }), /needs an id/);
  assert.throws(() => start({ responsibleUserId: null }), /responsible user/);
  assert.throws(() => start({ startedAt: new Date('invalid') }), /valid date/);
  for (const startToleranceSeconds of [undefined, -1, NaN]) {
    assert.throws(() => start({ startToleranceSeconds }), /startToleranceSeconds/);
  }
});
