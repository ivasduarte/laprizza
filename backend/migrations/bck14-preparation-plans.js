// BCK14: indexes of the preparation plans (same as preparation-plan.model.js).
// The collection is new, so this migration never changes existing data.
const PLANS = 'Preparation Plans';
const PROPOSED_PLAN_RETENTION_SECONDS = 24 * 60 * 60;

const INDEXES = [
  { key: { createdAt: -1 }, options: { name: 'preparation_plan_created' } },
  { key: { status: 1, createdAt: -1 }, options: { name: 'preparation_plan_status_created' } },
  {
    key: { planVersion: 1 },
    options: {
      unique: true,
      partialFilterExpression: { planVersion: { $type: 'number' } },
      name: 'preparation_plan_version_unique',
    },
  },
  {
    // PROPOSED plans that were never saved are deleted 24 hours after they expire.
    key: { planOrigin: 1 },
    options: {
      expireAfterSeconds: PROPOSED_PLAN_RETENTION_SECONDS,
      partialFilterExpression: { status: 'PROPOSED' },
      name: 'preparation_plan_proposed_retention',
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
