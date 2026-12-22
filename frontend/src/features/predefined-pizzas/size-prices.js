/**
 * ADR-0062: the manager may give a predefined pizza its own menu price for each chosen size.
 * The form keeps the typed text per size; an empty field means "sum of the components".
 */

/** Typed values for the form, from the pizza's `sizePrices` ({ [sizeId]: '10.2' }). */
export function toSizePriceDrafts(pizza) {
  return Object.fromEntries(
    (pizza?.sizePrices ?? []).map((p) => [p.pizzaSizeId, String(p.price)])
  );
}

const parse = (text) => Number(String(text).trim().replace(',', '.'));
const isBlank = (text) => text === undefined || String(text).trim() === '';

/**
 * Client checks of the typed prices of the chosen sizes, as the API descriptors:
 * { [sizeId]: { type } }. The API checks them again.
 */
export function validateSizePriceDrafts(drafts, sizeIds) {
  const errors = {};
  for (const sizeId of sizeIds) {
    const text = drafts[sizeId];
    if (isBlank(text)) continue;
    const value = parse(text);
    if (!Number.isFinite(value)) errors[sizeId] = { type: 'number.base' };
    else if (value < 0) errors[sizeId] = { type: 'number.min', limit: 0 };
    else if (Math.abs(Math.round(value * 100) - value * 100) > 1e-9) {
      errors[sizeId] = { type: 'number.precision', limit: 2 };
    }
  }
  return errors;
}

/** Request body value: the filled prices of the chosen sizes, in the order of the sizes. */
export function toSizePrices(drafts, sizeIds) {
  return sizeIds
    .filter((sizeId) => !isBlank(drafts[sizeId]))
    .map((sizeId) => ({ pizzaSizeId: sizeId, price: parse(drafts[sizeId]) }));
}
