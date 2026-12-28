import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createExecution,
  Departure,
  ExecutionErrorCode as Code,
  MAX_DEPARTURE_REASON_LENGTH,
  orderStatusAfterStart,
} from '../../src/domain/preparation-execution/preparation-execution.domain.js';

const ORIGIN = new Date('2026-12-26T12:00:00.000Z');
const later = (seconds) => new Date(ORIGIN.getTime() + seconds * 1000);
const employee = (id) => ({ id, type: 'ASSEMBLY_EMPLOYEE', capacity: 1 });
const assembly = (pizzaId, employeeId, startOffset) => ({
  pizzaId,
  assembly: { employeeId, startOffset, endOffset: startOffset + 55 },
});

function input(overrides = {}) {
  const kitchen = {
    id: 'kitchen-1',
    resourceConfigVersion: 3,
    operationalResources: [
      employee('emp-1'),
      employee('emp-2'),
      { id: 'oven-1', type: 'OVEN', capacity: 4 },
    ],
    resourceAvailabilityOverrides: [],
  };
  return {
    id: 'exec-1',
    workItemId: 'p1',
    order: { status: 'CONFIRMED', workItems: [{ id: 'p1', status: 'QUEUED' }] },
    activePlan: {
      planVersion: 7,
      planOrigin: ORIGIN,
      input: {
        snapshot: {
          kitchenConfiguration: kitchen,
          queue: { pizzas: [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }] },
        },
      },
      result: {
        activities: [
          assembly('p1', 'emp-1', 0),
          assembly('p2', 'emp-2', 0),
          assembly('p3', 'emp-1', 60),
        ],
      },
    },
    kitchen,
    queuedPizzaIds: new Set(['p1', 'p2', 'p3']),
    employeeId: 'emp-1',
    startedBy: 'user-1',
    startedAt: ORIGIN,
    toleranceSeconds: 30,
    ...overrides,
  };
}

/** Input for starting p3 (second pizza of emp-1) while p1 is still waiting. */
const secondInLine = (overrides) =>
  input({
    workItemId: 'p3',
    order: { status: 'IN_PREPARATION', workItems: [{ id: 'p3', status: 'QUEUED' }] },
    startedAt: later(60),
    ...overrides,
  });

const refusedWith = (value, code) => assert.throws(() => createExecution(value), { code });

describe('BCK16 preparation execution', () => {
  it('records a start that follows the plan, without reason', () => {
    assert.deepEqual(createExecution(input({ reason: 'ignored' })), {
      id: 'exec-1',
      workItemId: 'p1',
      planVersion: 7,
      startedAt: ORIGIN,
      startedBy: 'user-1',
      employeeId: 'emp-1',
      departures: [],
      reason: null,
    });
  });

  it('refuses a pizza that does not exist in the order', () => {
    refusedWith(input({ workItemId: 'x' }), Code.PIZZA_NOT_FOUND);
  });

  for (const status of ['READY', 'SERVED', 'CANCELLED']) {
    it(`refuses a ${status} order`, () => {
      const order = { status, workItems: [{ id: 'p1', status: 'QUEUED' }] };
      refusedWith(input({ order }), Code.ORDER_NOT_STARTABLE);
    });
  }

  for (const status of ['IN_PROGRESS', 'COMPLETED']) {
    it(`refuses a ${status} pizza`, () => {
      const order = { status: 'IN_PREPARATION', workItems: [{ id: 'p1', status }] };
      refusedWith(input({ order }), Code.PIZZA_NOT_QUEUED);
    });
  }

  it('refuses without an Active plan', () => {
    refusedWith(input({ activePlan: null }), Code.NO_ACTIVE_PLAN);
  });

  it('refuses a pizza outside the Active plan', () => {
    const order = { status: 'CONFIRMED', workItems: [{ id: 'p9', status: 'QUEUED' }] };
    refusedWith(input({ workItemId: 'p9', order }), Code.PIZZA_NOT_IN_ACTIVE_PLAN);
  });

  it('refuses another kitchen or resource configuration version', () => {
    const { kitchen } = input();
    for (const change of [{ id: 'kitchen-2' }, { resourceConfigVersion: 4 }]) {
      refusedWith(
        input({ kitchen: { ...kitchen, ...change } }),
        Code.KITCHEN_CONFIGURATION_MISMATCH,
      );
    }
  });

  it('refuses an unknown employee or a resource that is not an employee', () => {
    refusedWith(input({ employeeId: 'nobody' }), Code.EMPLOYEE_NOT_FOUND);
    refusedWith(input({ employeeId: 'oven-1' }), Code.EMPLOYEE_NOT_FOUND);
  });

  it('refuses an employee blocked at the start time', () => {
    const value = input();
    value.kitchen.resourceAvailabilityOverrides.push({
      resourceId: 'emp-1',
      available: false,
      startAt: later(-60),
      endAt: later(60),
    });
    refusedWith(value, Code.EMPLOYEE_UNAVAILABLE);
  });

  it('refuses an employee with an open assembly, whatever the departures (BCK17)', () => {
    assert.throws(() => createExecution(input({ employeeId: 'emp-2', openAssemblyId: 'p9' })), {
      code: Code.EMPLOYEE_BUSY,
      openAssembly: { employeeId: 'emp-2', workItemId: 'p9' },
    });
  });

  it('flags a different employee', () => {
    const execution = createExecution(input({ employeeId: 'emp-2', reason: 'Break' }));
    assert.deepEqual(execution.departures, [Departure.DIFFERENT_EMPLOYEE]);
  });

  it('flags a different order within the planned employee', () => {
    const execution = createExecution(secondInLine({ reason: 'Table in a hurry' }));
    assert.deepEqual(execution.departures, [Departure.DIFFERENT_ORDER]);
  });

  it('does not flag the order when the earlier pizza has already started', () => {
    const execution = createExecution(secondInLine({ queuedPizzaIds: new Set(['p2', 'p3']) }));
    assert.deepEqual(execution.departures, []);
  });

  it('accepts the tolerance limits and flags beyond them', () => {
    for (const seconds of [-30, 30]) {
      assert.deepEqual(createExecution(input({ startedAt: later(seconds) })).departures, []);
    }
    for (const seconds of [-31, 31]) {
      const execution = createExecution(input({ startedAt: later(seconds), reason: 'Late' }));
      assert.deepEqual(execution.departures, [Departure.OUTSIDE_TIME_TOLERANCE]);
    }
  });

  it('requires a reason and lists the departures', () => {
    for (const reason of [undefined, '   ', 42]) {
      assert.throws(() => createExecution(input({ employeeId: 'emp-2', reason })), {
        code: Code.DEPARTURE_REASON_REQUIRED,
        departures: [Departure.DIFFERENT_EMPLOYEE],
      });
    }
  });

  it('limits the reason length after trimming', () => {
    const max = 'a'.repeat(MAX_DEPARTURE_REASON_LENGTH);
    const execution = createExecution(input({ employeeId: 'emp-2', reason: ` ${max} ` }));
    assert.equal(execution.reason, max);
    refusedWith(input({ employeeId: 'emp-2', reason: `${max}a` }), Code.DEPARTURE_REASON_TOO_LONG);
  });

  it('fails on wiring mistakes', () => {
    for (const bad of [{ id: '' }, { startedBy: '' }, { startedAt: 'now' }, { toleranceSeconds: undefined }]) {
      assert.throws(() => createExecution(input(bad)), Error);
    }
  });

  it('puts a startable order in preparation, whatever its other pizzas are doing', () => {
    for (const other of ['QUEUED', 'IN_PROGRESS', 'COMPLETED']) {
      const order = {
        status: 'CONFIRMED',
        workItems: [
          { id: 'p1', status: 'QUEUED' },
          { id: 'p2', status: other },
        ],
      };
      assert.equal(orderStatusAfterStart(order, 'p1'), 'IN_PREPARATION');
      assert.equal(order.workItems[0].status, 'QUEUED');
    }
  });

  it('never moves a cancelled order', () => {
    const order = { status: 'CANCELLED', workItems: [{ id: 'p1', status: 'QUEUED' }] };
    assert.equal(orderStatusAfterStart(order, 'p1'), 'CANCELLED');
  });
});
