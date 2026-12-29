import {
  IngredientRole,
  SelectionProblemCode,
  componentIdsOf,
  validateSelection,
} from './special-pizza-selection.js';
import { ExclusionReason } from './special-pizza-options.js';

/**
 * VIS09: Bill of Materials of a special pizza for the chosen size, without React or HTTP. It is
 * either complete or refused with every problem, each with the name of what causes it: a value
 * that is missing is never replaced by a default. The durations are calculated by the AI service.
 *
 * @typedef {import('./special-pizza-options.js').SpecialPizzaOptions} SpecialPizzaOptions
 * @typedef {import('./special-pizza-selection.js').Selection} Selection
 * @typedef {{hasKitchen: boolean, sizeRules: object[]}} KitchenTiming
 * @typedef {{id: string, name: string, role: string, stockUnits: number|null}} BomEntry
 * @typedef {{sizeId: string, sizeName: string, doughUnits: number, entries: BomEntry[]}} Bom
 * @typedef {{code: string, role?: string, name?: string|null, id?: string, names?: string[],
 *   max?: number, sizeName?: string, parameter?: string}} BomProblem
 *   name: null when the back end no longer has the ingredient; `id` identifies it then.
 */

export const BomProblemCode = Object.freeze({
  SIZE_REQUIRED: SelectionProblemCode.SIZE_REQUIRED,
  SIZE_UNAVAILABLE: 'SIZE_UNAVAILABLE',
  TOO_FEW: SelectionProblemCode.TOO_FEW,
  TOO_MANY: SelectionProblemCode.TOO_MANY,
  DUPLICATE_INGREDIENT: SelectionProblemCode.DUPLICATE_INGREDIENT,
  ...ExclusionReason,
  SIZE_NOT_CONFIGURED: 'SIZE_NOT_CONFIGURED',
  DOUGH_UNITS_MISSING: 'DOUGH_UNITS_MISSING',
  TIMING_NOT_READ: 'TIMING_NOT_READ',
  NO_ACTIVE_KITCHEN: 'NO_ACTIVE_KITCHEN',
  TIMING_RULE_MISSING: 'TIMING_RULE_MISSING',
  TIMING_PARAMETER_MISSING: 'TIMING_PARAMETER_MISSING',
});

/** What the AI service needs to calculate the durations of a size (`rule_fields/1`). */
export const TIMING_PARAMETERS = Object.freeze([
  'assemblyRule.doughBaseSeconds',
  'assemblyRule.doughPerUnitSeconds',
  'assemblyRule.sauceBaseSeconds',
  'assemblyRule.saucePerDoughUnitSeconds',
  'assemblyRule.perToppingOrCheeseEntrySeconds',
  'cookingRule.baseDurationSeconds',
  'cookingRule.perDoughUnitSeconds',
  'cookingRule.perToppingEntrySeconds',
]);

/**
 * Timing rules in force: the highest version, the one the back end sends to the AI service.
 * @param {object|null} kitchen - Active kitchen configuration; null when there is none.
 * @returns {KitchenTiming}
 */
export function kitchenTimingOf(kitchen) {
  const [latest] = [...(kitchen?.content?.preparationRuleVersions ?? [])].sort(
    (a, b) => b.version - a.version
  );
  return { hasKitchen: Boolean(kitchen), sizeRules: latest?.sizeRules ?? [] };
}

/** The ingredient as a problem names it. */
function named(options, id) {
  const known = [...options.ingredients, ...options.excluded].find(
    (one) => one.id === id
  );
  return { id, name: known?.name ?? null };
}

const unusable = (options, id) => ({
  code:
    options.excluded.find((one) => one.id === id)?.reason ??
    BomProblemCode.UNAVAILABLE,
  ...named(options, id),
});

/**
 * Problems of a selection or of a refused recipe, one for each ingredient that causes them.
 * @param {SpecialPizzaOptions} options
 * @param {import('./special-pizza-selection.js').SelectionProblem[]} problems
 * @returns {BomProblem[]}
 */
export const nameProblems = (options, problems) =>
  problems.flatMap(({ code, role, ids = [], max }) => {
    if (code === SelectionProblemCode.UNKNOWN_INGREDIENT)
      return ids.map((id) => unusable(options, id));
    if (code === SelectionProblemCode.DUPLICATE_INGREDIENT)
      return ids.map((id) => ({ code, ...named(options, id) }));
    if (code === SelectionProblemCode.TOO_MANY)
      return [
        { code, role, max, names: ids.map((id) => named(options, id).name) },
      ];
    return [role ? { code, role } : { code }];
  });

function timingProblems(timing, size) {
  if (!timing) return [{ code: BomProblemCode.TIMING_NOT_READ }];
  if (!timing.hasKitchen) return [{ code: BomProblemCode.NO_ACTIVE_KITCHEN }];
  if (!size) return [];
  const sizeName = size.name;
  const rule = timing.sizeRules.find(
    ({ pizzaSizeId }) => pizzaSizeId === size.id
  );
  if (!rule) return [{ code: BomProblemCode.TIMING_RULE_MISSING, sizeName }];
  return TIMING_PARAMETERS.filter((parameter) => {
    const [group, key] = parameter.split('.');
    const value = rule[group]?.[key];
    return !Number.isInteger(value) || value < 0;
  }).map((parameter) => ({
    code: BomProblemCode.TIMING_PARAMETER_MISSING,
    parameter,
    sizeName,
  }));
}

/**
 * Resolves the selection for its size, whether it was chosen by hand or started from a pizza of
 * the menu.
 *
 * @param {SpecialPizzaOptions} options
 * @param {Selection} selection
 * @param {KitchenTiming|undefined} timing - undefined while it was not read.
 * @returns {{ok: true, bom: Bom}|{ok: false, problems: BomProblem[]}}
 */
export function resolveBom(options, selection, timing) {
  const problems = nameProblems(options, validateSelection(selection));
  const size = options.sizes.find(({ id }) => id === selection.sizeId);
  if (selection.sizeId && !size)
    problems.push({ code: BomProblemCode.SIZE_UNAVAILABLE });

  const entries = [];
  for (const id of componentIdsOf(selection)) {
    const ingredient = options.ingredients.find((one) => one.id === id);
    if (!ingredient) {
      problems.push(unusable(options, id));
      continue;
    }
    if (!size) continue;
    const { name, role } = ingredient;
    const stockUnits = ingredient.stockUnits[size.id] ?? null;
    if (!ingredient.sizeIds.includes(size.id))
      problems.push({
        code: BomProblemCode.SIZE_NOT_CONFIGURED,
        id,
        name,
        sizeName: size.name,
      });
    else if (role === IngredientRole.DOUGH && !(stockUnits > 0))
      problems.push({
        code: BomProblemCode.DOUGH_UNITS_MISSING,
        id,
        name,
        sizeName: size.name,
      });
    entries.push({ id, name, role, stockUnits });
  }
  problems.push(...timingProblems(timing, size));
  if (problems.length > 0) return { ok: false, problems };
  return {
    ok: true,
    bom: {
      sizeId: size.id,
      sizeName: size.name,
      doughUnits: entries.find(({ role }) => role === IngredientRole.DOUGH)
        .stockUnits,
      entries,
    },
  };
}
