import { simulablePizzas } from './special-pizza.js';
import { IngredientRole } from './special-pizza-selection.js';

/**
 * VIS09: what a special pizza can be made of, without React. Everything comes from
 * GET /orders/menu, which only has active pizzas, sizes and components: nothing is fixed here.
 *
 * @typedef {{id: string, name: string, role: string, typeName: string,
 *   allergens: {id: string, name: string}[], sizeIds: string[],
 *   stockUnits: Record<string, number|null>}} IngredientOption
 *   sizeIds: the sizes with a component-size configuration; stockUnits: the units of each one,
 *   null when not defined.
 * @typedef {{id: string, name: string|null, reason: string}} ExcludedIngredient
 *   reason: one of ExclusionReason; name: null when the back end no longer has it.
 * @typedef {{sizes: {id: string, name: string}[], ingredients: IngredientOption[],
 *   excluded: ExcludedIngredient[], pizzas: object[]}} SpecialPizzaOptions
 */

export const OptionsView = Object.freeze({
  LOADING: 'loading',
  FAILED: 'failed',
  EMPTY: 'empty',
  READY: 'ready',
});

/** Why an ingredient of the menu, or of one of its recipes, is not offered. */
export const ExclusionReason = Object.freeze({
  UNAVAILABLE: 'UNAVAILABLE',
  NO_PREPARATION_ROLE: 'NO_PREPARATION_ROLE',
  NO_SIZE: 'NO_SIZE',
});

const ROLES = Object.values(IngredientRole);

/**
 * Options of the menu, with the ingredients in assembly order. An ingredient is not offered when
 * its type has no preparation role (the kitchen cannot prepare it) or it has no configured size;
 * `excluded` has it with the reason, and also what is unavailable in the recipes.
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
  const components = (menu?.components ?? []).map(
    ({ id, name, typeId, allergens, prices }) => ({
      id,
      name,
      role: typeById.get(typeId)?.preparationRole ?? null,
      typeName: typeById.get(typeId)?.name ?? '',
      allergens: allergens ?? [],
      sizeIds: (prices ?? []).map(({ sizeId }) => sizeId),
      stockUnits: Object.fromEntries(
        (prices ?? []).map(({ sizeId, stockUnits }) => [
          sizeId,
          stockUnits ?? null,
        ])
      ),
    })
  );
  const reasonOf = ({ role, sizeIds }) => {
    if (!ROLES.includes(role)) return ExclusionReason.NO_PREPARATION_ROLE;
    return sizeIds.length > 0 ? null : ExclusionReason.NO_SIZE;
  };
  const excluded = new Map(
    pizzas
      .flatMap(({ unavailableComponents }) => unavailableComponents ?? [])
      .map(({ id, name }) => [
        id,
        { id, name, reason: ExclusionReason.UNAVAILABLE },
      ])
  );
  for (const one of components) {
    const reason = reasonOf(one);
    if (reason) excluded.set(one.id, { id: one.id, name: one.name, reason });
  }
  return {
    sizes: [...sizeNames].map(([id, name]) => ({ id, name })),
    ingredients: components
      .filter(({ id }) => !excluded.has(id))
      .sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role)),
    excluded: [...excluded.values()],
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
