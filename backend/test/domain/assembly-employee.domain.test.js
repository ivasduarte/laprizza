import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isEmployeeReservationAbandoned } from '../../src/domain/preparation-execution/assembly-employee.domain.js';
import { ABANDONED_RESERVATION_MS } from '../../src/domain/preparation-execution/reservation.domain.js';

const RESERVED_AT = new Date('2026-12-27T12:00:00Z');
const after = (ms) => new Date(RESERVED_AT.getTime() + ms);

const abandoned = (execution, now) =>
  isEmployeeReservationAbandoned({
    reservation: { executionId: 'exec-1', reservedAt: RESERVED_AT },
    execution,
    now,
  });

describe('BCK17 abandoned reservation of an assembly employee', () => {
  it('never abandons an open assembly, however long it takes', () => {
    assert.equal(abandoned({ id: 'exec-1' }, after(ABANDONED_RESERVATION_MS * 100)), false);
  });

  it('abandons at once the employee of an assembly that has ended', () => {
    assert.equal(abandoned({ id: 'exec-1', assembly: { endedAt: after(1) } }, after(2)), true);
  });

  it('waits before abandoning a reservation whose start is not stored', () => {
    for (const execution of [undefined, { id: 'exec-2' }]) {
      assert.equal(abandoned(execution, after(ABANDONED_RESERVATION_MS)), false);
      assert.equal(abandoned(execution, after(ABANDONED_RESERVATION_MS + 1)), true);
    }
  });
});
