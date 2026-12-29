import mongoose from 'mongoose';
import AssemblyLineConfiguration from './assembly-line-configuration.model.js';
import KitchenConfiguration from '../kitchen-configuration/kitchen-configuration.model.js';

export async function create(data) {
  return AssemblyLineConfiguration.create(data);
}

export async function list() {
  return AssemblyLineConfiguration.find().sort({ createdAt: -1 });
}

export async function findById(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  return AssemblyLineConfiguration.findById(id);
}

/**
 * Updates a line only while it still has the version that was read (__v). Null when it changed or
 * no longer exists. Without expectedVersion (a document without __v) there is no check.
 */
export async function update(
  id,
  updateData,
  expectedVersion = undefined,
  { model = AssemblyLineConfiguration } = {},
) {
  if (!mongoose.isValidObjectId(id)) return null;
  const filter =
    expectedVersion === undefined || expectedVersion === null
      ? { _id: id }
      : { _id: id, __v: expectedVersion };
  return model.findOneAndUpdate(
    filter,
    { ...updateData, $inc: { __v: 1 } },
    { returnDocument: 'after', runValidators: true },
  );
}

export async function remove(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  return AssemblyLineConfiguration.findByIdAndDelete(id);
}

/** Number of kitchen configurations whose content places this assembly line. */
export async function countKitchenConfigurationReferences(id) {
  return KitchenConfiguration.countDocuments({
    'content.assemblyLine.configurationId': String(id),
  });
}
