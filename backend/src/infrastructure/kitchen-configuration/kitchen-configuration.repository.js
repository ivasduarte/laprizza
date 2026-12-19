import mongoose from 'mongoose';
import KitchenConfiguration from './kitchen-configuration.model.js';

export const ACTIVATION_TARGET_NOT_FOUND = 'ACTIVATION_TARGET_NOT_FOUND';

export async function create(data) {
  return KitchenConfiguration.create(data);
}

export async function list() {
  return KitchenConfiguration.find().sort({ createdAt: -1 });
}

export async function findById(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  return KitchenConfiguration.findById(id);
}

export async function getActive() {
  return KitchenConfiguration.findOne({ isActive: true });
}

/**
 * Updates a kitchen configuration, enforcing optimistic concurrency (__v) when expectedVersion is
 * supplied so concurrent PUT vs POST /availability-changes or PUT vs PUT cannot lose updates (N3).
 */
export async function update(id, updateData, expectedVersion = undefined) {
  if (!mongoose.isValidObjectId(id)) return null;
  const filter =
    expectedVersion === undefined || expectedVersion === null
      ? { _id: id }
      : { _id: id, __v: expectedVersion };

  return KitchenConfiguration.findOneAndUpdate(
    filter,
    { ...updateData, $inc: { __v: 1 } },
    {
      returnDocument: 'after',
      runValidators: true,
    },
  );
}

export async function remove(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  return KitchenConfiguration.findByIdAndDelete(id);
}

/**
 * Atomically appends an availability override using optimistic concurrency (__v)
 * so concurrent POST /availability-changes requests never silently overwrite each other (B1).
 */
export async function appendAvailabilityOverrideAtomic(id, expectedVersion, entry) {
  if (!mongoose.isValidObjectId(id)) return null;
  const filter =
    expectedVersion === undefined || expectedVersion === null
      ? { _id: id }
      : { _id: id, __v: expectedVersion };

  return KitchenConfiguration.findOneAndUpdate(
    filter,
    {
      $push: { 'content.resourceAvailabilityOverrides': entry },
      $inc: { __v: 1 },
    },
    { returnDocument: 'after', runValidators: true },
  );
}

/**
 * Atomically appends several availability overrides (BCK15 amendments), all or none, only while
 * the configuration still has the version that was previewed (__v; null = a document without
 * __v). Null when it changed.
 */
export async function appendAvailabilityOverrides(
  id,
  expectedVersion,
  entries,
  { model = KitchenConfiguration } = {},
) {
  if (!mongoose.isValidObjectId(id)) return null;
  if (expectedVersion !== null && !Number.isInteger(expectedVersion)) {
    throw new Error('expectedVersion must be an integer or null.');
  }
  if (!Array.isArray(entries) || entries.length === 0) throw new Error('entries are required.');

  return model
    .findOneAndUpdate(
      { _id: id, __v: expectedVersion === null ? { $exists: false } : expectedVersion },
      {
        $push: { 'content.resourceAvailabilityOverrides': { $each: entries } },
        $inc: { __v: 1 },
      },
      { returnDocument: 'after', runValidators: true },
    )
    .lean();
}

/**
 * Finds all kitchen configurations referencing the given assembly line configuration (A7).
 */
export async function findReferencingAssemblyLine(assemblyLineId) {
  return KitchenConfiguration.find({
    'content.assemblyLine.configurationId': String(assemblyLineId),
  }).lean();
}

function activationTargetNotFound() {
  const notFound = new Error('Configuration not found during activation');
  notFound.code = ACTIVATION_TARGET_NOT_FOUND;
  return notFound;
}

async function restorePrevious(previous, id, model, logger) {
  if (!previous || String(previous._id) === String(id)) return;
  try {
    await model.updateOne({ _id: previous._id }, { $set: { isActive: true } });
  } catch (err) {
    if (err?.code !== 11000) {
      logger.error(
        `Kitchen configuration activation: could not restore the previous active configuration ${previous._id}.`,
        err,
      );
    }
  }
}

/**
 * Atomically switches the active kitchen configuration, rolling back to the previous
 * active configuration if activating the target fails.
 */
export async function activateAtomic(id, { model = KitchenConfiguration, logger = console } = {}) {
  if (!mongoose.isValidObjectId(id)) return null;

  const previous = await model.findOne({ isActive: true }, { _id: 1 });
  await model.updateMany({ isActive: true, _id: { $ne: id } }, { $set: { isActive: false } });

  let activatedConfig;
  try {
    activatedConfig = await model.findByIdAndUpdate(
      id,
      { $set: { isActive: true } },
      { returnDocument: 'after' },
    );
  } catch (err) {
    await restorePrevious(previous, id, model, logger);
    throw err;
  }

  if (!activatedConfig) {
    await restorePrevious(previous, id, model, logger);
    throw activationTargetNotFound();
  }
  return activatedConfig;
}
