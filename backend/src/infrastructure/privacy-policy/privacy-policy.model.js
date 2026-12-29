import mongoose from 'mongoose';

export const PRIVACY_POLICY_COLLECTION = 'Privacy Policy Versions';

/** A published version of the Privacy Policy (GDP04). It never changes: a correction is a new version. */
const privacyPolicySchema = new mongoose.Schema(
  {
    version: { type: Number, required: true, immutable: true },
    content: {
      type: new mongoose.Schema(
        {
          en: { type: String, required: true, immutable: true },
          pt: { type: String, required: true, immutable: true },
        },
        { _id: false },
      ),
      required: true,
      immutable: true,
    },
    publishedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Users',
      default: null,
      required() {
        return !this.publishedByProcess;
      },
      immutable: true,
    },
    // Set instead of publishedBy when the seeder published the first version.
    publishedByProcess: { type: String, default: null, immutable: true },
    publishedAt: { type: Date, required: true, immutable: true },
  },
  { collection: PRIVACY_POLICY_COLLECTION, versionKey: false },
);

// Two simultaneous publications cannot take the same number: the second insert fails.
privacyPolicySchema.index({ version: 1 }, { unique: true, name: 'privacy_policy_version_unique' });

export default mongoose.model('PrivacyPolicyVersion', privacyPolicySchema);
