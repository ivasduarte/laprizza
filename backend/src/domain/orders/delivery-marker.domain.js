import { OrderErrorCode, OrderRuleError } from './order-errors.js';

/**
 * BCK12: table delivery marker. Uppercase "M" followed by two digits 01–99 (M01–M99).
 * No trimming and no case conversion: "m07", " M07", "M7", "M00" and "M100" are rejected.
 * The marker only says where to deliver an order; it is not a table id nor an access credential.
 */
export const MARKER_PATTERN = /^M(0[1-9]|[1-9]\d)$/;

export const MARKER_CODES = Object.freeze(
  Array.from({ length: 99 }, (_, i) => `M${String(i + 1).padStart(2, '0')}`),
);

export function isValidMarker(value) {
  return typeof value === 'string' && MARKER_PATTERN.test(value);
}

export function validateMarker(value, field = 'delivery.marker') {
  if (!isValidMarker(value)) {
    throw new OrderRuleError(
      'Invalid delivery marker: use an uppercase M followed by 01 to 99 (e.g. M07).',
      OrderErrorCode.MARKER_INVALID,
      field,
    );
  }
  return value;
}

export const DeliveryType = Object.freeze({ TABLE: 'TABLE', NON_TABLE: 'NON_TABLE' });

/**
 * Table delivery requires a marker; any other delivery must not carry one.
 * @returns {{type: 'TABLE'|'NON_TABLE', marker: string|null}}
 */
export function validateDelivery(delivery) {
  const type = delivery?.type;
  if (type === DeliveryType.TABLE) {
    return { type, marker: validateMarker(delivery.marker) };
  }
  if (type === DeliveryType.NON_TABLE) {
    if (delivery.marker !== undefined && delivery.marker !== null) {
      throw new OrderRuleError(
        'Only table delivery orders have a delivery marker.',
        OrderErrorCode.MARKER_NOT_ALLOWED,
        'delivery.marker',
      );
    }
    return { type, marker: null };
  }
  throw new OrderRuleError(
    'Delivery type must be TABLE or NON_TABLE.',
    OrderErrorCode.DELIVERY_INVALID,
    'delivery.type',
  );
}
