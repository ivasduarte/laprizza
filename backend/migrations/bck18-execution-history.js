// BCK18: indexes of the execution history (same as order.model.js).
// The completion and the corrections are embedded in the execution and absent until they happen,
// so existing orders need no change.
const ORDERS = 'orders';

const INDEXES = [
  {
    key: { 'workItems.execution.startedAt': -1 },
    options: { name: 'workItems.execution.startedAt_-1' },
  },
  { key: { 'workItems.execution.id': 1 }, options: { name: 'workItems.execution.id_1' } },
];

export const up = async (db) => {
  const orders = db.collection(ORDERS);
  for (const { key, options } of INDEXES) await orders.createIndex(key, options);
};

export const down = async (db) => {
  const orders = db.collection(ORDERS);
  for (const { options } of INDEXES) {
    if (await orders.indexExists(options.name)) await orders.dropIndex(options.name);
  }
};
