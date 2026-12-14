// BCK14: indexes of the Idempotency-Key stored with each plan (same as preparation-plan.model.js).
// Plans saved before this migration have no key, so no existing data changes.
const PLANS = 'Preparation Plans';

const INDEXES = [
  {
    // The same key cannot save two plans.
    key: { 'saveRequest.key': 1 },
    options: {
      unique: true,
      partialFilterExpression: { 'saveRequest.key': { $type: 'string' } },
      name: 'preparation_plan_save_key_unique',
    },
  },
  {
    key: { 'activationRequest.key': 1 },
    options: {
      partialFilterExpression: { 'activationRequest.key': { $type: 'string' } },
      name: 'preparation_plan_activation_key',
    },
  },
];

export const up = async (db) => {
  const plans = db.collection(PLANS);
  for (const { key, options } of INDEXES) {
    await plans.createIndex(key, options);
  }
};

export const down = async (db) => {
  const plans = db.collection(PLANS);
  for (const { options } of INDEXES) {
    if (await plans.indexExists(options.name)) await plans.dropIndex(options.name);
  }
};