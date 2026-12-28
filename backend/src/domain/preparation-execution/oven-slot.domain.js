import { isReservationExpired } from './reservation.domain.js';

/**
 * BCK17: whether a slot reservation no longer protects a cooking, so another pizza may take it.
 *  - Its cooking has ended: only the release is missing.
 *  - It has no cooking in this slot: the start was not stored, or is still being stored. Only
 *    the age of the reservation tells them apart.
 *
 * @param {object} input
 * @param {{executionId: string, reservedAt: Date}} input.reservation - Current holder.
 * @param {object|undefined} input.execution - Execution of the pizza that holds the slot.
 * @param {{ovenId: string, slot: number}} input.ovenSlot
 * @param {Date} input.now
 */
export function isSlotReservationAbandoned({ reservation, execution, ovenSlot, now }) {
  const cooking = execution?.id === reservation.executionId ? execution.cooking : null;
  const cooksHere = cooking?.ovenId === ovenSlot.ovenId && cooking.slot === ovenSlot.slot;
  return cooksHere ? Boolean(cooking.endedAt) : isReservationExpired(reservation, now);
}
