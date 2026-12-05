import Counter from './counter.model.js';

/**
 * Reserves `size` consecutive values of a monotonic counter and returns the first one.
 * Values reserved by a submission that fails later are not reused (monotonic, not contiguous).
 */
export async function nextBlock(name, size) {
  const counter = await Counter.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: size } },
    { upsert: true, returnDocument: 'after', lean: true },
  );
  return counter.seq - size + 1;
}
