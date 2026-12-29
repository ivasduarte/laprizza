/**
 * VIS09: selection of a special pizza, without React or HTTP. A selection is immutable: every
 * operation returns a new one. It may be incomplete while the user chooses (no size or dough yet);
 * `validateSelection` says what is missing. The API stays the authority (order rules, BCK12).
 *
 * @typedef {{id: string, role: string}} Ingredient - role: one of IngredientRole.
 * @typedef {{pizzaProductId: string|null, sizeId: string|null, dough: string|null,
 *   sauce: string|null, cheese: string|null, toppings: readonly string[]}} Selection
 *   pizzaProductId: the predefined pizza it was pre-filled from.
 * @typedef {{code: string, role?: string, ids?: string[], min?: number, max?: number,
 *   count?: number}} SelectionProblem
 */

/** Same values as PreparationRole in the back end, in assembly order. */
export const IngredientRole = Object.freeze({
  DOUGH: 'DOUGH',
  SAUCE: 'SAUCE',
  CHEESE: 'CHEESE',
  TOPPING: 'TOPPING',
});

/** Limits of the default component types, which the back end does not let anyone change. */
export const CARDINALITY = Object.freeze({
  [IngredientRole.DOUGH]: Object.freeze({ min: 1, max: 1 }),
  [IngredientRole.SAUCE]: Object.freeze({ min: 0, max: 1 }),
  [IngredientRole.CHEESE]: Object.freeze({ min: 0, max: 1 }),
  [IngredientRole.TOPPING]: Object.freeze({ min: 0, max: null }),
});

export const SelectionProblemCode = Object.freeze({
  SIZE_REQUIRED: 'SIZE_REQUIRED',
  TOO_FEW: 'TOO_FEW',
  TOO_MANY: 'TOO_MANY',
  DUPLICATE_INGREDIENT: 'DUPLICATE_INGREDIENT',
  UNKNOWN_INGREDIENT: 'UNKNOWN_INGREDIENT',
});

const ROLES = Object.values(IngredientRole);

const EMPTY_SELECTION = Object.freeze({
  pizzaProductId: null,
  sizeId: null,
  dough: null,
  sauce: null,
  cheese: null,
  toppings: Object.freeze([]),
});

const hasRole = (ingredient) => ROLES.includes(ingredient?.role);

const idsOf = (selection, role) => {
  switch (role) {
    case IngredientRole.DOUGH:
      return selection.dough ? [selection.dough] : [];
    case IngredientRole.SAUCE:
      return selection.sauce ? [selection.sauce] : [];
    case IngredientRole.CHEESE:
      return selection.cheese ? [selection.cheese] : [];
    default:
      return selection.toppings;
  }
};

const withIds = (selection, role, ids) => {
  const [single = null] = ids;
  switch (role) {
    case IngredientRole.DOUGH:
      return Object.freeze({ ...selection, dough: single });
    case IngredientRole.SAUCE:
      return Object.freeze({ ...selection, sauce: single });
    case IngredientRole.CHEESE:
      return Object.freeze({ ...selection, cheese: single });
    default:
      return Object.freeze({ ...selection, toppings: Object.freeze([...ids]) });
  }
};

/** Nothing chosen: the first state, and the result of "Clear selection". */
export const clearSelection = () => EMPTY_SELECTION;

/** Chooses the size, or removes it with null. The ingredients stay. */
export const selectSize = (selection, sizeId) =>
  Object.freeze({ ...selection, sizeId: sizeId || null });

/**
 * One press of an ingredient button: a chosen ingredient is removed. Another dough, sauce or
 * cheese replaces the current one, so a role never goes over its maximum; toppings add up.
 *
 * @param {Selection} selection
 * @param {Ingredient} ingredient
 * @throws {RangeError} without an id or with a role the kitchen cannot prepare.
 */
export function toggleIngredient(selection, ingredient) {
  if (!ingredient?.id || !hasRole(ingredient))
    throw new RangeError(
      `Unsupported ingredient: ${ingredient?.id} (${ingredient?.role})`
    );
  const { id, role } = ingredient;
  const ids = idsOf(selection, role);
  if (ids.includes(id))
    return withIds(
      selection,
      role,
      ids.filter((chosen) => chosen !== id)
    );
  return withIds(
    selection,
    role,
    CARDINALITY[role].max === 1 ? [id] : [...ids, id]
  );
}

/**
 * Selection with the recipe of a predefined pizza. A recipe that breaks the rules is refused as a
 * whole, with every problem: nothing is dropped or replaced in silence. The current size stays
 * when the pizza is offered in it; otherwise the user chooses again.
 *
 * @param {{productId: string, defaultComponentIds: string[], sizes: {sizeId: string}[]}} pizza
 *   A pizza of GET /orders/menu.
 * @param {{findIngredient: (id: string) => Ingredient|undefined, sizeId?: string|null}} options
 * @returns {{ok: true, selection: Selection}|{ok: false, problems: SelectionProblem[]}}
 */
export function prefillSelection(pizza, { findIngredient, sizeId = null }) {
  const recipe = pizza.defaultComponentIds;
  const ids = [...new Set(recipe)];
  const ingredients = ids.map((id) => ({ id, role: findIngredient(id)?.role }));
  const problems = [];

  const duplicates = ids.filter(
    (id) => recipe.indexOf(id) !== recipe.lastIndexOf(id)
  );
  if (duplicates.length > 0)
    problems.push({
      code: SelectionProblemCode.DUPLICATE_INGREDIENT,
      ids: duplicates,
    });
  const unknown = ingredients.filter((ingredient) => !hasRole(ingredient));
  if (unknown.length > 0)
    problems.push({
      code: SelectionProblemCode.UNKNOWN_INGREDIENT,
      ids: unknown.map(({ id }) => id),
    });

  const offered = pizza.sizes.some((size) => size.sizeId === sizeId);
  let selection = Object.freeze({
    ...EMPTY_SELECTION,
    pizzaProductId: pizza.productId,
    sizeId: offered ? sizeId : null,
  });
  for (const role of ROLES) {
    const chosen = ingredients
      .filter((ingredient) => ingredient.role === role)
      .map(({ id }) => id);
    problems.push(...cardinalityProblems(role, chosen));
    selection = withIds(selection, role, chosen);
  }
  return problems.length > 0
    ? { ok: false, problems }
    : { ok: true, selection };
}

function cardinalityProblems(role, ids) {
  const { min, max } = CARDINALITY[role];
  const count = ids.length;
  if (count < min)
    return [{ code: SelectionProblemCode.TOO_FEW, role, min, count }];
  if (max !== null && count > max)
    return [{ code: SelectionProblemCode.TOO_MANY, role, max, count, ids }];
  return [];
}

/**
 * What keeps the selection from being ordered; an empty list means it is valid.
 * @param {Selection} selection
 * @returns {SelectionProblem[]}
 */
export function validateSelection(selection) {
  const problems = ROLES.flatMap((role) =>
    cardinalityProblems(role, idsOf(selection, role))
  );
  return selection.sizeId
    ? problems
    : [{ code: SelectionProblemCode.SIZE_REQUIRED }, ...problems];
}

/** Chosen ingredients in assembly order: the `componentIds` of `toSimulationRequest`. */
export const componentIdsOf = (selection) =>
  ROLES.flatMap((role) => idsOf(selection, role));
