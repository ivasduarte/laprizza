import mongoose from 'mongoose';
import Order from './order.model.js';

const MAX_LISTED = 100;
const MAX_QUEUE = 500;

export function newId() {
  return new mongoose.Types.ObjectId().toString();
}

/** Duplicate key on the given field (E11000), e.g. a concurrent retry of the same submission. */
export function isDuplicateKey(err, field) {
  return err?.code === 11000 && Object.keys(err.keyPattern ?? err.keyValue ?? {}).includes(field);
}

export async function create(data) {
  return (await Order.create(data)).toObject();
}

export async function findBySubmissionKey(submissionKey) {
  return Order.findOne({ submissionKey }).lean();
}

export async function findById(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  return Order.findById(id).lean();
}

export async function existsById(id) {
  if (!mongoose.isValidObjectId(id)) return false;
  return (await Order.exists({ _id: id })) !== null;
}

/** Orders of one account, most recent first. */
export async function listByOwner(userId) {
  return Order.find({ 'owner.type': 'ACCOUNT', 'owner.userId': String(userId) })
    .sort({ confirmedAt: -1 })
    .limit(MAX_LISTED)
    .lean();
}

/** Internal order view: optional status and marker filters, most recent first. */
export async function list({ status, marker } = {}) {
  const filter = {};
  if (status) filter.status = status;
  if (marker) filter['deliveryMarker.code'] = marker;
  return Order.find(filter).sort({ confirmedAt: -1 }).limit(MAX_LISTED).lean();
}

/**
 * Pizza work items with the given statuses, by acceptance sequence, each with its order
 * references and its item snapshot. Read-only: polling never changes the queue.
 */
export async function listWorkItems({ statuses }) {
  return Order.aggregate([
    { $match: { 'workItems.status': { $in: statuses } } },
    { $unwind: '$workItems' },
    { $match: { 'workItems.status': { $in: statuses } } },
    { $sort: { 'workItems.acceptanceSeq': 1 } },
    { $limit: MAX_QUEUE },
    {
      $project: {
        _id: 1,
        confirmedAt: 1,
        deliveryType: 1,
        deliveryMarker: 1,
        group: 1,
        workItem: '$workItems',
        item: { $arrayElemAt: ['$items', '$workItems.itemIndex'] },
      },
    },
  ]);
}
