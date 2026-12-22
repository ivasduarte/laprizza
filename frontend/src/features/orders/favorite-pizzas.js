import { componentSelectionProblems } from './order-draft.js';

/**
 * Favourite custom pizzas of a signed-in customer, kept in this browser (localStorage), per
 * account. They are a shortcut to rebuild an order line: when added, the line goes through the
 * normal quote and submission, so the API still validates components and prices.
 */

export const FAVORITES_STORAGE_KEY = 'laprizza.favoritePizzas';
export const MAX_FAVORITES = 12;

const readAll = (storage) => {
  try {
    const parsed = JSON.parse(storage?.getItem(FAVORITES_STORAGE_KEY) ?? '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
};

const isFavorite = (value) =>
  value &&
  typeof value.id === 'string' &&
  typeof value.pizzaProductId === 'string' &&
  typeof value.sizeId === 'string' &&
  Array.isArray(value.componentIds) &&
  value.componentIds.every((id) => typeof id === 'string');

export function createFavoriteStore(
  storage = globalThis.localStorage,
  newId = () =>
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
) {
  const listeners = new Set();
  const notify = () => listeners.forEach((listener) => listener());
  const write = (all) => {
    try {
      storage?.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(all));
    } catch {
      // Storage full or blocked: favourites are a convenience, the order still works.
    }
    notify();
  };

  const list = (owner) => {
    if (!owner) return [];
    const entries = readAll(storage)[owner];
    return Array.isArray(entries) ? entries.filter(isFavorite) : [];
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    list,
    /** Saves a pizza (newest first); an identical one is not saved twice. Returns the list. */
    save(owner, { name, pizzaProductId, sizeId, componentIds }) {
      if (!owner) return [];
      const all = readAll(storage);
      const current = list(owner);
      const key = [...componentIds].sort().join();
      const duplicate = current.find(
        (fav) =>
          fav.pizzaProductId === pizzaProductId &&
          fav.sizeId === sizeId &&
          [...fav.componentIds].sort().join() === key
      );
      if (duplicate) return current;
      const next = [
        {
          id: newId(),
          name: String(name ?? '').slice(0, 60),
          pizzaProductId,
          sizeId,
          componentIds: [...componentIds],
        },
        ...current,
      ].slice(0, MAX_FAVORITES);
      write({ ...all, [owner]: next });
      return next;
    },
    remove(owner, id) {
      if (!owner) return [];
      const all = readAll(storage);
      const next = list(owner).filter((fav) => fav.id !== id);
      write({ ...all, [owner]: next });
      return next;
    },
  };
}

export const favoritePizzas = createFavoriteStore();

/** A favourite can still be ordered when its pizza, size and components are on today's menu. */
export function favoriteIsAvailable(favorite, menu) {
  const pizza = menu?.pizzas?.find(
    (p) => p.productId === favorite.pizzaProductId
  );
  if (!pizza || !pizza.sizes?.some((size) => size.sizeId === favorite.sizeId))
    return false;
  return componentSelectionProblems(
    favorite.componentIds,
    favorite.sizeId,
    menu
  ).valid;
}
