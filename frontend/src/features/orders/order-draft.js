/**
 * WEB08: client-side order draft. Pure functions, no React: the page keeps the draft in state
 * and only clears it after an accepted submission, so a rejected submission keeps the draft.
 * The API stays the authority for validation and prices (BCK12).
 */

/** Same rule as the API (delivery-marker.domain.js): uppercase M + 01..99, no trimming. */
export const MARKER_PATTERN = /^M(0[1-9]|[1-9]\d)$/;
export const MAX_QUANTITY_PER_ITEM = 20;
export const MAX_ITEMS = 20;
export const MAX_PIZZAS_PER_ORDER = 50;

export const DeliveryType = Object.freeze({
  TABLE: 'TABLE',
  NON_TABLE: 'NON_TABLE',
});
export const ItemKind = Object.freeze({
  PREDEFINED: 'PREDEFINED',
  PERSONALIZED: 'PERSONALIZED',
});

/**
 * UUID v4 for the Idempotency-Key, generated once per draft. `crypto.randomUUID` only exists in
 * secure contexts (HTTPS, localhost); `getRandomValues` covers the staging VM served over HTTP.
 */
export function newIdempotencyKey(cryptoApi = globalThis.crypto) {
  if (typeof cryptoApi?.randomUUID === 'function')
    return cryptoApi.randomUUID();
  const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function emptyDraft(newKey = newIdempotencyKey) {
  return {
    key: newKey(),
    delivery: { type: DeliveryType.TABLE, marker: '' },
    items: [],
  };
}

const clampQuantity = (quantity) =>
  Math.min(
    MAX_QUANTITY_PER_ITEM,
    Math.max(1, Math.trunc(Number(quantity)) || 1)
  );

const sameLine = (a, b) =>
  a.kind === b.kind &&
  a.pizzaProductId === b.pizzaProductId &&
  a.sizeId === b.sizeId &&
  [...(a.componentIds ?? [])].sort().join() ===
    [...(b.componentIds ?? [])].sort().join();

/** Adds a line, or raises the quantity of an identical one (capped at the API limit). */
export function addItem(draft, item) {
  const line = {
    kind: item.kind,
    pizzaProductId: item.pizzaProductId,
    sizeId: item.sizeId,
    quantity: clampQuantity(item.quantity),
    ...(item.kind === ItemKind.PERSONALIZED
      ? { componentIds: [...item.componentIds] }
      : {}),
  };
  const index = draft.items.findIndex((existing) => sameLine(existing, line));
  if (index === -1) return { ...draft, items: [...draft.items, line] };
  return updateQuantity(
    draft,
    index,
    draft.items[index].quantity + line.quantity
  );
}

export function updateQuantity(draft, index, quantity) {
  return {
    ...draft,
    items: draft.items.map((line, i) =>
      i === index ? { ...line, quantity: clampQuantity(quantity) } : line
    ),
  };
}

export function removeItem(draft, index) {
  return { ...draft, items: draft.items.filter((_, i) => i !== index) };
}

export function setDelivery(draft, delivery) {
  return { ...draft, delivery: { ...draft.delivery, ...delivery } };
}

export const pizzaCount = (draft) =>
  draft.items.reduce((sum, line) => sum + line.quantity, 0);

/** Body of POST /orders/quote: only the pizzas (the delivery does not change the price). */
export function toQuoteCommand(draft) {
  return {
    items: draft.items.map(
      ({ kind, pizzaProductId, sizeId, quantity, componentIds }) => ({
        kind,
        pizzaProductId,
        sizeId,
        quantity,
        ...(kind === ItemKind.PERSONALIZED ? { componentIds } : {}),
      })
    ),
  };
}

/** Body of POST /orders. The marker is sent exactly as typed: the API rejects malformed values. */
export function toOrderCommand(draft) {
  const delivery =
    draft.delivery.type === DeliveryType.TABLE
      ? { type: DeliveryType.TABLE, marker: draft.delivery.marker }
      : { type: DeliveryType.NON_TABLE };
  return { delivery, ...toQuoteCommand(draft) };
}

/** True when a quote was computed for exactly the pizzas of the draft. */
export const quoteMatches = (quotedCommand, draft) =>
  Boolean(quotedCommand) &&
  JSON.stringify(quotedCommand) === JSON.stringify(toQuoteCommand(draft));

/**
 * Client checks before sending (field -> { type, limit? }), same types the API returns, so
 * client and server errors share the translations.
 */
export function validateDraft(draft) {
  const errors = {};
  if (draft.delivery.type === DeliveryType.TABLE) {
    const marker = draft.delivery.marker ?? '';
    if (marker === '') errors['delivery.marker'] = { type: 'any.required' };
    else if (!MARKER_PATTERN.test(marker))
      errors['delivery.marker'] = { type: 'markerInvalid' };
  }
  if (draft.items.length === 0) errors.items = { type: 'itemsRequired' };
  else if (draft.items.length > MAX_ITEMS)
    errors.items = { type: 'array.max', limit: MAX_ITEMS };
  else if (pizzaCount(draft) > MAX_PIZZAS_PER_ORDER)
    errors.items = { type: 'tooManyPizzas', limit: MAX_PIZZAS_PER_ORDER };
  return errors;
}

const priceForSize = (component, sizeId) =>
  component?.prices?.find((p) => p.sizeId === sizeId)?.price ?? null;

/**
 * Component choice of a personalized pizza against the menu: types outside their min/max and
 * components without a price for the size. Empty arrays = the pizza can be added.
 */
export function componentSelectionProblems(componentIds, sizeId, menu) {
  const byId = new Map(menu.components.map((c) => [c.id, c]));
  const outOfRange = menu.componentTypes
    .map((type) => {
      const count = componentIds.filter(
        (id) => byId.get(id)?.typeId === type.id
      ).length;
      const max = type.maxQuantity ?? null;
      return { type, count, min: type.minQuantity ?? 0, max };
    })
    .filter(
      ({ count, min, max }) => count < min || (max !== null && count > max)
    );
  const unpriced = componentIds
    .map((id) => byId.get(id))
    .filter(
      (component) => !component || priceForSize(component, sizeId) === null
    );
  return {
    outOfRange,
    unpriced,
    valid:
      componentIds.length > 0 &&
      outOfRange.length === 0 &&
      unpriced.length === 0,
  };
}

/** Estimated unit price from the menu (a guide: the quote gives the authoritative price). */
export function estimateUnitPrice(line, menu) {
  const pizza = menu.pizzas.find((p) => p.productId === line.pizzaProductId);
  if (!pizza) return null;
  if (line.kind === ItemKind.PREDEFINED) {
    return pizza.sizes.find((s) => s.sizeId === line.sizeId)?.price ?? null;
  }
  const byId = new Map(menu.components.map((c) => [c.id, c]));
  const prices = line.componentIds.map((id) =>
    priceForSize(byId.get(id), line.sizeId)
  );
  if (prices.includes(null)) return null;
  return Math.round(prices.reduce((sum, p) => sum + p * 100, 0)) / 100;
}

/** Estimated total of the draft (cents-exact); null when any line has no menu price. */
export function estimatedTotal(draft, menu) {
  let cents = 0;
  for (const line of draft.items) {
    const unit = estimateUnitPrice(line, menu);
    if (unit === null) return null;
    cents += Math.round(unit * 100) * line.quantity;
  }
  return cents / 100;
}

/**
 * Field errors of a rejected submission. A marker in use (409) is reported on the marker field,
 * even though conflicts carry no validation details.
 *
 * @param {import('../../shared/api/error-normalizer.js').NormalizedError} error
 */
export function submissionFieldErrors(error) {
  if (error?.code === 'ORDER_MARKER_IN_USE') {
    return { 'delivery.marker': { type: 'markerInUse' } };
  }
  const errors = {};
  for (const { field, type, limit } of error?.fieldErrors ?? []) {
    errors[field] = limit === undefined ? { type } : { type, limit };
  }
  return errors;
}
