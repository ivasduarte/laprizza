import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AlertReason,
  evaluateAlert,
  waitingOrders,
} from '../../src/domain/preparation-plan/planning-alert.domain.js';

const NOW = new Date('2026-12-14T12:10:00.000Z');
const ago = (seconds) => new Date(NOW.getTime() - seconds * 1000);

let nextSeq = 1;
/** An order with one pizza per status: order('o1', 60, 'QUEUED') has the pizza o1-0. */
const order = (id, secondsAgo, ...statuses) => ({
  id,
  confirmedAt: ago(secondsAgo),
  deliveryMarker: 'M07',
  pizzas: statuses.map((status, index) => ({
    id: `${id}-${index}`,
    status,
    acceptanceSeq: nextSeq++,
  })),
});
const ids = (orders) => orders.map(({ id }) => id);

test('BCK14: an order waits while it has queued pizzas that are not in the Active plan', () => {
  const orders = [
    order('all-planned', 50, 'QUEUED', 'QUEUED'),
    order('partly-planned', 40, 'QUEUED', 'QUEUED'),
    order('not-planned', 30, 'QUEUED'),
    order('started', 20, 'IN_PROGRESS', 'COMPLETED'),
  ];

  const waiting = waitingOrders(orders, ['all-planned-0', 'all-planned-1', 'partly-planned-0']);

  assert.deepEqual(ids(waiting), ['partly-planned', 'not-planned']);
  assert.deepEqual(ids(waiting[0].pizzas), ['partly-planned-1']);
  // The given orders do not change.
  assert.equal(orders[1].pizzas.length, 2);
});

test('BCK14: without an Active plan, every order with queued pizzas waits', () => {
  assert.deepEqual(ids(waitingOrders([order('o1', 10, 'QUEUED')])), ['o1']);
  assert.deepEqual(waitingOrders([]), []);
});

test('BCK14: the oldest order comes first; with the same time, the pizza accepted first', () => {
  const newest = order('newest', 10, 'QUEUED');
  const acceptedFirst = order('accepted-first', 60, 'QUEUED', 'QUEUED');
  const acceptedSecond = order('accepted-second', 60, 'QUEUED');

  assert.deepEqual(ids(waitingOrders([newest, acceptedSecond, acceptedFirst])), [
    'accepted-first',
    'accepted-second',
    'newest',
  ]);
});

test('BCK14: the alert is on from 180 seconds of waiting', () => {
  const at = (seconds) => evaluateAlert(waitingOrders([order('o1', seconds, 'QUEUED')]), NOW);

  assert.equal(at(179).active, false);
  assert.equal(at(179).reason, null);
  assert.deepEqual(at(180), {
    active: true,
    reason: AlertReason.WAIT_TIME,
    waitingOrders: 1,
    oldestOrder: {
      id: 'o1',
      deliveryMarker: 'M07',
      confirmedAt: ago(180),
      waitingSeconds: 180,
    },
    minOrders: 5,
    maxWaitSeconds: 180,
  });
});

test('BCK14: the alert is on from 5 waiting orders, counted as orders and not as pizzas', () => {
  const orders = Array.from({ length: 5 }, (_, i) => order(`o${i}`, 10, 'QUEUED', 'QUEUED'));

  assert.equal(evaluateAlert(waitingOrders(orders.slice(0, 4)), NOW).active, false);
  const alert = evaluateAlert(waitingOrders(orders), NOW);
  assert.equal(alert.reason, AlertReason.ORDER_COUNT);
  assert.equal(alert.waitingOrders, 5);
});

test('BCK14: when both conditions are met, the reason is the waiting time', () => {
  const orders = Array.from({ length: 6 }, (_, i) => order(`o${i}`, 200, 'QUEUED'));
  assert.equal(evaluateAlert(waitingOrders(orders), NOW).reason, AlertReason.WAIT_TIME);
});

test('BCK14: without waiting orders the alert is off', () => {
  const alert = evaluateAlert([], NOW);
  assert.equal(alert.active, false);
  assert.equal(alert.waitingOrders, 0);
  assert.equal(alert.oldestOrder, null);
});

test('BCK14: the limits can be changed, and waiting is counted in full seconds from 0', () => {
  const waiting = waitingOrders([order('o1', 30.9, 'QUEUED')]);
  const alert = evaluateAlert(waiting, NOW, { minOrders: 2, maxWaitSeconds: 30 });
  assert.equal(alert.reason, AlertReason.WAIT_TIME);
  assert.equal(alert.oldestOrder.waitingSeconds, 30);
  assert.equal(alert.minOrders, 2);
  assert.equal(alert.maxWaitSeconds, 30);

  // Another clock can be slightly ahead.
  const future = evaluateAlert(waitingOrders([order('o2', -5, 'QUEUED')]), NOW);
  assert.equal(future.oldestOrder.waitingSeconds, 0);
});
