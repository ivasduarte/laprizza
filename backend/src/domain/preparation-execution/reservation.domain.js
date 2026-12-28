/** A reservation whose use was never stored is abandoned after this long (the process stopped). */
export const ABANDONED_RESERVATION_MS = 60_000;

/**
 * BCK17: whether a reservation without its stored use is too old to be still being stored. Only
 * its age tells a slow request from one that was lost.
 * @param {{reservedAt: Date}} reservation
 * @param {Date} now
 */
export function isReservationExpired({ reservedAt }, now) {
  return now.getTime() - new Date(reservedAt).getTime() > ABANDONED_RESERVATION_MS;
}
