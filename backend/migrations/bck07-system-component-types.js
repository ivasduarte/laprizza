const COMPONENT_TYPES = 'pizza component types';
const INDEX_NAME = 'system_component_type_unique';
const NAME_COLLATION = { locale: 'en', strength: 1 };

const SYSTEM_TYPES = [
  {
    systemKey: 'BASE_DOUGH',
    values: { name: 'Base Dough', assemblyOrder: 1, minQuantity: 1, maxQuantity: 1 },
  },
  {
    systemKey: 'BASE_SAUCE',
    values: { name: 'Base Sauce', assemblyOrder: 2, minQuantity: 0, maxQuantity: 1 },
  },
  {
    systemKey: 'CHEESE',
    values: { name: 'Cheese', assemblyOrder: 3, minQuantity: 0, maxQuantity: 1 },
  },
  {
    systemKey: 'TOPPING',
    values: { name: 'Topping', assemblyOrder: 4, minQuantity: 0, maxQuantity: null },
  },
];

export const up = async (db) => {
  const types = db.collection(COMPONENT_TYPES);
  const problems = [];
  const matches = [];

  for (const { systemKey, values } of SYSTEM_TYPES) {
    const type = await types.findOne(
      { name: values.name, isActive: true },
      { collation: NAME_COLLATION },
    );

    if (type) {
      const different = Object.keys(values).filter((key) => (type[key] ?? null) !== values[key]);
      for (const key of different) {
        problems.push(`"${type.name}": ${key} is ${type[key] ?? null}, expected ${values[key]}`);
      }
      if (different.length === 0) matches.push({ _id: type._id, systemKey, values });
      continue;
    }

    const other = await types.findOne({ assemblyOrder: values.assemblyOrder, isActive: true });
    if (other) {
      problems.push(
        `"${values.name}" is missing and its assembly order ${values.assemblyOrder} is used by "${other.name}"`,
      );
    }
  }

  if (problems.length > 0) {
    throw new Error(
      `[BCK07] The default pizza component types were changed. Nothing was updated. ` +
        `Correct them and run the migration again:\n- ${problems.join('\n- ')}`,
    );
  }

  await types.createIndex(
    { systemKey: 1 },
    {
      unique: true,
      partialFilterExpression: { systemKey: { $type: 'string' } },
      name: INDEX_NAME,
    },
  );

  for (const { _id, systemKey, values } of matches) {
    const { matchedCount } = await types.updateOne(
      { _id, isActive: true, ...values },
      { $set: { systemKey } },
    );
    if (matchedCount === 0) {
      throw new Error(
        `[BCK07] "${values.name}" was changed during the migration. Run the migration again.`,
      );
    }
  }
  console.log(`[BCK07] ${matches.length} default pizza component type(s) protected.`);
};

export const down = async (db) => {
  const types = db.collection(COMPONENT_TYPES);
  const exists = await db.listCollections({ name: COMPONENT_TYPES }).hasNext();
  if (!exists) return;

  if (await types.indexExists(INDEX_NAME)) await types.dropIndex(INDEX_NAME);
  await types.updateMany({}, { $unset: { systemKey: '' } });
};
