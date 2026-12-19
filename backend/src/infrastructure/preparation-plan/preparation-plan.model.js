import mongoose from 'mongoose';
import {
  GenerationMode,
  PlanStatus,
} from '../../domain/preparation-plan/preparation-plan.domain.js';

const { Mixed, ObjectId } = mongoose.Schema.Types;

export const PREPARATION_PLAN_COLLECTION = 'Preparation Plans';

/** PROPOSED plans that were never saved can be deleted 24 hours after they expire. */
export const PROPOSED_PLAN_RETENTION_SECONDS = 24 * 60 * 60;

const positiveWholeSeconds = {
  validator: (value) => Number.isInteger(value) && value > 0,
  message: '{PATH} must be a positive whole number of seconds',
};

/**
 * The Idempotency-Key of a lifecycle request, stored in the same update as its result, so a
 * retry returns that result and a failure can never separate them.
 */
const requestSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    userId: { type: ObjectId, ref: 'Users', required: true },
    requestHash: { type: String, required: true },
  },
  { _id: false },
);

/**
 * One preparation plan. The input sent to the AI service and its result
 * never change after the plan is stored; only the lifecycle fields do.
 * The ACTIVE plan is decided by the control document, not by 'status'.
 */
const preparationPlanSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: Object.values(PlanStatus),
      required: true,
      default: PlanStatus.PROPOSED,
    },
    generationMode: {
      type: String,
      enum: Object.values(GenerationMode),
      required: true,
      immutable: true,
    },
    simulated: { type: Boolean, default: false, immutable: true },
    feasible: { type: Boolean, required: true, immutable: true },
    snapshotAt: { type: Date, required: true, immutable: true },
    planOrigin: { type: Date, required: true, immutable: true },
    computationBudgetSeconds: {
      type: Number,
      required: true,
      immutable: true,
      validate: positiveWholeSeconds,
    },
    horizonSeconds: {
      type: Number,
      required: true,
      immutable: true,
      validate: positiveWholeSeconds,
    },
    algorithm: {
      type: new mongoose.Schema(
        { name: { type: String, required: true }, parameters: { type: Mixed, default: {} } },
        { _id: false, minimize: false },
      ),
      required: true,
      immutable: true,
    },
    // Snapshot, kitchen/resource and timing-rule versions used by the input.
    inputVersions: { type: Mixed, default: {}, immutable: true },
    input: { type: Mixed, required: true, immutable: true },
    result: { type: Mixed, required: true, immutable: true },
    correlationId: { type: String, default: null, immutable: true },
    generatedBy: { type: ObjectId, ref: 'Users', default: null, immutable: true },
    generationRequest: { type: requestSchema, default: null, immutable: true },

    planVersion: { type: Number, default: null },
    savedAt: { type: Date, default: null },
    savedBy: { type: ObjectId, ref: 'Users', default: null },
    activatedAt: { type: Date, default: null },
    activatedBy: { type: ObjectId, ref: 'Users', default: null },
    activationReason: { type: String, default: null },
    supersededAt: { type: Date, default: null },
    supersededBy: { type: ObjectId, ref: 'Users', default: null },
    replacedByPlanId: { type: ObjectId, default: null },
    saveRequest: { type: requestSchema, default: null },
    activationRequest: { type: requestSchema, default: null },
  },
  {
    collection: PREPARATION_PLAN_COLLECTION,
    versionKey: false,
    minimize: false,
    timestamps: { createdAt: true, updatedAt: false },
  },
);

preparationPlanSchema.index({ createdAt: -1 }, { name: 'preparation_plan_created' });
preparationPlanSchema.index(
  { status: 1, createdAt: -1 },
  { name: 'preparation_plan_status_created' },
);
preparationPlanSchema.index(
  { planVersion: 1 },
  {
    unique: true,
    partialFilterExpression: { planVersion: { $type: 'number' } },
    name: 'preparation_plan_version_unique',
  },
);
preparationPlanSchema.index(
  { planOrigin: 1 },
  {
    expireAfterSeconds: PROPOSED_PLAN_RETENTION_SECONDS,
    partialFilterExpression: { status: PlanStatus.PROPOSED },
    name: 'preparation_plan_proposed_retention',
  },
);
preparationPlanSchema.index(
  { 'generationRequest.key': 1 },
  {
    unique: true,
    partialFilterExpression: { 'generationRequest.key': { $type: 'string' } },
    name: 'preparation_plan_generation_key_unique',
  },
);
preparationPlanSchema.index(
  { 'saveRequest.key': 1 },
  {
    unique: true,
    partialFilterExpression: { 'saveRequest.key': { $type: 'string' } },
    name: 'preparation_plan_save_key_unique',
  },
);
preparationPlanSchema.index(
  { 'activationRequest.key': 1 },
  {
    partialFilterExpression: { 'activationRequest.key': { $type: 'string' } },
    name: 'preparation_plan_activation_key',
  },
);

export default mongoose.model('PreparationPlan', preparationPlanSchema);
