import mongoose from 'mongoose';
import ActivePlanControl, { KITCHEN_CONTROL_ID } from './active-plan-control.model.js';

const DUPLICATE_KEY_ERROR_CODE = 11000;

const toIdOrNull = (id, name) => {
  if (id === null || id === undefined) return null;
  if (!mongoose.isValidObjectId(id)) throw new Error(`${name} is not a valid id.`);
  return String(id);
};

export async function findControl({ model = ActivePlanControl } = {}) {
  const control = await model.findById(KITCHEN_CONTROL_ID).lean();
  const asString = (value) => (value ? String(value) : null);

  const request = control?.activationRequest;

  return {
    activePlanId: asString(control?.activePlanId),
    previousPlanId: asString(control?.previousPlanId),
    activatedAt: control?.activatedAt ?? null,
    activatedBy: asString(control?.activatedBy),
    activationRequest: request ? { ...request, userId: asString(request.userId) } : null,
  };
}

export async function replaceActivePlan(
  { expectedActivePlanId, planId, activatedBy, at, request = null },
  { model = ActivePlanControl } = {},
) {
  const expected = toIdOrNull(expectedActivePlanId, 'expectedActivePlanId');
  const next = toIdOrNull(planId, 'planId');
  const manager = toIdOrNull(activatedBy, 'activatedBy');

  if (!next) throw new Error('planId is required.');
  if (!(at instanceof Date) || Number.isNaN(at.getTime())) throw new Error('at must be a date.');

  let activationRequest = null;
  if (request) {
    const { key, requestHash } = request;
    if (typeof key !== 'string' || !key || typeof requestHash !== 'string' || !requestHash) {
      throw new Error('request needs a key and a requestHash');
    }
    if (!manager) throw new Error('activatedBy is required with a request.');
    activationRequest = { key, userId: manager, requestHash };
  }

  try {
    const result = await model.updateOne(
      { _id: KITCHEN_CONTROL_ID, activePlanId: expected },
      {
        $set: {
          activePlanId: next,
          previousPlanId: expected,
          activatedAt: at,
          activatedBy: manager,
          activationRequest,
        },
      },
      // Only the first activation must create the document.
      { upsert: expected === null },
    );
    return result.matchedCount === 1 || result.upsertedCount === 1;
  } catch (err) {
    // Happens if another first activation creates the document at the same time.
    if (err?.code === DUPLICATE_KEY_ERROR_CODE) return false;
    throw err;
  }
}
