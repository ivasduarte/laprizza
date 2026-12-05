import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MARKER_CODES,
  isValidMarker,
  validateDelivery,
} from '../../src/domain/orders/delivery-marker.domain.js';
import { OrderErrorCode, OrderRuleError } from '../../src/domain/orders/order-errors.js';

test('accepts M01 to M99', () => {
  for (const code of ['M01', 'M07', 'M10', 'M99']) assert.equal(isValidMarker(code), true, code);
  assert.equal(MARKER_CODES.length, 99);
  assert.ok(MARKER_CODES.every(isValidMarker));
});

test('rejects M00 and malformed values (no trimming, no case conversion)', () => {
  for (const value of ['M00', 'M100', 'M7', 'm07', ' M07', 'M07 ', 'X07', 'M0A', '', null, 7]) {
    assert.equal(isValidMarker(value), false, String(value));
  }
});

test('table delivery requires a valid marker', () => {
  assert.deepEqual(validateDelivery({ type: 'TABLE', marker: 'M07' }), {
    type: 'TABLE',
    marker: 'M07',
  });
  assert.throws(
    () => validateDelivery({ type: 'TABLE', marker: 'M00' }),
    (err) =>
      err instanceof OrderRuleError &&
      err.code === OrderErrorCode.MARKER_INVALID &&
      err.field === 'delivery.marker',
  );
  assert.throws(() => validateDelivery({ type: 'TABLE' }), { code: OrderErrorCode.MARKER_INVALID });
});

test('non-table delivery has no marker', () => {
  assert.deepEqual(validateDelivery({ type: 'NON_TABLE' }), { type: 'NON_TABLE', marker: null });
  assert.throws(() => validateDelivery({ type: 'NON_TABLE', marker: 'M07' }), {
    code: OrderErrorCode.MARKER_NOT_ALLOWED,
  });
  assert.throws(() => validateDelivery({ type: 'DRONE' }), {
    code: OrderErrorCode.DELIVERY_INVALID,
  });
  assert.throws(() => validateDelivery(undefined), { code: OrderErrorCode.DELIVERY_INVALID });
});
