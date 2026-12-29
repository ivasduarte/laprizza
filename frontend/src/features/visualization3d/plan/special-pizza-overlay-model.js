import { selectionAllergens } from '../../orders/pizza-builder-model.js';
import {
  CARDINALITY,
  IngredientRole,
  componentIdsOf,
} from './special-pizza-selection.js';

/**
 * VIS09: what the overlay shows of the options (S2) and of the selection (S1), without React.
 *
 * @typedef {import('./special-pizza-options.js').SpecialPizzaOptions} SpecialPizzaOptions
 * @typedef {import('./special-pizza-options.js').IngredientOption} IngredientOption
 * @typedef {import('./special-pizza-selection.js').Selection} Selection
 */

/**
 * One group of buttons per component type, in assembly order. An ingredient without a
 * configuration for the chosen size cannot be added, but it can still be removed.
 *
 * @param {SpecialPizzaOptions} options
 * @param {Selection} selection
 * @returns {{role: string, typeName: string, min: number, max: number|null,
 *   items: {ingredient: IngredientOption, isSelected: boolean, fitsSize: boolean,
 *   isDisabled: boolean}[]}[]}
 */
export function ingredientGroups(options, selection) {
  const chosen = new Set(componentIdsOf(selection));
  return Object.values(IngredientRole)
    .map((role) => {
      const ingredients = options.ingredients.filter(
        (ingredient) => ingredient.role === role
      );
      return {
        role,
        typeName: ingredients[0]?.typeName ?? '',
        ...CARDINALITY[role],
        items: ingredients.map((ingredient) => {
          const isSelected = chosen.has(ingredient.id);
          const fitsSize =
            !selection.sizeId || ingredient.sizeIds.includes(selection.sizeId);
          return {
            ingredient,
            isSelected,
            fitsSize,
            isDisabled: !fitsSize && !isSelected,
          };
        }),
      };
    })
    .filter(({ items }) => items.length > 0);
}

/**
 * Summary and allergens of the current selection. `missing` counts the chosen ingredients that
 * are no longer in the options, so that they are never left out in silence.
 *
 * @param {SpecialPizzaOptions} options
 * @param {Selection} selection
 * @returns {{sizeName: string|null, ingredients: IngredientOption[],
 *   allergens: {id: string, name: string}[], missing: number, isEmpty: boolean}}
 */
export function selectionSummary(options, selection) {
  const ids = componentIdsOf(selection);
  const byId = new Map(options.ingredients.map((one) => [one.id, one]));
  const ingredients = ids.map((id) => byId.get(id)).filter(Boolean);
  return {
    sizeName:
      options.sizes.find(({ id }) => id === selection.sizeId)?.name ?? null,
    ingredients,
    allergens: selectionAllergens(ids, { components: options.ingredients }),
    missing: ids.length - ingredients.length,
    isEmpty: ids.length === 0 && !selection.sizeId,
  };
}
