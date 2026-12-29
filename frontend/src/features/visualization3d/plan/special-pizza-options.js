import { simulablePizzas } from './special-pizza.js';
import { IngredientRole } from './special-pizza-selection.js';

/**
 * VIS09: what a special pizza can be made of, without React. Everything comes from
 * GET /orders/menu, which only has active pizzas, sizes and components: nothing is fixed here.
 *
 * @typedef {{id: string, name: string, role: string, typeName: string,
 *   allergens: {id: string, name: string}[], sizeIds: string[]}} IngredientOption
 *   sizeIds: the sizes with a component-size configuration.
 * @typedef {{sizes: {id: string, name: string}[], ingredients: IngredientOption[],
 *   pizzas: object[]}} SpecialPizzaOptions
 */

export const OptionsView = Object.freeze({
  LOADING: 'loading',
  FAILED: 'failed',
  EMPTY: 'empty',
  READY: 'ready',
});

const ROLES = Object.values(IngredientRole);

/**
 * Options of the menu, with the ingredients in assembly order. An ingredient is left out when
 * its type has no preparation role (the kitchen cannot prepare it) or it has no configured size.
 * The sizes are the ones of the pizzas, because a simulation needs a size that a pizza offers.
 *
 * @param {object} menu - Answer of GET /orders/menu.
 * @returns {SpecialPizzaOptions}
 */
export function toSpecialPizzaOptions(menu) {
  const pizzas = simulablePizzas(menu);
  const sizeNames = new Map(
    pizzas.flatMap(({ sizes }) => sizes.map((s) => [s.sizeId, s.name]))
  );
  const typeById = new Map(
    (menu?.componentTypes ?? []).map((type) => [type.id, type])
  );
  const ingredients = (menu?.components ?? [])
    .map(({ id, name, typeId, allergens, prices }) => ({
      id,
      name,
      role: typeById.get(typeId)?.preparationRole ?? null,
      typeName: typeById.get(typeId)?.name ?? '',
      allergens: allergens ?? [],
      sizeIds: (prices ?? []).map(({ sizeId }) => sizeId),
    }))
    .filter(({ role, sizeIds }) => ROLES.includes(role) && sizeIds.length > 0)
    .sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role));
  return {
    sizes: [...sizeNames].map(([id, name]) => ({ id, name })),
    ingredients,
    pizzas,
  };
}

/**
 * What the page shows. Without a size or a dough no pizza can be made, so that is "empty".
 * Options that were read stay on screen when a later read fails.
 *
 * @param {{options?: SpecialPizzaOptions, error?: Error|null}} state
 */
export function optionsView({ options, error }) {
  if (!options) return error ? OptionsView.FAILED : OptionsView.LOADING;
  const hasDough = options.ingredients.some(
    ({ role }) => role === IngredientRole.DOUGH
  );
  return hasDough && options.sizes.length > 0
    ? OptionsView.READY
    : OptionsView.EMPTY;
}
