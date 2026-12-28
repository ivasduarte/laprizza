import mongoose from 'mongoose';
import { ResourceDifference } from '../../domain/preparation-execution/activity-progress.domain.js';
import {
  CORRECTABLE_FIELDS,
  MAX_CORRECTION_REASON_LENGTH,
} from '../../domain/preparation-execution/execution-correction.domain.js';
import {
  Departure,
  MAX_DEPARTURE_REASON_LENGTH,
} from '../../domain/preparation-execution/preparation-execution.domain.js';

const { Schema } = mongoose;

const refSchema = new Schema({ id: String, name: String }, { _id: false });

const componentLineSchema = new Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    typeId: { type: String, required: true },
    typeName: { type: String, required: true },
    assemblyOrder: { type: Number, required: true },
    stockUnits: { type: Number, default: null },
    price: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

/** Order-time snapshot: never recalculated from the catalogue. */
const orderItemSchema = new Schema(
  {
    index: { type: Number, required: true },
    kind: { type: String, enum: ['PREDEFINED', 'PERSONALIZED'], required: true },
    quantity: { type: Number, required: true, min: 1 },
    pizza: { productId: { type: String, required: true }, name: { type: String, required: true } },
    size: { id: { type: String, required: true }, name: { type: String, required: true } },
    components: { type: [componentLineSchema], required: true },
    allergens: { type: [refSchema], default: [] },
    unitPrice: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

/** Idempotency-Key of an event, stored with it so a retry finds its result. Never returned. */
const requestSchema = new Schema(
  { key: { type: String, required: true }, requestHash: { type: String, required: true } },
  { _id: false },
);

/** BCK17: differences from the plan, in seconds. The end values are null while it is open. */
const differencesSchema = new Schema(
  {
    startDelaySeconds: { type: Number, required: true },
    endDelaySeconds: { type: Number, default: null },
    plannedDurationSeconds: { type: Number, required: true },
    actualDurationSeconds: { type: Number, default: null },
    resources: {
      type: [{ type: String, enum: Object.values(ResourceDifference) }],
      default: [],
    },
  },
  { _id: false },
);

/** BCK17: the end of the assembly. Its start is the start of the execution. */
const assemblySchema = new Schema(
  {
    endedAt: { type: Date, required: true },
    endedBy: { type: String, required: true },
    planVersion: { type: Number, required: true },
    differences: { type: differencesSchema, required: true },
    endRequest: { type: requestSchema },
  },
  { _id: false },
);

/** BCK17: the cooking, with the version of the Active plan when it started. */
const cookingSchema = new Schema(
  {
    ovenId: { type: String, required: true },
    slot: { type: Number, required: true, min: 1 },
    startedAt: { type: Date, required: true },
    startedBy: { type: String, required: true },
    endedAt: { type: Date, default: null },
    endedBy: { type: String, default: null },
    planVersion: { type: Number, required: true },
    differences: { type: differencesSchema, required: true },
    startRequest: { type: requestSchema },
    endRequest: { type: requestSchema },
  },
  { _id: false },
);

/** BCK18: the completion of the pizza, written together with COMPLETED. */
const completionSchema = new Schema(
  {
    completedAt: { type: Date, required: true },
    completedBy: { type: String, required: true },
    request: { type: requestSchema },
  },
  { _id: false },
);

/** BCK18: one correction of a completed execution. Appended only, never changed. */
const correctionSchema = new Schema(
  {
    correctedAt: { type: Date, required: true },
    correctedBy: { type: String, required: true },
    reason: { type: String, required: true, maxlength: MAX_CORRECTION_REASON_LENGTH },
    changes: {
      type: [
        new Schema(
          {
            field: { type: String, enum: CORRECTABLE_FIELDS, required: true },
            // A time, a resource id or a slot number.
            from: { type: Schema.Types.Mixed, required: true },
            to: { type: Schema.Types.Mixed, required: true },
          },
          { _id: false },
        ),
      ],
      required: true,
    },
    request: { type: requestSchema },
  },
  { _id: false },
);

/**
 * BCK16: the start of a pizza preparation (ADR-0064), written together with IN_PROGRESS.
 * `startedBy` is the authenticated user; `employeeId` is the kitchen resource.
 * BCK17: `assembly` and `cooking` are absent until their first event (ADR-0065).
 * BCK18: `completion` and `corrections` are absent until the pizza is completed and corrected.
 */
const executionSchema = new Schema(
  {
    id: { type: String, required: true },
    planVersion: { type: Number, required: true },
    startedAt: { type: Date, required: true },
    startedBy: { type: String, required: true },
    employeeId: { type: String, required: true },
    departures: { type: [{ type: String, enum: Object.values(Departure) }], default: [] },
    reason: { type: String, maxlength: MAX_DEPARTURE_REASON_LENGTH, default: null },
    // Idempotency-Key of the start; the user is `startedBy`.
    request: { type: requestSchema },
    assembly: { type: assemblySchema },
    cooking: { type: cookingSchema },
    completion: { type: completionSchema },
    corrections: { type: [correctionSchema], default: undefined },
  },
  { _id: false },
);

/** One pizza of the preparation queue (BCK12). BCK16-18 change its status in place. */
const workItemSchema = new Schema(
  {
    id: { type: String, required: true },
    itemIndex: { type: Number, required: true },
    unitIndex: { type: Number, required: true },
    acceptanceSeq: { type: Number, required: true },
    enqueuedAt: { type: Date, required: true },
    status: { type: String, enum: ['QUEUED', 'IN_PROGRESS', 'COMPLETED'], required: true },
    stockDeducted: { type: Boolean, default: false },
    // Absent until the pizza starts, as in the orders created before BCK16.
    execution: { type: executionSchema },
  },
  { _id: false },
);

const orderSchema = new Schema(
  {
    // ACCOUNT orders keep the user id; GUEST orders are reached with their order token only.
    owner: {
      type: { type: String, enum: ['ACCOUNT', 'GUEST'], required: true },
      userId: { type: String, default: null },
    },
    submissionKey: { type: String, required: true },
    requestHash: { type: String, required: true },
    status: {
      type: String,
      enum: ['CONFIRMED', 'IN_PREPARATION', 'READY', 'SERVED', 'CANCELLED'],
      required: true,
    },
    confirmedAt: { type: Date, required: true, immutable: true },
    deliveryType: { type: String, enum: ['TABLE', 'NON_TABLE'], required: true },
    deliveryMarker: {
      type: new Schema(
        {
          code: { type: String, required: true },
          assignedAt: { type: Date, required: true },
          releasedAt: { type: Date, default: null },
        },
        { _id: false },
      ),
      default: null,
    },
    group: { kind: { type: String, required: true }, id: { type: String, required: true } },
    items: { type: [orderItemSchema], required: true },
    total: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'EUR' },
    workItems: { type: [workItemSchema], default: [] },
  },
  { timestamps: true, minimize: false },
);

// Idempotency: one order per client submission, whatever the number of retries.
orderSchema.index({ submissionKey: 1 }, { unique: true });
orderSchema.index({ 'owner.userId': 1, confirmedAt: -1 });
orderSchema.index({ status: 1, confirmedAt: -1 });
orderSchema.index({ 'deliveryMarker.code': 1, confirmedAt: -1 });
orderSchema.index({ 'workItems.status': 1, 'workItems.acceptanceSeq': 1 });
orderSchema.index({ 'workItems.id': 1 });
// BCK18: history of the executions, most recent first, and one execution by its id.
orderSchema.index({ 'workItems.execution.startedAt': -1 });
orderSchema.index({ 'workItems.execution.id': 1 });

export default mongoose.model('Order', orderSchema);
