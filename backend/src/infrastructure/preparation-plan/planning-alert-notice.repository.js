import PlanningAlertNotice from './planning-alert-notice.model.js';

const DUPLICATE_KEY_ERROR_CODE = 11000;

/**
 * Marks the situation as started.
 * @returns {Promise<boolean>} true only for the call that started it; false if it was already on.
 */
export async function startNotice({ reason, at }, { model = PlanningAlertNotice } = {}) {
  try {
    const result = await model.updateOne(
      { _id: reason, active: { $ne: true } },
      { $set: { active: true, startedAt: at, endedAt: null } },
      { upsert: true },
    );
    return result.matchedCount === 1 || result.upsertedCount === 1;
  } catch (err) {
    // The document exists and is already active, so the upsert tried to create it again.
    if (err?.code === DUPLICATE_KEY_ERROR_CODE) return false;
    throw err;
  }
}

/** Marks the situation as ended: the next time it starts, the Managers are told again. */
export async function endNotice({ reason, at }, { model = PlanningAlertNotice } = {}) {
  const result = await model.updateOne(
    { _id: reason, active: true },
    { $set: { active: false, endedAt: at } },
  );
  return result.matchedCount === 1;
}