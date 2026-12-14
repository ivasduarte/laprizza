import mongoose from 'mongoose';
import { AlertReason } from '../../domain/preparation-plan/planning-alert.domain.js';

/**
 * Whether the Managers were already told about each reason of the plan confirmation alert.
 * One document per reason, so an e-mail is not repeated while the same situation lasts, even
 * after the backend restarts.
 */
const planningAlertNoticeSchema = new mongoose.Schema(
  {
    _id: { type: String, enum: Object.values(AlertReason) },
    active: { type: Boolean, required: true },
    startedAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
  },
  { collection: 'Planning Alert Notices', versionKey: false },
);

export default mongoose.model('PlanningAlertNotice', planningAlertNoticeSchema);