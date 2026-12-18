import mongoose from 'mongoose';
import { AmendmentStatus } from '../../domain/plan-amendment/plan-amendment.domain.js';

const { Mixed, ObjectId } = mongoose.Schema.Types;

export const PLAN_AMENDMENT_COLLECTION = 'Plan Amendments';

/** Same shape as the lifecycle requests of the preparation plans (BCK14). */
const requestSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    userId: { type: ObjectId, ref: 'Users', required: true },
    requestHash: { type: String, required: true },
  },
  { _id: false },
);

/**
 * One controlled plan adjustment (BCK15): the changes asked by a Manager, the revised plan the AI
 * service calculated with them, and the old/new values shown before the confirmation.
 * What was previewed never changes; only the confirmation fields do.
 */
const planAmendmentSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: Object.values(AmendmentStatus),
      required: true,
      default: AmendmentStatus.PENDING,
    },
    reason: { type: String, required: true, immutable: true },
    requestedBy: { type: ObjectId, ref: 'Users', required: true, immutable: true },
    correlationId: { type: String, default: null, immutable: true },
    // The Active plan the amendment was calculated against (null when the kitchen had none).
    baseActivePlanId: { type: ObjectId, default: null, immutable: true },
    kitchenConfigurationId: { type: ObjectId, required: true, immutable: true },
    // Optimistic concurrency version (__v) of the kitchen configuration that was read
    // (null when the document has none yet).
    kitchenVersion: { type: Number, default: null, immutable: true },
    horizonSeconds: { type: Number, required: true, immutable: true },
    algorithm: { type: Mixed, required: true, immutable: true },
    // BCK13 override entries, with their final ids: recorded as they are on confirmation.
    availabilityChanges: { type: [Mixed], default: [], immutable: true },
    revisionPlanId: { type: ObjectId, required: true, immutable: true },
    comparison: { type: Mixed, required: true, immutable: true },
    supersedesAtPreview: { type: [Mixed], default: [], immutable: true },
    warnings: { type: [Mixed], default: [], immutable: true },
    creationRequest: { type: requestSchema, default: null, immutable: true },

    changesRecordedAt: { type: Date, default: null },
    confirmedAt: { type: Date, default: null },
    confirmedBy: { type: ObjectId, ref: 'Users', default: null },
    supersededPlanIds: { type: [ObjectId], default: [] },
    confirmationRequest: { type: requestSchema, default: null },
  },
  {
    collection: PLAN_AMENDMENT_COLLECTION,
    versionKey: false,
    minimize: false,
    timestamps: { createdAt: true, updatedAt: false },
  },
);

planAmendmentSchema.index({ status: 1, createdAt: -1 }, { name: 'plan_amendment_status_created' });
planAmendmentSchema.index(
  { 'creationRequest.key': 1 },
  {
    unique: true,
    partialFilterExpression: { 'creationRequest.key': { $type: 'string' } },
    name: 'plan_amendment_creation_key_unique',
  },
);
planAmendmentSchema.index(
  { 'confirmationRequest.key': 1 },
  {
    unique: true,
    partialFilterExpression: { 'confirmationRequest.key': { $type: 'string' } },
    name: 'plan_amendment_confirmation_key_unique',
  },
);

export default mongoose.model('PlanAmendment', planAmendmentSchema);
