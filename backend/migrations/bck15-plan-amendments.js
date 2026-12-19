// BCK15: indexes of the plan amendments (same as plan-amendment.model.js).
// The collection is new, so this migration never changes existing data.
const AMENDMENTS = 'Plan Amendments';

const INDEXES = [
  { key: { status: 1, createdAt: -1 }, options: { name: 'plan_amendment_status_created' } },
  {
    // A retried preview returns the amendment its Idempotency-Key created.
    key: { 'creationRequest.key': 1 },
    options: {
      unique: true,
      partialFilterExpression: { 'creationRequest.key': { $type: 'string' } },
      name: 'plan_amendment_creation_key_unique',
    },
  },
  {
    // One Idempotency-Key confirms at most one amendment.
    key: { 'confirmationRequest.key': 1 },
    options: {
      unique: true,
      partialFilterExpression: { 'confirmationRequest.key': { $type: 'string' } },
      name: 'plan_amendment_confirmation_key_unique',
    },
  },
];

export const up = async (db) => {
  const amendments = db.collection(AMENDMENTS);
  for (const { key, options } of INDEXES) {
    await amendments.createIndex(key, options);
  }
};

export const down = async (db) => {
  const amendments = db.collection(AMENDMENTS);
  for (const { options } of INDEXES) {
    if (await amendments.indexExists(options.name)) await amendments.dropIndex(options.name);
  }
};
