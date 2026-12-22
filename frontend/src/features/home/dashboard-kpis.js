import { stockLevel } from '../stock/stock-level.js';

/**
 * Figures of the staff dashboard (home page), computed from the API lists the user can
 * already read. Pure, so it is tested with `node --test`.
 */

/** Stock alerts: products with nothing left and products at the low level. */
export function stockAlerts(stocks) {
  const result = { out: 0, low: 0 };
  for (const stock of Array.isArray(stocks) ? stocks : []) {
    const level = stockLevel(stock?.quantity);
    if (level) result[level] += 1;
  }
  return result;
}

/** Accounts: total, active and still waiting for activation. */
export function userCounts(users) {
  const list = Array.isArray(users) ? users : [];
  return {
    total: list.length,
    active: list.filter((user) => user?.isActive === true).length,
    pending: list.filter((user) => user?.pendingActivation === true).length,
  };
}

/** Menu items: products on sale, and how many categories they are in. */
export function menuCounts(items) {
  const list = Array.isArray(items) ? items : [];
  const categories = new Set(
    list.map((item) => item?.category?.id).filter(Boolean)
  );
  return { items: list.length, categories: categories.size };
}

/**
 * Which cards the user may see, in display order. Each one needs the permission of the
 * page it links to, so the dashboard never shows a figure the user could not open.
 */
export const KPI_CARDS = Object.freeze([
  { id: 'stock', permission: 'stock:read', path: '/stock' },
  {
    id: 'kitchen',
    permission: 'kitchen:read',
    path: '/kitchen-configurations',
  },
  { id: 'menu', permission: 'catalogue:read', path: '/catalogue' },
  { id: 'users', permission: 'users:read', path: '/users' },
]);

export const visibleKpis = (can) =>
  KPI_CARDS.filter((card) => can(card.permission));
