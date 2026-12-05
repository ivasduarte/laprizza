import mongoose from 'mongoose';

/** Monotonic counters ($inc on one document is atomic). */
const counterSchema = new mongoose.Schema(
  { _id: { type: String }, seq: { type: Number, required: true, default: 0 } },
  { versionKey: false },
);

export default mongoose.model('Counter', counterSchema, 'counters');
