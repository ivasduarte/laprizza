const AFTER = Object.freeze({ returnDocument: 'after', lean: true });

/**
 * BCK17: operations of a collection of createReservationSchema. Each one is atomic on the
 * document of its resource.
 * @param {import('mongoose').Model} defaultModel
 * @param {(resource: any) => string} keyOf - Id of the document of a resource.
 */
export function createReservationRepository(defaultModel, keyOf) {
  /**
   * Reserves a free resource in one conditional update.
   * @param {any} resource
   * @param {{reservationId: string, executionId: string, workItemId: string, reservedAt: Date}}
   *   reservation
   * @returns {Promise<boolean>} False when the resource is in use.
   */
  async function reserve(resource, reservation, { model = defaultModel } = {}) {
    try {
      await model.findOneAndUpdate(
        { _id: keyOf(resource), active: null },
        { $set: { active: reservation } },
        { ...AFTER, upsert: true },
      );
      return true;
    } catch (err) {
      // The upsert tried to insert a document that exists: the resource is in use.
      if (err?.code === 11000) return false;
      throw err;
    }
  }

  /** The reservation that holds the resource, or null when it is free. */
  async function findHolder(resource, { model = defaultModel } = {}) {
    return (await model.findById(keyOf(resource)).lean())?.active ?? null;
  }

  /** Replaces an abandoned reservation, only if it is still the one that was inspected. */
  async function takeOver(resource, abandoned, reservation, { model = defaultModel } = {}) {
    const taken = await model.findOneAndUpdate(
      { _id: keyOf(resource), 'active.reservationId': abandoned.reservationId },
      { $set: { active: reservation } },
      AFTER,
    );
    return taken !== null;
  }

  async function free(resource, holder, model) {
    const { modifiedCount } = await model.updateOne(
      { _id: keyOf(resource), ...holder },
      { $set: { active: null } },
    );
    return modifiedCount === 1;
  }

  /** Frees the resource if (and only if) this reservation holds it: its use was not stored. */
  const cancel = async (resource, reservationId, { model = defaultModel } = {}) =>
    free(resource, { 'active.reservationId': reservationId }, model);

  /** Frees the resource if (and only if) this execution holds it: its use has ended. */
  const release = async (resource, executionId, { model = defaultModel } = {}) =>
    free(resource, { 'active.executionId': executionId }, model);

  return { reserve, findHolder, takeOver, cancel, release };
}
