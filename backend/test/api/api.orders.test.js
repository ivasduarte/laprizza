import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp, loadConfig } from '../../src/index.js';
import { API_PREFIX } from '../../src/api/api-versions.js';
import {
  TEST_JWT_SECRET,
  createAuthMocks,
  createRepositoryStub,
  tokenFor,
} from '../support/auth-fixtures.js';
import { IDS as I, buildCatalogue } from '../domain/fixtures/order-catalogue.js';

/** In-memory repositories with the same semantics as the Mongo ones (no database). */
function createOrderFakes() {
  const orders = new Map();
  const markers = new Map();
  let seq = 0;
  let nextId = 1;
  const duplicate = (field) =>
    Object.assign(new Error('E11000'), { code: 11000, keyPattern: { [field]: 1 } });

  const orderRepository = {
    newId: () => `65000000000000000000${String(nextId++).padStart(4, '0')}`,
    isDuplicateKey: (err, field) => err?.code === 11000 && Boolean(err.keyPattern?.[field]),
    async create(data) {
      if ([...orders.values()].some((o) => o.submissionKey === data.submissionKey)) {
        throw duplicate('submissionKey');
      }
      orders.set(String(data._id), structuredClone(data));
      return structuredClone(data);
    },
    findBySubmissionKey: async (key) =>
      [...orders.values()].find((o) => o.submissionKey === key) ?? null,
    findById: async (id) => orders.get(String(id)) ?? null,
    existsById: async (id) => orders.has(String(id)),
    listByOwner: async (userId) =>
      [...orders.values()].filter((o) => o.owner.userId === String(userId)),
    list: async () => [...orders.values()],
    async listWorkItems({ statuses }) {
      return [...orders.values()]
        .flatMap((o) =>
          o.workItems
            .filter((w) => statuses.includes(w.status))
            .map((w) => ({ ...o, workItem: w, item: o.items[w.itemIndex] })),
        )
        .sort((a, b) => a.workItem.acceptanceSeq - b.workItem.acceptanceSeq);
    },
  };
  const deliveryMarkerRepository = {
    async reserve(code, reservation) {
      const active = markers.get(code);
      if (active && active.submissionKey !== reservation.submissionKey) return null;
      if (!active) markers.set(code, reservation);
      return { _id: code, active: markers.get(code) };
    },
    findByCode: async (code) => ({ _id: code, active: markers.get(code) ?? null }),
    takeOver: async () => null,
    release: async (code, orderId) =>
      markers.get(code)?.orderId === orderId && markers.delete(code),
  };
  const counterRepository = {
    async nextBlock(_name, size) {
      seq += size;
      return seq - size + 1;
    },
  };
  const orderCatalogueRepository = {
    loadCatalogue: async () => buildCatalogue(),
    loadMenuCatalogue: async () => buildCatalogue(),
  };
  const pizzaComponentTypeRepository = { findByIds: async () => [] };
  return {
    orderRepository,
    deliveryMarkerRepository,
    counterRepository,
    orderCatalogueRepository,
    pizzaComponentTypeRepository,
  };
}

async function startServer() {
  const fakes = createOrderFakes();
  const app = createApp(loadConfig({ NODE_ENV: 'test', JWT_SECRET: TEST_JWT_SECRET }), {
    ...createAuthMocks(),
    ...fakes,
    databaseHealthProbe: createRepositoryStub(),
    versionInfo: {},
  });
  const server = app.listen(0);
  await once(server, 'listening');
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}${API_PREFIX}` };
}

let server;
let baseUrl;
test.before(async () => ({ server, baseUrl } = await startServer()));
test.after(() => {
  server.close();
  server.closeAllConnections();
});

let keyCounter = 0;
const newKey = () => `00000000-0000-4000-8000-${String(++keyCounter).padStart(12, '0')}`;

async function call(method, path, { persona, body, key, headers = {} } = {}) {
  const h = { ...headers };
  const token = persona ? tokenFor(persona) : null;
  if (token) h.Authorization = `Bearer ${token}`;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (key) h['Idempotency-Key'] = key;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: h,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => null), headers: res.headers };
}

const margherita = (quantity = 1) => ({
  kind: 'PREDEFINED',
  pizzaProductId: I.MARGHERITA,
  sizeId: I.MEDIUM,
  quantity,
});
const atTable = (marker, items = [margherita(2)]) => ({
  delivery: { type: 'TABLE', marker },
  items,
});

test('order menu: Guests and Customers read it, before the /:id route', async () => {
  const guest = await call('GET', '/orders/menu');
  assert.equal(guest.status, 200);
  assert.deepEqual(
    guest.body.pizzas.map((p) => p.name),
    ['Margherita', 'Prosciutto'],
  );
  assert.ok(guest.body.components.length > 0);
  assert.deepEqual(
    guest.body.componentTypes.map((t) => t.preparationRole),
    ['DOUGH', 'SAUCE', 'CHEESE', 'TOPPING'],
  );
  assert.equal(JSON.stringify(guest.body).includes('owner'), false);

  const customer = await call('GET', '/orders/menu', { persona: 'CUSTOMER' });
  assert.equal(customer.status, 200);
  assert.deepEqual(customer.body, guest.body);
});

test('guest quotes without creating anything', async () => {
  const res = await call('POST', '/orders/quote', { body: { items: [margherita(2)] } });
  assert.equal(res.status, 200);
  assert.equal(res.body.total, 10.5);
  const queue = await call('GET', '/pizza-queue', { persona: 'EMPLOYEE' });
  assert.deepEqual(queue.body, []);
});

test('submission requires an Idempotency-Key', async () => {
  const res = await call('POST', '/orders', { body: atTable('M01') });
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'IDEMPOTENCY_KEY_REQUIRED');
});

test('marker validated by the API: M00 and malformed values are rejected', async () => {
  for (const marker of ['M00', 'm07', 'M7', 'M100', ' M07']) {
    const res = await call('POST', '/orders', { body: atTable(marker), key: newKey() });
    assert.equal(res.status, 400, marker);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    assert.equal(res.body.error.details[0].field, 'delivery.marker', marker);
  }
});

test('non-pizza items are rejected', async () => {
  const drink = { kind: 'PREDEFINED', pizzaProductId: I.DRINK, sizeId: I.MEDIUM, quantity: 1 };
  const res = await call('POST', '/orders', { body: atTable('M02', [drink]), key: newKey() });
  assert.equal(res.status, 400);
  assert.deepEqual(
    res.body.error.details.map((d) => d.type),
    ['itemNotPizza'],
  );
  const otherKind = await call('POST', '/orders/quote', {
    body: { items: [{ ...margherita(), kind: 'DRINK' }] },
  });
  assert.equal(otherKind.status, 400);
});

test('guest submission confirms the order; retry returns the same order; token protects access', async () => {
  const key = newKey();
  const first = await call('POST', '/orders', { body: atTable('M07'), key });
  assert.equal(first.status, 201);
  const { order, guestToken } = first.body;
  assert.equal(order.status, 'CONFIRMED');
  assert.equal(order.deliveryMarker, 'M07');
  assert.equal(order.pizzas.length, 2);
  assert.ok(guestToken);
  assert.ok(first.headers.get('location').endsWith(`/orders/${order.id}`));

  const retry = await call('POST', '/orders', { body: atTable('M07'), key });
  assert.equal(retry.status, 200);
  assert.equal(retry.body.order.id, order.id);
  assert.equal(retry.body.order.confirmedAt, order.confirmedAt);

  const own = await call('GET', `/orders/${order.id}`, {
    headers: { 'X-Order-Token': guestToken },
  });
  assert.equal(own.status, 200);
  const noToken = await call('GET', `/orders/${order.id}`);
  assert.equal(noToken.status, 404);
  const markerAsToken = await call('GET', `/orders/${order.id}`, {
    headers: { 'X-Order-Token': 'M07' },
  });
  assert.equal(markerAsToken.status, 404);
  const staff = await call('GET', `/orders/${order.id}`, { persona: 'EMPLOYEE' });
  assert.equal(staff.status, 200);
});

test('a marker of an unfinished order cannot be reserved by another order', async () => {
  const ok = await call('POST', '/orders', {
    persona: 'CUSTOMER',
    body: atTable('M09'),
    key: newKey(),
  });
  assert.equal(ok.status, 201);
  const conflict = await call('POST', '/orders', { body: atTable('M09'), key: newKey() });
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.error.code, 'ORDER_MARKER_IN_USE');
});

test('simultaneous submissions with the same marker: exactly one wins', async () => {
  const results = await Promise.all(
    [1, 2, 3].map(() => call('POST', '/orders', { body: atTable('M42'), key: newKey() })),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409, 409]);
});

test('account orders are bound to their owner', async () => {
  const { body } = await call('POST', '/orders', {
    persona: 'CUSTOMER',
    body: { delivery: { type: 'NON_TABLE' }, items: [margherita()] },
    key: newKey(),
  });
  assert.equal(body.guestToken, undefined);
  assert.equal(body.order.deliveryMarker, null);
  const mine = await call('GET', '/orders/mine', { persona: 'CUSTOMER' });
  assert.ok(mine.body.some((o) => o.id === body.order.id));
  const other = await call('GET', `/orders/${body.order.id}`, { persona: 'NO_ROLES' });
  assert.equal(other.status, 404);
});

test('pizza feed: staff only, one row per pizza by acceptance sequence, no customer data', async () => {
  assert.equal((await call('GET', '/pizza-queue')).status, 401);
  assert.equal((await call('GET', '/pizza-queue', { persona: 'CUSTOMER' })).status, 403);

  const res = await call('GET', '/pizza-queue', { persona: 'EMPLOYEE' });
  assert.equal(res.status, 200);
  const seqs = res.body.map((r) => r.acceptanceSeq);
  assert.deepEqual(
    seqs,
    [...seqs].sort((a, b) => a - b),
  );
  assert.equal(new Set(res.body.map((r) => r.workItemId)).size, res.body.length);
  const row = res.body[0];
  assert.ok(row.order.id && row.group.kind === 'ORDER');
  assert.equal(row.item.pizza.name, 'Margherita');
  assert.equal(row.item.components[0].price, undefined);
  assert.equal(JSON.stringify(row).includes('owner'), false);

  // Polling does not enqueue anything.
  const again = await call('GET', '/pizza-queue', { persona: 'EMPLOYEE' });
  assert.equal(again.body.length, res.body.length);

  const bad = await call('GET', '/pizza-queue?status=DONE', { persona: 'MANAGER' });
  assert.equal(bad.status, 400);
});
