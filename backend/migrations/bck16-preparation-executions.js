// BCK16: index used to read the executions by pizza id (same as order.model.js).
// Executions are embedded in the work items and absent until a pizza starts, so existing orders
// need no change.
const ORDERS = 'orders';
const INDEX_NAME = 'workItems.id_1';

export const up = async (db) => {
  await db.collection(ORDERS).createIndex({ 'workItems.id': 1 }, { name: INDEX_NAME });
};

export const down = async (db) => {
  const orders = db.collection(ORDERS);
  if (await orders.indexExists(INDEX_NAME)) await orders.dropIndex(INDEX_NAME);
};
