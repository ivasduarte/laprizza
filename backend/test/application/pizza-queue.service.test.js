import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createPizzaQueueService } from '../../src/application/orders/pizza-queue.service.js';
import { PreparationRole } from '../../src/domain/pizza-component-type/pizza-component-types.domain.js';

const component = (typeId) => ({
  id: `c-${typeId}`,
  name: 'x',
  typeId,
  typeName: 'T',
  assemblyOrder: 1,
  stockUnits: 1,
  price: 1,
});
const row = (components) => ({
  _id: 'o1',
  confirmedAt: new Date('2026-12-10T10:00:00Z'),
  deliveryType: 'TABLE',
  deliveryMarker: { code: 'M07' },
  group: { kind: 'ORDER', id: 'g1' },
  workItem: {
    id: 'w1',
    acceptanceSeq: 1,
    enqueuedAt: new Date(),
    status: 'QUEUED',
    itemIndex: 0,
    unitIndex: 0,
  },
  item: { kind: 'PREDEFINED', pizza: {}, size: {}, allergens: [], components },
});
const type = (id, systemKey) => ({ _id: id, systemKey });

function build(rows, types, { truncated = false } = {}) {
  const orderRepository = {
    listWorkItems: mock.fn(async () => rows),
    listWorkItemsOfPendingOrders: mock.fn(async () => ({ rows, truncated, maxOrders: 200 })),
  };
  const pizzaComponentTypeRepository = { findByIds: mock.fn(async () => types) };
  return {
    service: createPizzaQueueService({ orderRepository, pizzaComponentTypeRepository }),
    orderRepository,
    pizzaComponentTypeRepository,
  };
}

describe('pizza queue: component roles (AI07)', () => {
  it('maps system types to preparation roles', async () => {
    const types = [
      type('t1', 'BASE_DOUGH'),
      type('t2', 'BASE_SAUCE'),
      type('t3', 'CHEESE'),
      type('t4', 'TOPPING'),
    ];
    const { service } = build([row(['t1', 't2', 't3', 't4', 't4'].map(component))], types);
    const [item] = await service.list();
    assert.deepEqual(
      item.item.components.map((c) => c.role),
      [
        PreparationRole.DOUGH,
        PreparationRole.SAUCE,
        PreparationRole.CHEESE,
        PreparationRole.TOPPING,
        PreparationRole.TOPPING,
      ],
    );
  });

  it('gives null to custom types and never defaults the role', async () => {
    const { service } = build([row([component('t9')])], [type('t9', undefined)]);
    const [item] = await service.list();
    assert.equal(item.item.components[0].role, null);
  });

  it('gives null when the type no longer exists', async () => {
    const { service } = build([row([component('gone')])], []);
    const [item] = await service.list();
    assert.equal(item.item.components[0].role, null);
  });

  it('looks the types up once, without duplicates', async () => {
    const { service, pizzaComponentTypeRepository } = build(
      [row(['t4', 't4'].map(component))],
      [type('t4', 'TOPPING')],
    );
    await service.list();
    assert.equal(pizzaComponentTypeRepository.findByIds.mock.callCount(), 1);
    assert.deepEqual(pizzaComponentTypeRepository.findByIds.mock.calls[0].arguments[0], ['t4']);
  });

  it('keeps the feed free of prices', async () => {
    const { service } = build([row([component('t1')])], [type('t1', 'BASE_DOUGH')]);
    const [item] = await service.list();
    assert.equal('price' in item.item.components[0], false);
  });
});

describe('pizza queue: pending orders for planning (AI07)', () => {
  it('returns the rows of the pending orders as feed items, with roles and the truncation flag', async () => {
    const started = {
      ...row([component('t1')]),
      workItem: { ...row([]).workItem, id: 'w0', status: 'COMPLETED' },
    };
    const { service, orderRepository } = build(
      [started, row([component('t1')])],
      [type('t1', 'BASE_DOUGH')],
      { truncated: true },
    );
    const { items, truncated, maxOrders } = await service.listPendingOrders();
    assert.equal(orderRepository.listWorkItemsOfPendingOrders.mock.callCount(), 1);
    assert.equal(orderRepository.listWorkItems.mock.callCount(), 0);
    assert.deepEqual(
      items.map((i) => [i.workItemId, i.status]),
      [
        ['w0', 'COMPLETED'],
        ['w1', 'QUEUED'],
      ],
    );
    assert.equal(items[0].item.components[0].role, PreparationRole.DOUGH);
    assert.equal(truncated, true);
    assert.equal(maxOrders, 200);
  });

  it('is an empty list when no order is pending', async () => {
    const { service, pizzaComponentTypeRepository } = build([], []);
    assert.deepEqual(await service.listPendingOrders(), {
      items: [],
      truncated: false,
      maxOrders: 200,
    });
    assert.deepEqual(pizzaComponentTypeRepository.findByIds.mock.calls[0].arguments[0], []);
  });
});

describe('pizza queue: marker assignment (WEB11)', () => {
  it('shows the marker assignment of a table order, still assigned while not released', async () => {
    const assignedAt = new Date('2026-12-10T10:00:00Z');
    const r = { ...row([]), deliveryMarker: { code: 'M07', assignedAt, releasedAt: null } };
    const { service } = build([r], []);
    const [item] = await service.list();
    assert.equal(item.order.deliveryMarker, 'M07');
    assert.deepEqual(item.order.markerAssignment, { code: 'M07', assignedAt, releasedAt: null });
  });

  it('is null for an order without a marker', async () => {
    const r = { ...row([]), deliveryType: 'NON_TABLE', deliveryMarker: null };
    const { service } = build([r], []);
    const [item] = await service.list();
    assert.equal(item.order.deliveryMarker, null);
    assert.equal(item.order.markerAssignment, null);
  });
});
