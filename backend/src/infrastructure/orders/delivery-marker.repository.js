import DeliveryMarker from './delivery-marker.model.js';

/**
 * Reserves a marker for a submission in one conditional update (atomic on its document).
 * Succeeds when the marker is free or already reserved by the same submission. A retry of the
 * same submission keeps the first reservation (same orderId), so concurrent retries converge
 * on one order id.
 *
 * @returns {Promise<object|null>} the marker document, or null when another order holds it.
 */
export async function reserve(code, { orderId, submissionKey, reservedAt }) {
  try {
    return await DeliveryMarker.findOneAndUpdate(
      { _id: code, $or: [{ active: null }, { 'active.submissionKey': submissionKey }] },
      [
        {
          $set: {
            active: {
              $cond: [
                { $eq: ['$active.submissionKey', submissionKey] },
                '$active',
                { $literal: { orderId, submissionKey, reservedAt } },
              ],
            },
          },
        },
      ],
      { upsert: true, returnDocument: 'after', lean: true, updatePipeline: true },
    );
  } catch (err) {
    // The upsert tried to insert a document that exists: the marker is in use.
    if (err?.code === 11000) return null;
    throw err;
  }
}

export async function findByCode(code) {
  return DeliveryMarker.findById(code).lean();
}

/** Replaces an abandoned reservation, only if it is still exactly the one that was inspected. */
export async function takeOver(code, abandoned, reservation) {
  return DeliveryMarker.findOneAndUpdate(
    {
      _id: code,
      'active.orderId': abandoned.orderId,
      'active.reservedAt': abandoned.reservedAt,
    },
    { $set: { active: reservation } },
    { returnDocument: 'after', lean: true },
  );
}

/** Frees the marker if (and only if) this order holds it. */
export async function release(code, orderId) {
  const result = await DeliveryMarker.updateOne(
    { _id: code, 'active.orderId': String(orderId) },
    { $set: { active: null } },
  );
  return result.modifiedCount === 1;
}
