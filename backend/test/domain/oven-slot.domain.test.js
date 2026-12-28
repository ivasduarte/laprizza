import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isSlotReservationAbandoned } from '../../src/domain/preparation-execution/oven-slot.domain.js';
import { ABANDONED_RESERVATION_MS } from '../../src/domain/preparation-execution/reservation.domain.js';

const RESERVED_AT = new Date('2026-12-27T12:00:00Z');
const after = (ms) => new Date(RESERVED_AT.getTime() + ms);
const LONG_AFTER = after(ABANDONED_RESERVATION_MS * 100);

const abandoned = (cooking, now, executionId = 'exec-1') =>
  isSlotReservationAbandoned({
    reservation: { executionId: 'exec-1', reservedAt: RESERVED_AT },
    execution: { id: executionId, cooking },
    ovenSlot: { ovenId: 'oven-1', slot: 1 },
    now,
  });
const here = { ovenId: 'oven-1', slot: 1, endedAt: null };

describe('BCK17 abandoned oven slot reservation', () => {
  it('never abandons an open cooking, however long it takes', () => {
    assert.equal(abandoned(here, LONG_AFTER), false);
  });

  it('abandons at once the slot of a cooking that has ended', () => {
    assert.equal(abandoned({ ...here, endedAt: after(1) }, after(2)), true);
  });

  it('waits before abandoning a reservation without its cooking', () => {
    const elsewhere = [undefined, { ...here, ovenId: 'oven-2' }, { ...here, slot: 2 }];
    for (const cooking of elsewhere) {
      assert.equal(abandoned(cooking, after(ABANDONED_RESERVATION_MS)), false);
      assert.equal(abandoned(cooking, after(ABANDONED_RESERVATION_MS + 1)), true);
    }
  });

  it('does not trust the cooking of another execution, nor a missing one', () => {
    assert.equal(abandoned(here, LONG_AFTER, 'exec-2'), true);
    const input = {
      reservation: { executionId: 'exec-1', reservedAt: RESERVED_AT },
      execution: undefined,
      ovenSlot: { ovenId: 'oven-1', slot: 1 },
    };
    assert.equal(isSlotReservationAbandoned({ ...input, now: after(1) }), false);
    assert.equal(isSlotReservationAbandoned({ ...input, now: LONG_AFTER }), true);
  });
});
