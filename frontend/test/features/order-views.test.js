import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  QUEUE_STATUSES,
  orderListQuery,
  pizzaStatusCounts,
  queueStatusParam,
  sortBySubmission,
} from '../../src/features/orders/order-views.js';

describe('Order views (WEB08)', () => {
  it('builds the GET /orders query only from valid filters', () => {
    assert.deepEqual(orderListQuery({ status: 'CONFIRMED', marker: 'M07' }), {
      params: { status: 'CONFIRMED', marker: 'M07' },
      errors: {},
    });
    assert.deepEqual(orderListQuery({}), { params: {}, errors: {} });
    const invalid = orderListQuery({ status: 'DONE', marker: 'm07' });
    assert.deepEqual(invalid.params, {});
    assert.deepEqual(invalid.errors, {
      status: { type: 'any.only' },
      marker: { type: 'markerInvalid' },
    });
  });

  it('sends known queue states in a stable order, QUEUED by default', () => {
    assert.equal(
      queueStatusParam(['IN_PROGRESS', 'QUEUED']),
      'QUEUED,IN_PROGRESS'
    );
    assert.equal(queueStatusParam(['IN_PROGRESS']), 'IN_PROGRESS');
    assert.equal(queueStatusParam([]), QUEUE_STATUSES[0]);
    assert.equal(queueStatusParam(['COMPLETED']), 'QUEUED');
  });

  it('counts pizzas by state (an order is not ready because one pizza is)', () => {
    const order = {
      pizzas: [
        { status: 'COMPLETED' },
        { status: 'QUEUED' },
        { status: 'QUEUED' },
      ],
    };
    assert.deepEqual(pizzaStatusCounts(order), { COMPLETED: 1, QUEUED: 2 });
    assert.deepEqual(pizzaStatusCounts({}), {});
  });

  it('sorts by the recorded submission time, most recent first', () => {
    const sorted = sortBySubmission([
      { id: 'a', submission: { submittedAt: '2026-12-09T10:00:00Z' } },
      { id: 'b', submission: { submittedAt: '2026-12-09T11:00:00Z' } },
      { id: 'c' },
    ]);
    assert.deepEqual(
      sorted.map((o) => o.id),
      ['b', 'a', 'c']
    );
  });
});
