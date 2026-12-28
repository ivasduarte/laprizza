import { isReservationExpired } from './reservation.domain.js';

/**
 * BCK17: whether the reservation of an employee no longer protects an assembly, so another pizza
 * may take it.
 *  - Its assembly has ended: only the release is missing.
 *  - Its execution is not the one of the pizza: the start was not stored, or is still being
 *    stored. Only the age of the reservation tells them apart.
 *
 * @param {object} input
 * @param {{executionId: string, reservedAt: Date}} input.reservation - Current holder.
 * @param {object|undefined} input.execution - Execution of the pizza that holds the employee.
 * @param {Date} input.now
 */
export function isEmployeeReservationAbandoned({ reservation, execution, now }) {
  return execution?.id === reservation.executionId
    ? Boolean(execution.assembly?.endedAt)
    : isReservationExpired(reservation, now);
}
