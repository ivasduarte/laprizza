import mongoose from 'mongoose';
import Stock from './stock.model.js';
import { escapeRegex } from '../utils/escape-regex.js';

export async function create(stockData) {
  return Stock.create(stockData);
}

export async function updateQuantity(productId, newQuantity) {
  if (!mongoose.isValidObjectId(productId)) return null;

  return Stock.findOneAndUpdate(
    { productId },
    { quantity: newQuantity },
    { returnDocument: 'after', runValidators: true },
  ).populate('productId');
}

/**
 * Atomic increment (positive delta) or decrement (negative) in one conditional write, so
 * simultaneous changes are all counted and the quantity never goes below 0.
 * @param {string} productId
 * @param {number} delta - Units to add or remove.
 * @param {{max?: number}} [options] - Upper bound of the resulting quantity, if any.
 * @returns {Promise<object|null>} The updated stock, or null when nothing was written: the
 *   product has no stock record or the result would leave the bounds.
 */
export async function changeQuantity(productId, delta, { max, model = Stock } = {}) {
  if (!mongoose.isValidObjectId(productId)) return null;
  const quantity = { $gte: Math.max(0, -delta) };
  if (max !== undefined) quantity.$lte = max - delta;
  return model
    .findOneAndUpdate(
      { productId, quantity },
      { $inc: { quantity: delta } },
      { returnDocument: 'after' },
    )
    .lean();
}

export async function findByProductId(productId) {
  if (!mongoose.isValidObjectId(productId)) return null;
  return Stock.findOne({ productId }).populate('productId');
}

export async function listStock({ search, includeInactive = false } = {}) {
  const match = {};
  if (search) match.name = { $regex: escapeRegex(search), $options: 'i' };
  if (!includeInactive) match.isActive = { $ne: false };
  return Stock.find().populate({ path: 'productId', match });
}
