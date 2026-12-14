import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPlanningAlertEmail,
  orderLabel,
} from '../../src/application/preparation-plan/planning-alert-email.js';
import { AlertReason } from '../../src/domain/preparation-plan/planning-alert.domain.js';

const ORDER_ID = '6b20104ec6ce9e26697ba377';

const alert = (overrides = {}) => ({
  waitingOrders: 6,
  oldestOrder: { id: ORDER_ID, deliveryMarker: 'M07', waitingSeconds: 239, ...overrides },
});

test('BCK14: an order is named by its marker, or by the last 6 characters of its id', () => {
  assert.equal(orderLabel({ id: ORDER_ID, deliveryMarker: 'M07' }), 'M07');
  assert.equal(orderLabel({ id: ORDER_ID, deliveryMarker: null }), '7BA377');
});

test('BCK14: the waiting time e-mail gives the order and the full minutes, in both languages', () => {
  const { subject, text } = buildPlanningAlertEmail(AlertReason.WAIT_TIME, alert());

  assert.equal(subject, 'LaPrizza - Encomenda M07 à espera / Order M07 waiting');
  assert.deepEqual(text.split('\n'), [
    'A encomenda M07 está à espera há 3 minutos.',
    'Reveja e ative um plano de preparação na LaPrizza.',
    '',
    '---',
    '',
    'Order M07 has been waiting for 3 minutes.',
    'Review and activate a preparation plan in LaPrizza.',
  ]);
});

test('BCK14: the waiting time e-mail of an order without marker uses its short id', () => {
  const { subject, text } = buildPlanningAlertEmail(
    AlertReason.WAIT_TIME,
    alert({ deliveryMarker: null }),
  );
  assert.match(subject, /7BA377/);
  assert.match(text, /^A encomenda 7BA377 está à espera há 3 minutos\.$/m);
});

test('BCK14: the order count e-mail gives the number of waiting orders', () => {
  const { subject, text } = buildPlanningAlertEmail(AlertReason.ORDER_COUNT, alert());

  assert.equal(subject, 'LaPrizza - 6 encomendas à espera / 6 orders waiting');
  assert.match(text, /^Há 6 encomendas à espera de confirmação do plano\.$/m);
  assert.match(text, /^6 orders are waiting for plan confirmation\.$/m);
});

test('BCK14: every reason of the alert has an e-mail', () => {
  for (const reason of Object.values(AlertReason)) {
    const { subject, text } = buildPlanningAlertEmail(reason, alert());
    assert.ok(subject && text, reason);
  }
});
