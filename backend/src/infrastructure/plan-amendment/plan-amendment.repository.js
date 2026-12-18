import mongoose from 'mongoose';
import { AmendmentStatus } from '../../domain/plan-amendment/plan-amendment.domain.js';
import PlanAmendment from './plan-amendment.model.js';

export const MAX_LISTED_AMENDMENTS = 100;

const DUPLICATE_KEY_ERROR_CODE = 11000;

export const AmendmentRequest = Object.freeze({
  CREATE: 'creationRequest',
  CONFIRM: 'confirmationRequest',
});

/** Fields stored when the amendment is created. */
const CREATED_FIELDS = [
  'reason',
  'requestedBy',
  'correlationId',
  'baseActivePlanId',
  'kitchenConfigurationId',
  'kitchenVersion',
  'horizonSeconds',
  'algorithm',
  'availabilityChanges',
  'revisionPlanId',
  'comparison',
  'supersedesAtPreview',
  'warnings',
];

const ID_FIELDS = [
  'requestedBy',
  'baseActivePlanId',
  'kitchenConfigurationId',
  'revisionPlanId',
  'confirmedBy',
];

/** The list never returns the comparison, which can be large. */
const LIST_PROJECTION = { comparison: 0 };

const requireId = (id, name) => {
  if (!mongoose.isValidObjectId(id)) throw new Error(`${name} must be a valid id.`);
  return String(id);
};

const requireDate = (at) => {
  if (!(at instanceof Date) || Number.isNaN(at.getTime())) throw new Error('at must be a date.');
  return at;
};

function storedRequest(request, userId) {
  if (request === null || request === undefined) return undefined;
  const { key, requestHash } = request;
  if (typeof key !== 'string' || !key || typeof requestHash !== 'string' || !requestHash) {
    throw new Error('request needs a key and a requestHash.');
  }
  return { key, userId: requireId(userId, 'userId'), requestHash };
}

/** True when an amendment request failed because its Idempotency-Key was already used. */
export function isDuplicateAmendmentKey(err, operation) {
  return (
    err?.code === DUPLICATE_KEY_ERROR_CODE &&
    Object.keys(err.keyPattern ?? err.keyValue ?? {}).includes(`${operation}.key`)
  );
}

/** Plain amendment with string ids, or null. */
function toAmendment(doc) {
  if (!doc) return null;
  const { _id, ...fields } = doc;
  const amendment = { id: String(_id), ...fields };
  for (const field of ID_FIELDS) {
    if (field in amendment) amendment[field] = amendment[field] ? String(amendment[field]) : null;
  }
  if (Array.isArray(amendment.supersededPlanIds)) {
    amendment.supersededPlanIds = amendment.supersededPlanIds.map(String);
  }
  for (const field of Object.values(AmendmentRequest)) {
    if (amendment[field]) {
      amendment[field] = { ...amendment[field], userId: String(amendment[field].userId) };
    }
  }
  return amendment;
}

/** Stores a previewed amendment as PENDING. */
export async function createAmendment(data, { model = PlanAmendment } = {}) {
  const created = Object.fromEntries(
    CREATED_FIELDS.filter((field) => data[field] !== undefined).map((field) => [
      field,
      data[field],
    ]),
  );
  const creationRequest = storedRequest(data.request, data.requestedBy);
  const doc = await model.create({
    ...created,
    ...(creationRequest ? { creationRequest } : {}),
    status: AmendmentStatus.PENDING,
  });
  return toAmendment(doc.toObject());
}

export async function findAmendmentById(id, { model = PlanAmendment } = {}) {
  if (!mongoose.isValidObjectId(id)) return null;
  return toAmendment(await model.findById(id).lean());
}

export async function findAmendmentByRequest(operation, key, { model = PlanAmendment } = {}) {
  if (!Object.values(AmendmentRequest).includes(operation)) {
    throw new Error(`Unknown request operation: ${operation}.`);
  }
  if (typeof key !== 'string' || !key) return null;
  return toAmendment(await model.findOne({ [`${operation}.key`]: key }).lean());
}

/** Most recent first, without the comparison. */
export async function listAmendments(
  { status, limit = MAX_LISTED_AMENDMENTS } = {},
  { model = PlanAmendment } = {},
) {
  const filter = status ? { status } : {};
  const amendments = await model
    .find(filter, LIST_PROJECTION)
    .sort({ createdAt: -1, _id: -1 })
    .limit(Math.min(Math.max(1, limit), MAX_LISTED_AMENDMENTS))
    .lean();
  return amendments.map(toAmendment);
}

/** Notes that the availability changes are in the kitchen configuration. Only the first time. */
export async function markChangesRecorded({ amendmentId, at }, { model = PlanAmendment } = {}) {
  const updated = await model
    .findOneAndUpdate(
      { _id: requireId(amendmentId, 'amendmentId'), changesRecordedAt: null },
      { $set: { changesRecordedAt: requireDate(at) } },
      { returnDocument: 'after' },
    )
    .lean();
  return toAmendment(updated);
}

/**
 * PENDING to CONFIRMED, with who confirmed it and the plans that were actually superseded.
 * Conditional on the amendment still being PENDING: it is confirmed only once.
 */
export async function markConfirmed(
  { amendmentId, confirmedBy, at, supersededPlanIds = [], request = null },
  { model = PlanAmendment } = {},
) {
  const manager = requireId(confirmedBy, 'confirmedBy');
  const confirmationRequest = storedRequest(request, manager);
  const confirmed = await model
    .findOneAndUpdate(
      { _id: requireId(amendmentId, 'amendmentId'), status: AmendmentStatus.PENDING },
      {
        $set: {
          status: AmendmentStatus.CONFIRMED,
          confirmedAt: requireDate(at),
          confirmedBy: manager,
          supersededPlanIds: supersededPlanIds.map((id) => requireId(id, 'supersededPlanIds')),
          ...(confirmationRequest ? { confirmationRequest } : {}),
        },
      },
      { returnDocument: 'after' },
    )
    .lean();
  return toAmendment(confirmed);
}
