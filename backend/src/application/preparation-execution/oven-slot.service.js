import { AppError } from '../app-error.js';
import { isSlotReservationAbandoned } from '../../domain/preparation-execution/oven-slot.domain.js';
import * as defaultOrderRepository from '../../infrastructure/orders/order.repository.js';
import * as defaultOvenSlotRepository from '../../infrastructure/preparation-execution/oven-slot.repository.js';
import { createReservationService } from './reservation.service.js';

export const OVEN_SLOT_OCCUPIED = 'OVEN_SLOT_OCCUPIED';

const slotOccupied = ({ ovenId, slot }, workItemId) =>
  new AppError(
    `Slot ${slot} of the oven ${ovenId} is in use by another pizza.`,
    409,
    { ovenId, slot, workItemId },
    OVEN_SLOT_OCCUPIED,
  );

/**
 * BCK17: one oven slot holds one pizza at a time, across all orders (ADR-0066). It is reserved
 * before the start of the cooking is stored and released after its end.
 *
 * @param {{ovenSlotRepository?: object, orderRepository?: object, clock?: {now: () => Date},
 *   logger?: object}} [deps]
 * @returns {{reserve: Function, cancel: Function, release: Function}} See
 *   createReservationService. The refusal is 409 OVEN_SLOT_OCCUPIED.
 */
export function createOvenSlotService({
  ovenSlotRepository = defaultOvenSlotRepository,
  orderRepository = defaultOrderRepository,
  clock = { now: () => new Date() },
  logger = console,
} = {}) {
  return createReservationService({
    repository: ovenSlotRepository,
    orderRepository,
    clock,
    logger,
    isAbandoned: ({ resource, ...input }) =>
      isSlotReservationAbandoned({ ...input, ovenSlot: resource }),
    inUse: slotOccupied,
    nameOf: ({ ovenId, slot }) => `Slot ${slot} of the oven ${ovenId}`,
  });
}
