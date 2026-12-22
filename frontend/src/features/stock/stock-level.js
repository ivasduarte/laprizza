/** Quantities (abstract units) at or below which a product is flagged as low stock. */
export const LOW_STOCK_MAX = 1;

/** 'out' (nothing left), 'low' (at or below LOW_STOCK_MAX) or null. */
export function stockLevel(quantity) {
  const value = Number(quantity);
  if (!Number.isFinite(value)) return null;
  if (value <= 0) return 'out';
  if (value <= LOW_STOCK_MAX) return 'low';
  return null;
}
