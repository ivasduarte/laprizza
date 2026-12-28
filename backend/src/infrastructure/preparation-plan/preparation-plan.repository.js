import mongoose from 'mongoose';
import { PlanStatus } from '../../domain/preparation-plan/preparation-plan.domain.js';
import * as counterRepository from '../orders/counter.repository.js';
import PreparationPlan from './preparation-plan.model.js';

export const MAX_LISTED_PLANS = 100;

/** MongoDB error code for violation of a unique index. */
const DUPLICATE_KEY_ERROR_CODE = 11000;

/** Atomic counter (BCK12 `counters` collection) that numbers the saved plans. */
export const PLAN_VERSION_COUNTER = 'preparationPlanVersion';

/** Fields set when the plan is generated. */
const GENERATED_FIELDS = [
  'generationMode',
  'simulated',
  'feasible',
  'snapshotAt',
  'planOrigin',
  'computationBudgetSeconds',
  'horizonSeconds',
  'algorithm',
  'inputVersions',
  'input',
  'result',
  'correlationId',
  'generatedBy',
];

const ID_FIELDS = ['generatedBy', 'savedBy', 'activatedBy', 'supersededBy', 'replacedByPlanId'];

export const RequestOperation = Object.freeze({
  GENERATE: 'generationRequest',
  SAVE: 'saveRequest',
  ACTIVATE: 'activationRequest',
});

/** The list never returns the input and the result, which can be large. */
const LIST_PROJECTION = { input: 0, result: 0 };

const toIdOrNull = (id, name) => {
  if (id === null || id === undefined) return null;
  if (!mongoose.isValidObjectId(id)) throw new Error(`${name} is not a valid id.`);
  return String(id);
};

const requireId = (id, name) => {
  const value = toIdOrNull(id, name);
  if (!value) throw new Error(`${name} is required.`);
  return value;
};

const requireDate = (at) => {
  if (!(at instanceof Date) || Number.isNaN(at.getTime())) throw new Error('at must be a date.');
  return at;
};

/** True when a save failed because its Idempotency-Key already saved another plan. */
export function isDuplicateRequestKey(err, operation = RequestOperation.SAVE) {
  return (
    err?.code === DUPLICATE_KEY_ERROR_CODE &&
    Object.keys(err.keyPattern ?? err.keyValue ?? {}).includes(`${operation}.key`)
  );
}

function storedRequest(request, userId) {
  if (request === null || request === undefined) return undefined;
  const { key, requestHash } = request;
  if (typeof key !== 'string' || !key || typeof requestHash !== 'string' || !requestHash) {
    throw new Error('request needs a key and a requestHash.');
  }
  return { key, userId: requireId(userId, 'userId'), requestHash };
}

/** Plain plan with string ids, or null. */
function toPlan(doc) {
  if (!doc) return null;
  const { _id, ...fields } = doc;
  const plan = { id: String(_id), ...fields };

  for (const field of ID_FIELDS) {
    if (field in plan) plan[field] = plan[field] ? String(plan[field]) : null;
  }
  for (const field of Object.values(RequestOperation)) {
    if (plan[field]) plan[field] = { ...plan[field], userId: String(plan[field].userId) };
  }
  return plan;
}

/**
 * Stores a generated plan as PROPOSED.
 *
 * @param {object} data Fields of the generated plan.
 * @param {{model?: object}} [deps] Injected in unit tests.
 */
export async function createPlan(data, { model = PreparationPlan } = {}) {
  const generated = Object.fromEntries(
    GENERATED_FIELDS.filter((field) => data[field] !== undefined).map((field) => [
      field,
      data[field],
    ]),
  );
  const generationRequest = storedRequest(data.request, data.generatedBy);
  const doc = await model.create({
    ...generated,
    ...(generationRequest ? { generationRequest } : {}),
    status: PlanStatus.PROPOSED,
  });
  return toPlan(doc.toObject());
}

export async function findPlanById(id, { model = PreparationPlan } = {}) {
  if (!mongoose.isValidObjectId(id)) return null;
  return toPlan(await model.findById(id).lean());
}

/** BCK17: the saved plan with the given version, whatever its status now, or null. */
export async function findPlanByVersion(planVersion, { model = PreparationPlan } = {}) {
  if (!Number.isInteger(planVersion)) return null;
  return toPlan(await model.findOne({ planVersion }).lean());
}

export async function findPlanByRequest(operation, key, { model = PreparationPlan } = {}) {
  if (!Object.values(RequestOperation).includes(operation)) {
    throw new Error(`Unknown request operation: ${operation}.`);
  }
  if (typeof key !== 'string' || !key) return null;
  return toPlan(await model.findOne({ [`${operation}.key`]: key }).lean());
}

/**
 * Most recent first, without input and result.
 * The sort matches the indexes: with one more field MongoDB sorts whole plans in memory and the
 * list fails when they are many (sort memory limit).
 */
export async function listPlans(
  { status, expired, now = new Date(), limit = MAX_LISTED_PLANS } = {},
  { model = PreparationPlan } = {},
) {
  const filter = {};
  if (status) filter.status = status;
  if (expired === true) filter.planOrigin = { $lte: now };
  if (expired === false) filter.planOrigin = { $gt: now };

  const plans = await model
    .find(filter, LIST_PROJECTION)
    .sort({ createdAt: -1 })
    .limit(Math.min(Math.max(1, limit), MAX_LISTED_PLANS))
    .lean();
  return plans.map(toPlan);
}

/**
 * PROPOSED to SAVED, with the next planVersion. Conditional on the plan still being PROPOSED
 * and valid at `at`, so two Managers cannot both save it and an expired plan is never saved.
 *
 * The version comes from an atomic counter, so simultaneous saves never share a version or
 * have to try again. A version reserved by a save that is refused at the same time is not
 * reused.
 *
 * `request` ({key, requestHash}) is stored in the same update, so a retry finds the result.
 * If its key already saved another plan, the update fails: see isDuplicateRequestKey.
 */
export async function savePlan(
  { planId, savedBy, at, request = null },
  { model = PreparationPlan, counter = counterRepository } = {},
) {
  const id = requireId(planId, 'planId');
  const manager = requireId(savedBy, 'savedBy');
  requireDate(at);
  const saveRequest = storedRequest(request, manager);
  const savable = { _id: id, status: PlanStatus.PROPOSED, planOrigin: { $gt: at } };

  // Does not reserve a version for a plan that cannot be saved.
  if (!(await model.exists(savable))) return null;
  const planVersion = await counter.nextBlock(PLAN_VERSION_COUNTER, 1);

  const saved = await model
    .findOneAndUpdate(
      savable,
      {
        $set: {
          status: PlanStatus.SAVED,
          planVersion,
          savedAt: at,
          savedBy: manager,
          ...(saveRequest ? { saveRequest } : {}),
        },
      },
      { returnDocument: 'after' },
    )
    .lean();
  return toPlan(saved);
}

/**
 * SAVED to ACTIVE, after the control document made this plan Active. Not conditional on the
 * validity: the control document already decided. `request` is stored as for savePlan.
 */
export async function markActive(
  { planId, activatedBy, at, reason = null, request = null },
  { model = PreparationPlan } = {},
) {
  const id = requireId(planId, 'planId');
  const activationRequest = storedRequest(request, activatedBy);
  const activated = await model
    .findOneAndUpdate(
      { _id: id, status: PlanStatus.SAVED },
      {
        $set: {
          status: PlanStatus.ACTIVE,
          activatedAt: requireDate(at),
          activatedBy: toIdOrNull(activatedBy, 'activatedBy'),
          activationReason: reason,
          ...(activationRequest ? { activationRequest } : {}),
        },
      },
      { returnDocument: 'after' },
    )
    .lean();
  return toPlan(activated);
}

/**
 * SAVED or ACTIVE to SUPERSEDED. Conditional on the plan still being in the state `from`.
 */
export async function markSuperseded(
  { planId, from, supersededBy, at, replacedByPlanId = null },
  { model = PreparationPlan } = {},
) {
  const id = requireId(planId, 'planId');
  if (from !== PlanStatus.SAVED && from !== PlanStatus.ACTIVE) {
    throw new Error('Only a SAVED or ACTIVE plan can be superseded.');
  }
  const superseded = await model
    .findOneAndUpdate(
      { _id: id, status: from },
      {
        $set: {
          status: PlanStatus.SUPERSEDED,
          supersededAt: requireDate(at),
          supersededBy: toIdOrNull(supersededBy, 'supersededBy'),
          replacedByPlanId: toIdOrNull(replacedByPlanId, 'replacedByPlanId'),
        },
      },
      { returnDocument: 'after' },
    )
    .lean();
  return toPlan(superseded);
}
