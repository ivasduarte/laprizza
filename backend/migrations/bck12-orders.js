// BCK12: orders, delivery markers (M01..M99) and the pizza queue counter.
// No transactions (the MongoDB deployment is not a replica set): every critical step is an
// atomic single-document write protected by these unique indexes.
const ORDERS = 'orders';
const MARKERS = 'deliveryMarkers';
const COUNTERS = 'counters';
const QUEUE_COUNTER = 'pizzaQueue';

const MARKER_CODES = Array.from({ length: 99 }, (_, i) => `M${String(i + 1).padStart(2, '0')}`);

async function ensureCollection(db, name) {
  const exists = await db.listCollections({ name }, { nameOnly: true }).hasNext();
  if (!exists) await db.createCollection(name);
}

export const up = async (db) => {
  await ensureCollection(db, ORDERS);
  await ensureCollection(db, MARKERS);
  await ensureCollection(db, COUNTERS);

  const orders = db.collection(ORDERS);
  // Same names Mongoose gives to the indexes declared in order.model.js.
  await orders.createIndex({ submissionKey: 1 }, { unique: true, name: 'submissionKey_1' });
  await orders.createIndex(
    { 'owner.userId': 1, confirmedAt: -1 },
    { name: 'owner.userId_1_confirmedAt_-1' },
  );
  await orders.createIndex({ status: 1, confirmedAt: -1 }, { name: 'status_1_confirmedAt_-1' });
  await orders.createIndex(
    { 'deliveryMarker.code': 1, confirmedAt: -1 },
    { name: 'deliveryMarker.code_1_confirmedAt_-1' },
  );
  await orders.createIndex(
    { 'workItems.status': 1, 'workItems.acceptanceSeq': 1 },
    { name: 'workItems.status_1_workItems.acceptanceSeq_1' },
  );

  await db.collection(MARKERS).bulkWrite(
    MARKER_CODES.map((code) => ({
      updateOne: {
        filter: { _id: code },
        update: { $setOnInsert: { active: null } },
        upsert: true,
      },
    })),
  );
  await db
    .collection(COUNTERS)
    .updateOne({ _id: QUEUE_COUNTER }, { $setOnInsert: { seq: 0 } }, { upsert: true });
};

export const down = async (db) => {
  for (const name of [ORDERS, MARKERS]) {
    if (await db.listCollections({ name }, { nameOnly: true }).hasNext()) {
      await db.collection(name).drop();
    }
  }
  await db.collection(COUNTERS).deleteOne({ _id: QUEUE_COUNTER });
};
