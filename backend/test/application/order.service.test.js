import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  ABANDONED_RESERVATION_MS,
  QUEUE_COUNTER,
  createOrderService,
  hashCommand,
} from '../../src/application/orders/order.service.js';
import { createGuestOrderTokens } from '../../src/infrastructure/orders/guest-order-token.js';
import { permissionsFor } from '../../src/domain/auth/permissions.domain.js';
import { IDS as I, buildCatalogue } from '../domain/fixtures/order-catalogue.js';

const NOW = new Date('2026-12-05T12:00:00Z');
const KEY = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const CUSTOMER = { guest: false, userId: 'u1', permissions: permissionsFor(['CUSTOMER']) };
const OTHER_CUSTOMER = { guest: false, userId: 'u2', permissions: permissionsFor(['CUSTOMER']) };
const EMPLOYEE = { guest: false, userId: 'e1', permissions: permissionsFor(['EMPLOYEE']) };
const GUEST = { guest: true, permissions: permissionsFor([]) };

const COMMAND = {
  delivery: { type: 'TABLE', marker: 'M07' },
  items: [{ kind: 'PREDEFINED', pizzaProductId: I.MARGHERITA, sizeId: I.MEDIUM, quantity: 2 }],
};

const duplicateKey = (field) =>
  Object.assign(new Error('E11000'), { code: 11000, keyPattern: { [field]: 1 } });

function setup(overrides = {}) {
  const stored = new Map();
  const orderRepository = {
    newId: mock.fn(() => '650000000000000000000001'),
    findBySubmissionKey: mock.fn(
      async (key) => [...stored.values()].find((o) => o.submissionKey === key) ?? null,
    ),
    findById: mock.fn(async (id) => stored.get(String(id)) ?? null),
    create: mock.fn(async (data) => {
      stored.set(String(data._id), data);
      return data;
    }),
    isDuplicateKey: (err, field) => err?.code === 11000 && Boolean(err.keyPattern?.[field]),
    listByOwner: mock.fn(async () => []),
    list: mock.fn(async () => []),
    ...overrides.orderRepository,
  };
  const markerRepository = {
    reserve: mock.fn(async (code, reservation) => ({ _id: code, active: reservation })),
    findByCode: mock.fn(async () => null),
    takeOver: mock.fn(async () => null),
    release: mock.fn(async () => true),
    ...overrides.markerRepository,
  };
  const counterRepository = { nextBlock: mock.fn(async () => 10) };
  const catalogueRepository = {
    loadCatalogue: mock.fn(async () => buildCatalogue()),
    loadMenuCatalogue: mock.fn(async () => buildCatalogue()),
  };
  const service = createOrderService({
    orderRepository,
    markerRepository,
    counterRepository,
    catalogueRepository,
    guestTokens: createGuestOrderTokens({ secret: 'test-secret' }),
    clock: { now: () => NOW },
  });
  return {
    service,
    stored,
    orderRepository,
    markerRepository,
    counterRepository,
    catalogueRepository,
  };
}

test('quote: price and snapshot without creating an order, a marker or a queue entry', async () => {
  const { service, orderRepository, markerRepository, counterRepository } = setup();
  const quote = await service.quote({ items: COMMAND.items });
  assert.equal(quote.total, 10.5);
  assert.equal(quote.items[0].unitPrice, 5.25);
  assert.equal(orderRepository.create.mock.callCount(), 0);
  assert.equal(markerRepository.reserve.mock.callCount(), 0);
  assert.equal(counterRepository.nextBlock.mock.callCount(), 0);
});

test('submit: the accepted submission confirms the order, reserves the marker and enqueues each pizza', async () => {
  const { service, markerRepository, counterRepository } = setup();
  const result = await service.submit(CUSTOMER, COMMAND, KEY);

  assert.equal(result.created, true);
  assert.equal(result.guestToken, undefined);
  const { order } = result;
  assert.equal(order.status, 'CONFIRMED');
  assert.deepEqual(order.submission, { status: 'ACCEPTED', submittedAt: NOW });
  assert.equal(order.confirmedAt, NOW);
  assert.equal(order.deliveryMarker, 'M07');
  assert.deepEqual(order.owner, { type: 'ACCOUNT' });
  assert.deepEqual(
    order.pizzas.map((p) => [p.id, p.acceptanceSeq]),
    [
      ['650000000000000000000001-1-1', 10],
      ['650000000000000000000001-1-2', 11],
    ],
  );

  const [code, reservation] = markerRepository.reserve.mock.calls[0].arguments;
  assert.equal(code, 'M07');
  assert.deepEqual(reservation, {
    orderId: '650000000000000000000001',
    submissionKey: KEY,
    reservedAt: NOW,
  });
  assert.deepEqual(counterRepository.nextBlock.mock.calls[0].arguments, [QUEUE_COUNTER, 2]);
});

test('submit: a retry returns the same order without a second reservation or a new confirmation time', async () => {
  const { service, markerRepository, orderRepository } = setup();
  const first = await service.submit(CUSTOMER, COMMAND, KEY);
  const retry = await service.submit(CUSTOMER, structuredClone(COMMAND), KEY);

  assert.equal(retry.created, false);
  assert.deepEqual(retry.order, first.order);
  assert.equal(markerRepository.reserve.mock.callCount(), 1);
  assert.equal(orderRepository.create.mock.callCount(), 1);
});

test('submit: the same key with another body or another owner is refused', async () => {
  const { service } = setup();
  await service.submit(CUSTOMER, COMMAND, KEY);

  const otherBody = { ...COMMAND, delivery: { type: 'TABLE', marker: 'M08' } };
  await assert.rejects(service.submit(CUSTOMER, otherBody, KEY), {
    status: 409,
    code: 'IDEMPOTENCY_KEY_REUSED',
  });
  await assert.rejects(service.submit(OTHER_CUSTOMER, COMMAND, KEY), {
    status: 409,
    code: 'IDEMPOTENCY_KEY_REUSED',
  });
  await assert.rejects(service.submit(GUEST, COMMAND, KEY), {
    status: 409,
    code: 'IDEMPOTENCY_KEY_REUSED',
  });
});

test('submit: marker in use -> 409 ORDER_MARKER_IN_USE, nothing stored', async () => {
  const { service, orderRepository, counterRepository } = setup({
    markerRepository: {
      reserve: mock.fn(async () => null),
      findByCode: mock.fn(async () => ({
        _id: 'M07',
        active: { orderId: 'held', submissionKey: 'other', reservedAt: NOW },
      })),
    },
  });
  await assert.rejects(service.submit(CUSTOMER, COMMAND, KEY), (err) => {
    assert.equal(err.status, 409);
    assert.equal(err.code, 'ORDER_MARKER_IN_USE');
    assert.equal(err.details[0].field, 'delivery.marker');
    return true;
  });
  assert.equal(orderRepository.create.mock.callCount(), 0);
  assert.equal(counterRepository.nextBlock.mock.callCount(), 0);
});

test('submit: an abandoned reservation (no order, old) is taken over', async () => {
  const abandoned = {
    orderId: '650000000000000000000099',
    submissionKey: 'lost',
    reservedAt: new Date(NOW - ABANDONED_RESERVATION_MS - 1),
  };
  const { service, markerRepository } = setup({
    markerRepository: {
      reserve: mock.fn(async () => null),
      findByCode: mock.fn(async () => ({ _id: 'M07', active: abandoned })),
      takeOver: mock.fn(async (code, _old, reservation) => ({ _id: code, active: reservation })),
    },
  });
  const result = await service.submit(CUSTOMER, COMMAND, KEY);
  assert.equal(result.created, true);
  assert.deepEqual(markerRepository.takeOver.mock.calls[0].arguments.slice(0, 2), [
    'M07',
    abandoned,
  ]);
});

test('BCK18: a marker released by its completed order is reused, even if it was not freed', async () => {
  const holder = {
    orderId: '650000000000000000000099',
    submissionKey: 'other',
    reservedAt: new Date(NOW - 1000),
  };
  const submitAfter = (releasedAt) => {
    const context = setup({
      markerRepository: {
        reserve: mock.fn(async () => null),
        findByCode: mock.fn(async () => ({ _id: 'M07', active: holder })),
        takeOver: mock.fn(async (code, _old, reservation) => ({ _id: code, active: reservation })),
      },
    });
    context.orderRepository.findById = mock.fn(async () => ({
      _id: holder.orderId,
      deliveryMarker: { code: 'M07', releasedAt },
    }));
    return context.service.submit(CUSTOMER, COMMAND, KEY);
  };
  await assert.rejects(submitAfter(null), { code: 'ORDER_MARKER_IN_USE' });
  assert.equal((await submitAfter(NOW)).order.deliveryMarker, 'M07');
});

test('submit: a recent reservation is not taken over (the other submission may still be running)', async () => {
  const { service, markerRepository } = setup({
    markerRepository: {
      reserve: mock.fn(async () => null),
      findByCode: mock.fn(async () => ({
        _id: 'M07',
        active: { orderId: 'x', submissionKey: 'other', reservedAt: new Date(NOW - 1000) },
      })),
    },
  });
  await assert.rejects(service.submit(CUSTOMER, COMMAND, KEY), { code: 'ORDER_MARKER_IN_USE' });
  assert.equal(markerRepository.takeOver.mock.callCount(), 0);
});

test('submit: a retry after a crash reuses the order id of its own reservation', async () => {
  const { service, stored } = setup({
    markerRepository: {
      reserve: mock.fn(async (code) => ({
        _id: code,
        active: { orderId: '650000000000000000000042', submissionKey: KEY, reservedAt: NOW },
      })),
    },
  });
  const result = await service.submit(CUSTOMER, COMMAND, KEY);
  assert.equal(result.order.id, '650000000000000000000042');
  assert.ok(stored.has('650000000000000000000042'));
});

test('submit: concurrent retry stored first -> its order is returned, the marker is kept', async () => {
  const winner = { _id: 'w1' };
  const { service, markerRepository, stored } = setup({
    orderRepository: {
      create: mock.fn(async (data) => {
        Object.assign(winner, data, { _id: 'w1' });
        stored.set('w1', winner);
        throw duplicateKey('submissionKey');
      }),
    },
  });
  const result = await service.submit(CUSTOMER, COMMAND, KEY);
  assert.equal(result.created, false);
  assert.equal(result.order.id, 'w1');
  assert.equal(markerRepository.release.mock.callCount(), 0);
});

test('submit: any other failure releases the reservation (compensation)', async () => {
  const { service, markerRepository } = setup({
    orderRepository: {
      create: mock.fn(async () => {
        throw new Error('db down');
      }),
    },
  });
  await assert.rejects(service.submit(CUSTOMER, COMMAND, KEY), /db down/);
  assert.deepEqual(markerRepository.release.mock.calls[0].arguments, [
    'M07',
    '650000000000000000000001',
  ]);
});

test('submit: invalid order -> 400 VALIDATION_ERROR with stable types, nothing reserved', async () => {
  const { service, markerRepository } = setup();
  const command = {
    delivery: { type: 'TABLE', marker: 'M07' },
    items: [{ kind: 'PREDEFINED', pizzaProductId: I.PROSCIUTTO, sizeId: I.SMALL, quantity: 1 }],
  };
  await assert.rejects(service.submit(CUSTOMER, command, KEY), (err) => {
    assert.equal(err.status, 400);
    assert.equal(err.code, 'VALIDATION_ERROR');
    assert.deepEqual(
      err.details.map((d) => [d.field, d.type]),
      [['items.0.sizeId', 'sizeNotAllowed']],
    );
    return true;
  });
  assert.equal(markerRepository.reserve.mock.callCount(), 0);
});

test('submit: non-table delivery has no marker reservation', async () => {
  const { service, markerRepository } = setup();
  const result = await service.submit(
    CUSTOMER,
    { ...COMMAND, delivery: { type: 'NON_TABLE' } },
    KEY,
  );
  assert.equal(result.order.deliveryMarker, null);
  assert.equal(markerRepository.reserve.mock.callCount(), 0);
});

test('guest: order token returned (same on retry); access only with it', async () => {
  const { service } = setup();
  const first = await service.submit(GUEST, COMMAND, KEY);
  const retry = await service.submit(GUEST, COMMAND, KEY);
  assert.ok(first.guestToken.length >= 40);
  assert.equal(retry.guestToken, first.guestToken);

  const id = first.order.id;
  assert.equal((await service.getOrder(GUEST, id, first.guestToken)).id, id);
  await assert.rejects(service.getOrder(GUEST, id, undefined), {
    status: 404,
    code: 'ORDER_NOT_FOUND',
  });
  await assert.rejects(service.getOrder(GUEST, id, 'M07'), { status: 404 });
  await assert.rejects(service.getOrder(CUSTOMER, id, undefined), { status: 404 });
  assert.equal((await service.getOrder(EMPLOYEE, id)).id, id);
});

test('account orders: the owner and the staff see it; another account gets 404', async () => {
  const { service } = setup();
  const { order } = await service.submit(CUSTOMER, COMMAND, KEY);
  assert.equal((await service.getOrder(CUSTOMER, order.id)).id, order.id);
  assert.equal((await service.getOrder(EMPLOYEE, order.id)).id, order.id);
  await assert.rejects(service.getOrder(OTHER_CUSTOMER, order.id), { status: 404 });
  await assert.rejects(service.getOrder(GUEST, order.id), { status: 404 });
  await assert.rejects(service.getOrder(EMPLOYEE, '650000000000000000000777'), { status: 404 });
});

test('hashCommand ignores key order', () => {
  assert.equal(
    hashCommand({ a: 1, b: [{ x: 1, y: 2 }] }),
    hashCommand({ b: [{ y: 2, x: 1 }], a: 1 }),
  );
  assert.notEqual(hashCommand({ a: 1 }), hashCommand({ a: 2 }));
});

test('menu: built from the whole orderable catalogue, not from the order loader', async () => {
  const { service, catalogueRepository } = setup();
  const menu = await service.menu();
  assert.equal(catalogueRepository.loadMenuCatalogue.mock.callCount(), 1);
  assert.equal(catalogueRepository.loadCatalogue.mock.callCount(), 0);
  assert.deepEqual(
    menu.pizzas.map((p) => p.productId),
    [I.MARGHERITA, I.PROSCIUTTO],
  );
  assert.equal(menu.pizzas[0].sizes.find((s) => s.sizeId === I.MEDIUM).price, 5.25);
});

test('menu: a catalogue failure is propagated, not hidden as an empty menu', async () => {
  const { service, catalogueRepository } = setup();
  catalogueRepository.loadMenuCatalogue.mock.mockImplementation(async () => {
    throw new Error('db down');
  });
  await assert.rejects(service.menu(), /db down/);
});
