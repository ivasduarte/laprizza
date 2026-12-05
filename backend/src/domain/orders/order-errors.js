import { DomainError } from '../domain-error.js';

/**
 * Stable codes of the order rules (BCK12). The API returns them as `details[].type` of a
 * VALIDATION_ERROR (or as the error `code` for conflicts) so the SPA translates by code.
 */
export const OrderErrorCode = Object.freeze({
  MARKER_INVALID: 'markerInvalid',
  MARKER_NOT_ALLOWED: 'markerNotAllowed',
  DELIVERY_INVALID: 'deliveryInvalid',
  ITEMS_REQUIRED: 'itemsRequired',
  TOO_MANY_PIZZAS: 'tooManyPizzas',
  QUANTITY_INVALID: 'quantityInvalid',
  ITEM_KIND_INVALID: 'itemKindInvalid',
  ITEM_NOT_PIZZA: 'itemNotPizza',
  PIZZA_UNAVAILABLE: 'pizzaUnavailable',
  SIZE_NOT_ALLOWED: 'sizeNotAllowed',
  SIZE_UNAVAILABLE: 'sizeUnavailable',
  COMPONENTS_INVALID: 'componentsInvalid',
  COMPONENT_SIZE_NOT_CONFIGURED: 'componentSizeNotConfigured',
});

/** A rule violation located in the order command (`field` uses the request path, e.g. items.0.sizeId). */
export class OrderRuleError extends DomainError {
  constructor(message, code, field = '') {
    super(message, code);
    this.name = 'OrderRuleError';
    this.field = field;
  }
}

/** Several rule violations of one order command, reported together. */
export class OrderValidationError extends DomainError {
  /** @param {OrderRuleError[]} violations */
  constructor(violations) {
    super('Invalid order.', 'ORDER_INVALID');
    this.name = 'OrderValidationError';
    this.violations = violations;
  }
}
