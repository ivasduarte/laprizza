import PrivacyPolicyVersion from './privacy-policy.model.js';

// Append-only on purpose: there is no update or delete of a published version.

export async function findLatest() {
  return PrivacyPolicyVersion.findOne().sort({ version: -1 }).lean();
}

export async function findByVersion(version) {
  return PrivacyPolicyVersion.findOne({ version }).lean();
}

export async function listVersions() {
  return PrivacyPolicyVersion.find({}, { version: 1, publishedAt: 1 }).sort({ version: -1 }).lean();
}

export async function insert(data) {
  return PrivacyPolicyVersion.create(data);
}
