import OvenSlot from './oven-slot.model.js';
import { createReservationRepository } from './reservation.repository.js';

/**
 * An oven slot is `{kitchenConfigurationId: string, ovenId: string, slot: number}`. The
 * configuration id has no ":" and the slot is a number, so the key is never ambiguous.
 */
const keyOf = ({ kitchenConfigurationId, ovenId, slot }) =>
  `${kitchenConfigurationId}:${ovenId}:${slot}`;

export const { reserve, findHolder, takeOver, cancel, release } = createReservationRepository(
  OvenSlot,
  keyOf,
);
