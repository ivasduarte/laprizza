import mongoose from 'mongoose';

/** '_id' of the only control document. */
export const KITCHEN_CONTROL_ID = 'kitchen';

/**
 * Which preparation plan is ACTIVE.
 * A single document changed by one conditional update, so replacing plans is atomic, without transactions.
 */
const activePlanControlSchema = new mongoose.Schema(
  {
    _id: { type: String, default: KITCHEN_CONTROL_ID },
    activePlanId: { type: mongoose.Schema.Types.ObjectId, default: null },
    previousPlanId: { type: mongoose.Schema.Types.ObjectId, default: null },
    activatedAt: { type: Date, default: null },
    activatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Users', default: null },
    activationRequest: {
      type: new mongoose.Schema(
        {
          key: { type: String, required: true },
          userId: { type: mongoose.Schema.Types.ObjectId, ref: 'Users', required: true },
          requestHash: { type: String, required: true },
        },
        { _id: false },
      ),
      default: null,
    },
  },
  { collection: 'Preparation Plan Control', versionKey: false },
);

export default mongoose.model('PreparationPlanControl', activePlanControlSchema);
