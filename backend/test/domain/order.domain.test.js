import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_PIZZAS_PER_ORDER,
  OrderStatus,
  WorkItemStatus,
  allergensOf,
  buildOrderLines,
  createConfirmedOrder,
  deriveOrderStatus,
  expandWorkItems,
  itemUnitPrice,
  unitPriceOf,
} from '../../src/domain/orders/order.domain.js';
import { OrderErrorCode, OrderValidationError } from '../../src/domain/orders/order-errors.js';
import { IDS as I, buildCatalogue } from './fixtures/order-catalogue.js';

const TABLE = { type: 'TABLE', marker: 'M07' };
const predefined = (pizzaProductId, sizeId, quantity = 1) => ({
  kind: 'PREDEFINED',
  pizzaProductId,
  sizeId,
  quantity,
});
const personalized = (pizzaProductId, sizeId, componentIds, quantity = 1) => ({
  kind: 'PERSONALIZED',
  pizzaProductId,
  sizeId,
  componentIds,
  quantity,
});

function violationsOf(fn) {
  try {
    fn();
  } catch (err) {
    assert.ok(err instanceof OrderValidationError, `unexpected ${err}`);
    return err.violations.map((v) => ({ code: v.code, field: v.field }));
  }
  assert.fail('expected OrderValidationError');
}

test('price = sum of the component size prices (in cents, no float drift)', () => {
  assert.equal(unitPriceOf([{ price: 0.1 }, { price: 0.2 }]), 0.3);
  assert.equal(unitPriceOf([{ price: 3 }, { price: 0.75 }, { price: 1.5 }]), 5.25);
});

test('allergens = union of the components, sorted, without repetitions', () => {
  const gluten = { id: 'g', name: 'Gluten' };
  assert.deepEqual(
    allergensOf([{ allergens: [gluten] }, { allergens: [{ id: 'l', name: 'Lactose' }, gluten] }]),
    [
      { id: 'g', name: 'Gluten' },
      { id: 'l', name: 'Lactose' },
    ],
  );
});

test('predefined pizza: snapshot of recipe, size, component units, price and allergens', () => {
  const lines = buildOrderLines(
    { delivery: TABLE, items: [predefined(I.MARGHERITA, I.MEDIUM, 2)] },
    buildCatalogue(),
  );
  const [item] = lines.items;

  assert.deepEqual(lines.delivery, TABLE);
  assert.equal(item.kind, 'PREDEFINED');
  assert.deepEqual(item.pizza, { productId: I.MARGHERITA, name: 'Margherita' });
  assert.deepEqual(item.size, { id: I.MEDIUM, name: 'Medium' });
  assert.deepEqual(
    item.components.map((c) => [c.name, c.typeName, c.stockUnits, c.price]),
    [
      ['Dough', 'Base Dough', 2, 3],
      ['Tomato sauce', 'Base Sauce', 1, 0.75],
      ['Mozzarella', 'Cheese', 2, 1.5],
    ],
  );
  assert.equal(item.unitPrice, 5.25);
  assert.equal(item.lineTotal, 10.5);
  assert.deepEqual(
    item.allergens.map((a) => a.name),
    ['Gluten', 'Lactose'],
  );
  assert.equal(lines.total, 10.5);
  assert.equal(lines.pizzaCount, 2);
});

test('personalized pizza: keeps the base pizza, uses the chosen components in assembly order', () => {
  const lines = buildOrderLines(
    {
      delivery: TABLE,
      items: [personalized(I.MARGHERITA, I.LARGE, [I.OLIVES, I.MOZZARELLA, I.DOUGH])],
    },
    buildCatalogue(),
  );
  const [item] = lines.items;
  assert.equal(item.pizza.productId, I.MARGHERITA);
  assert.deepEqual(
    item.components.map((c) => c.name),
    ['Dough', 'Mozzarella', 'Olives'],
  );
  assert.equal(item.unitPrice, 6.3); // 4 + 2 + 0.3
  assert.deepEqual(
    item.allergens.map((a) => a.name),
    ['Gluten', 'Lactose'],
  );
});

test('several items: totals and every problem reported at once', () => {
  const lines = buildOrderLines(
    {
      delivery: { type: 'NON_TABLE' },
      items: [predefined(I.MARGHERITA, I.SMALL), predefined(I.PROSCIUTTO, I.MEDIUM, 3)],
    },
    buildCatalogue(),
  );
  assert.equal(lines.total, 3.5 + 3 * 6.75);
  assert.equal(lines.delivery.marker, null);

  const violations = violationsOf(() =>
    buildOrderLines(
      {
        delivery: { type: 'TABLE', marker: 'M00' },
        items: [predefined(I.DRINK, I.MEDIUM), predefined(I.PROSCIUTTO, I.SMALL)],
      },
      buildCatalogue(),
    ),
  );
  assert.deepEqual(violations, [
    { code: OrderErrorCode.MARKER_INVALID, field: 'delivery.marker' },
    { code: OrderErrorCode.ITEM_NOT_PIZZA, field: 'items.0.pizzaProductId' },
    { code: OrderErrorCode.SIZE_NOT_ALLOWED, field: 'items.1.sizeId' },
  ]);
});

test('rejects unavailable pizzas and sizes', () => {
  const catalogue = buildCatalogue();
  assert.deepEqual(
    violationsOf(() =>
      buildOrderLines(
        { delivery: TABLE, items: [predefined(I.INACTIVE_PIZZA, I.MEDIUM)] },
        catalogue,
      ),
    ),
    [{ code: OrderErrorCode.PIZZA_UNAVAILABLE, field: 'items.0.pizzaProductId' }],
  );

  catalogue.sizesById.set(I.LARGE, { id: I.LARGE, name: 'Large', isActive: false });
  assert.deepEqual(
    violationsOf(() =>
      buildOrderLines({ delivery: TABLE, items: [predefined(I.MARGHERITA, I.LARGE)] }, catalogue),
    ),
    [{ code: OrderErrorCode.SIZE_UNAVAILABLE, field: 'items.0.sizeId' }],
  );
});

test('personalized pizza follows the existing component rules', () => {
  const check = (componentIds) =>
    violationsOf(() =>
      buildOrderLines(
        { delivery: TABLE, items: [personalized(I.MARGHERITA, I.MEDIUM, componentIds)] },
        buildCatalogue(),
      ),
    );
  const invalid = [{ code: OrderErrorCode.COMPONENTS_INVALID, field: 'items.0.componentIds' }];

  assert.deepEqual(check([I.SAUCE, I.MOZZARELLA]), invalid); // no dough (min 1)
  assert.deepEqual(check([I.DOUGH, I.DOUGH]), invalid); // repeated
  assert.deepEqual(check([I.DOUGH, I.MARGHERITA]), invalid); // not a pizza component
  assert.deepEqual(check([]), invalid);
  assert.deepEqual(check([I.DOUGH, I.NO_LARGE]), [
    { code: OrderErrorCode.COMPONENT_SIZE_NOT_CONFIGURED, field: 'items.0.componentIds' },
  ]);
});

test('rejects invalid quantities, empty orders and too many pizzas', () => {
  const catalogue = buildCatalogue();
  assert.deepEqual(
    violationsOf(() => buildOrderLines({ delivery: TABLE, items: [] }, catalogue)),
    [{ code: OrderErrorCode.ITEMS_REQUIRED, field: 'items' }],
  );
  assert.deepEqual(
    violationsOf(() =>
      buildOrderLines(
        { delivery: TABLE, items: [predefined(I.MARGHERITA, I.MEDIUM, 0)] },
        catalogue,
      ),
    ),
    [{ code: OrderErrorCode.QUANTITY_INVALID, field: 'items.0.quantity' }],
  );
  const many = Array.from({ length: 3 }, () => predefined(I.MARGHERITA, I.MEDIUM, 20));
  assert.ok(3 * 20 > MAX_PIZZAS_PER_ORDER);
  assert.deepEqual(
    violationsOf(() => buildOrderLines({ delivery: TABLE, items: many }, catalogue)),
    [{ code: OrderErrorCode.TOO_MANY_PIZZAS, field: 'items' }],
  );
});

test('a quote may omit the delivery', () => {
  const lines = buildOrderLines({ items: [predefined(I.MARGHERITA, I.MEDIUM)] }, buildCatalogue(), {
    requireDelivery: false,
  });
  assert.equal(lines.delivery, null);
  assert.equal(lines.total, 5.25);
});

test('quantities expand into separately identifiable work items with consecutive sequences', () => {
  const items = [
    { index: 0, quantity: 2 },
    { index: 1, quantity: 1 },
  ];
  const at = new Date('2026-12-05T12:00:00Z');
  const workItems = expandWorkItems('o1', items, 41, at);
  assert.deepEqual(
    workItems.map((w) => [w.id, w.itemIndex, w.unitIndex, w.acceptanceSeq, w.status]),
    [
      ['o1-1-1', 0, 1, 41, 'QUEUED'],
      ['o1-1-2', 0, 2, 42, 'QUEUED'],
      ['o1-2-1', 1, 1, 43, 'QUEUED'],
    ],
  );
  assert.ok(workItems.every((w) => w.enqueuedAt === at && w.stockDeducted === false));
});

test('createConfirmedOrder: client submission confirms; the order is its own group', () => {
  const lines = buildOrderLines(
    { delivery: TABLE, items: [predefined(I.MARGHERITA, I.MEDIUM, 2)] },
    buildCatalogue(),
  );
  const confirmedAt = new Date('2026-12-05T12:00:00Z');
  const order = createConfirmedOrder({
    id: 'o1',
    owner: { type: 'GUEST' },
    submissionKey: 'k',
    requestHash: 'h',
    lines,
    confirmedAt,
    firstAcceptanceSeq: 1,
  });
  assert.equal(order.status, OrderStatus.CONFIRMED);
  assert.equal(order.confirmedAt, confirmedAt);
  assert.deepEqual(order.deliveryMarker, {
    code: 'M07',
    assignedAt: confirmedAt,
    releasedAt: null,
  });
  assert.deepEqual(order.group, { kind: 'ORDER', id: 'o1' });
  assert.equal(order.workItems.length, 2);
  assert.equal(order.total, 10.5);
});

test('order status is derived from its pizzas: one ready pizza is not a ready order', () => {
  const order = (statuses, status = OrderStatus.CONFIRMED) => ({
    status,
    workItems: statuses.map((s) => ({ status: s })),
  });
  const { QUEUED, IN_PROGRESS, COMPLETED } = WorkItemStatus;
  assert.equal(deriveOrderStatus(order([QUEUED, QUEUED])), OrderStatus.CONFIRMED);
  assert.equal(deriveOrderStatus(order([IN_PROGRESS, QUEUED])), OrderStatus.IN_PREPARATION);
  assert.equal(deriveOrderStatus(order([COMPLETED, QUEUED])), OrderStatus.IN_PREPARATION);
  assert.equal(deriveOrderStatus(order([COMPLETED, COMPLETED])), OrderStatus.READY);
  assert.equal(deriveOrderStatus(order([COMPLETED], OrderStatus.SERVED)), OrderStatus.SERVED);
});

test('predefined pizza with its own size price: the item costs that price (ADR-0062)', () => {
  const catalogue = buildCatalogue();
  const margherita = catalogue.pizzasByProductId.get(I.MARGHERITA);
  catalogue.pizzasByProductId.set(I.MARGHERITA, {
    ...margherita,
    sizePrices: [{ pizzaSizeId: I.MEDIUM, price: 8.9 }],
  });
  const lines = buildOrderLines(
    {
      delivery: TABLE,
      items: [
        predefined(I.MARGHERITA, I.MEDIUM, 2),
        predefined(I.MARGHERITA, I.SMALL),
        personalized(I.MARGHERITA, I.MEDIUM, [I.DOUGH, I.SAUCE, I.MOZZARELLA]),
      ],
    },
    catalogue,
  );
  const [own, fallback, custom] = lines.items;
  assert.equal(own.unitPrice, 8.9);
  assert.equal(own.lineTotal, 17.8);
  // The components keep their own prices in the snapshot.
  assert.deepEqual(
    own.components.map((c) => c.price),
    [3, 0.75, 1.5],
  );
  assert.equal(fallback.unitPrice, 3.5); // no price for Small: sum of the components
  assert.equal(custom.unitPrice, 5.25); // personalized: always the sum
  assert.equal(lines.total, 26.55);
});

test('itemUnitPrice: own price only for PREDEFINED items with a price for the size', () => {
  const pizza = { sizePrices: [{ pizzaSizeId: 'm', price: 9 }] };
  const components = [{ price: 2 }, { price: 1.5 }];
  assert.equal(itemUnitPrice('PREDEFINED', pizza, 'm', components), 9);
  assert.equal(itemUnitPrice('PREDEFINED', pizza, 's', components), 3.5);
  assert.equal(itemUnitPrice('PERSONALIZED', pizza, 'm', components), 3.5);
  assert.equal(itemUnitPrice('PREDEFINED', {}, 'm', components), 3.5);
});
