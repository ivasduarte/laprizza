import mongoose from 'mongoose';
import { GenerationStatus } from '../../domain/preparation-plan/automatic-generation.domain.js';

export const PLAN_GENERATION_COLLECTION = 'Preparation Plan Generations';

/**
 * One automatic generation, identified by its slot.
 * Inserting the record reserves the slot, so the same slot is never 
 * generated twice, even by two backend processes, and without transactions.
 * The record is deleted 24 hours after its slot end.
 */
const planGenerationSchema = new mongoose.Schema(
  {
    generationSlot: { type: Date, required: true, immutable: true },
    intervalSeconds: { type: Number, required: true, immutable: true },
    status: {
      type: String,
      enum: Object.values(GenerationStatus),
      required: true,
      default: GenerationStatus.RUNNING,
    },
    startedAt: { type: Date, required: true, immutable: true },
    finishedAt: { type: Date, default: null },
    planId: { type: mongoose.Schema.Types.ObjectId, default: null },
    errorCode: { type: String, default: null },
    correlationId: { type: String, default: null, immutable: true },
    expiresAt: { type: Date, required: true, immutable: true },
  },
  { collection: PLAN_GENERATION_COLLECTION, versionKey: false },
);

planGenerationSchema.index(
  { generationSlot: 1 },
  { unique: true, name: 'plan_generation_slot_unique' },
);
planGenerationSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0, name: 'plan_generation_retention' },
);

export default mongoose.model('PlanGeneration', planGenerationSchema);
