// BCK14: index of the Idempotency-Key of manual generations (same as preparation-plan.model.js).
// Plans generated before this migration have no key, so no existing data changes.
const PLANS = 'Preparation Plans';
const INDEX_NAME = 'preparation_plan_generation_key_unique';

export const up = async (db) => {
  // The same key cannot generate two plans.
  await db.collection(PLANS).createIndex(
    { 'generationRequest.key': 1 },
    {
      unique: true,
      partialFilterExpression: { 'generationRequest.key': { $type: 'string' } },
      name: INDEX_NAME,
    },
  );
};

export const down = async (db) => {
  const plans = db.collection(PLANS);
  if (await plans.indexExists(INDEX_NAME)) await plans.dropIndex(INDEX_NAME);
};