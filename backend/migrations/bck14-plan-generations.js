// BCK14: indexes of the automatic plan generations (same as plan-generation.model.js).
// The collection is new, so this migration never changes existing data.
const GENERATIONS = 'Preparation Plan Generations';

const INDEXES = [
  {
    // Inserting the record reserves the slot: only one generation per slot.
    key: { generationSlot: 1 },
    options: { unique: true, name: 'plan_generation_slot_unique' },
  },
  {
    // Records are deleted 24 hours after their slot ends.
    key: { expiresAt: 1 },
    options: { expireAfterSeconds: 0, name: 'plan_generation_retention' },
  },
];

export const up = async (db) => {
  const generations = db.collection(GENERATIONS);
  for (const { key, options } of INDEXES) {
    await generations.createIndex(key, options);
  }
};

export const down = async (db) => {
  const generations = db.collection(GENERATIONS);
  for (const { options } of INDEXES) {
    if (await generations.indexExists(options.name)) await generations.dropIndex(options.name);
  }
};