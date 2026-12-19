import mongoose from 'mongoose';
import {
  GenerationStatus,
  isFinished,
  recordExpiresAt,
} from '../../domain/preparation-plan/automatic-generation.domain.js';
import PlanGeneration from './plan-generation.model.js';

/** MongoDB error code for violation of a unique index. */
const DUPLICATE_KEY_ERROR_CODE = 11000;

/** A generation left RUNNING by a back end that stopped. */
export const GENERATION_INTERRUPTED = 'GENERATION_INTERRUPTED';

const requireDate = (value, name) => {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new Error(`${name} must be a date.`);
  }
  return value;
};

function toGeneration(doc) {
  if (!doc) return null;
  const { _id, planId, ...fields } = doc;
  return { id: String(_id), ...fields, planId: planId ? String(planId) : null };
}

/**
 * Reserves a slot by inserting its record as RUNNING.
 * Only one insert can succeed for a slot.
 */
export async function reserveSlot(
  { generationSlot, intervalSeconds, at, correlationId = null },
  { model = PlanGeneration } = {},
) {
  requireDate(generationSlot, 'generationSlot');
  requireDate(at, 'at');

  try {
    const doc = await model.create({
      generationSlot,
      intervalSeconds,
      status: GenerationStatus.RUNNING,
      startedAt: at,
      correlationId,
      expiresAt: recordExpiresAt(generationSlot, intervalSeconds),
    });
    return toGeneration(doc.toObject());
  } catch (err) {
    if (err?.code === DUPLICATE_KEY_ERROR_CODE) return null;
    throw err;
  }
}

/**
 * Ends a RUNNING generation as CREATED (with its plan), FAILED (with an error code) or DISCARDED.
 */
export async function finishGeneration(
  { generationSlot, status, at, planId = null, errorCode = null },
  { model = PlanGeneration } = {},
) {
  requireDate(generationSlot, 'generationSlot');
  requireDate(at, 'at');

  if (!isFinished(status)) throw new Error(`A generation cannot end as ${status}.`);
  if (status === GenerationStatus.CREATED && !mongoose.isValidObjectId(planId)) {
    throw new Error('A created generation needs its planId.');
  }
  if (status === GenerationStatus.FAILED && !errorCode) {
    throw new Error('A failed generation needs its errorCode.');
  }

  const doc = await model
    .findOneAndUpdate(
      { generationSlot, status: GenerationStatus.RUNNING },
      {
        $set: {
          status,
          finishedAt: at,
          planId: status === GenerationStatus.CREATED ? String(planId) : null,
          errorCode: status === GenerationStatus.FAILED ? String(errorCode) : null,
        },
      },
      { returnDocument: 'after' },
    )
    .lean();
  return toGeneration(doc);
}

/** The most recent generation, or null. Shown to the Manager. */
export async function findLastGeneration({ model = PlanGeneration } = {}) {
  return toGeneration(await model.findOne().sort({ generationSlot: -1 }).lean());
}

/**
 * At start-up: the generations left RUNNING by a back end that stopped become FAILED with
 * GENERATION_INTERRUPTED. Missed slots are not repeated.
 *
 * @returns {Promise<number>} How many were marked.
 */
export async function failInterruptedGenerations({ at }, { model = PlanGeneration } = {}) {
  requireDate(at, 'at');
  const result = await model.updateMany(
    { status: GenerationStatus.RUNNING },
    {
      $set: {
        status: GenerationStatus.FAILED,
        finishedAt: at,
        errorCode: GENERATION_INTERRUPTED,
      },
    },
  );
  return result.modifiedCount;
}
