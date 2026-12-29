// GDP04: one document per published version (same index as privacy-policy.model.js).
// The collection is new, so this migration never changes existing data.
const VERSIONS = 'Privacy Policy Versions';
const INDEX = 'privacy_policy_version_unique';

export const up = async (db) => {
  await db.collection(VERSIONS).createIndex({ version: 1 }, { unique: true, name: INDEX });
};

export const down = async (db) => {
  const versions = db.collection(VERSIONS);
  if (await versions.indexExists(INDEX)) await versions.dropIndex(INDEX);
};
