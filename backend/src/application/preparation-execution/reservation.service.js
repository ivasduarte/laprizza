import { randomUUID } from 'node:crypto';

/**
 * BCK17: keeps a resource (oven slot or assembly employee) for one pizza at a time, across all
 * orders. The resource is reserved before its use is stored:
 *   reserve -> store the start -> cancel when it was not stored
 *   store the end -> release
 * A step lost in a crash is recovered by the next pizza that asks for the resource.
 *
 * @param {{
 *   repository: object, orderRepository: object, clock: {now: () => Date}, logger: object,
 *   isAbandoned: (input: {resource: any, reservation: object, execution?: object, now: Date})
 *     => boolean,
 *   inUse: (resource: any, workItemId: string|null) => Error,
 *   nameOf: (resource: any) => string,
 * }} deps - `inUse` is the refusal, with the pizza that uses the resource.
 */
export function createReservationService({
  repository,
  orderRepository,
  clock,
  logger,
  isAbandoned,
  inUse,
  nameOf,
}) {
  /**
   * @returns {Promise<{reservationId: string}>} Each attempt has its own reservation, so a
   *   failed attempt never frees the resource of another request for the same pizza.
   * @throws The error of `inUse`.
   */
  async function reserve(resource, { executionId, workItemId }) {
    const reservation = {
      reservationId: randomUUID(),
      executionId,
      workItemId,
      reservedAt: clock.now(),
    };
    const { reservationId } = reservation;
    if (await repository.reserve(resource, reservation)) return { reservationId };

    const holder = await repository.findHolder(resource);
    if (!holder) {
      // Freed meanwhile.
      if (await repository.reserve(resource, reservation)) return { reservationId };
      throw inUse(resource, null);
    }
    const executions = await orderRepository.findExecutionsByWorkItemIds([holder.workItemId]);
    const abandoned = isAbandoned({
      resource,
      reservation: holder,
      execution: executions.get(holder.workItemId),
      now: reservation.reservedAt,
    });
    if (abandoned && (await repository.takeOver(resource, holder, reservation))) {
      return { reservationId };
    }
    throw inUse(resource, holder.workItemId);
  }

  /** The event is already decided: a resource that is not freed now is recovered later. */
  async function free(resource, operation) {
    try {
      await operation();
    } catch (err) {
      logger.error(
        `${nameOf(resource)} was not freed; the next pizza that uses it recovers it.`,
        err,
      );
    }
  }

  /** The start was not stored. Call it only when that is certain. */
  const cancel = (resource, { reservationId }) =>
    free(resource, () => repository.cancel(resource, reservationId));

  /** The use has ended. Repeating it never frees a resource that another pizza already uses. */
  const release = (resource, { executionId }) =>
    free(resource, () => repository.release(resource, executionId));

  return { reserve, cancel, release };
}
