import {
  kindOf,
  normalizeDetails,
} from '../../../shared/api/error-normalizer.js';

/**
 * WEB11: rules of the "Preparation plan" tab, without React. The back end owns every value: here
 * the form is checked with its limits and its answers are arranged to be shown. Nothing about
 * durations, feasibility or the plan is calculated in the browser.
 */

/**
 * Planning methods the back end accepts (`generationAlgorithmSchema`) and their parameters. A new
 * method only needs an entry here and its texts (`ai.prep.algorithms.<name>`).
 */
const TIME_LIMIT = Object.freeze({
  name: 'timeLimitSeconds',
  min: 1,
  max: 30,
  defaultValue: 10,
});
const INSERTION_BUDGET = Object.freeze([
  TIME_LIMIT,
  Object.freeze({
    name: 'maxEvaluations',
    min: 1,
    max: 1_000_000,
    defaultValue: 20_000,
  }),
]);
export const ALGORITHMS = Object.freeze([
  Object.freeze({ name: 'baseline', parameters: Object.freeze([]) }),
  Object.freeze({
    name: 'exhaustive',
    parameters: Object.freeze([TIME_LIMIT]),
  }),
  Object.freeze({ name: 'constructive', parameters: Object.freeze([]) }),
  Object.freeze({
    name: 'insertion-local-search',
    parameters: INSERTION_BUDGET,
  }),
  Object.freeze({ name: 'best-of-both', parameters: INSERTION_BUDGET }),
]);
export const algorithmOf = (name) =>
  ALGORITHMS.find((algorithm) => algorithm.name === name) ?? null;

/** Horizon in the form, in minutes (60 s to 4 h in the back end). */
export const HORIZON_MINUTES = Object.freeze({
  min: 1,
  max: 240,
  defaultValue: 30,
});

export const initialValues = () => ({
  algorithm: ALGORITHMS[0].name,
  horizonMinutes: String(HORIZON_MINUTES.defaultValue),
  ...Object.fromEntries(
    ALGORITHMS.flatMap(({ parameters }) =>
      parameters.map(({ name, defaultValue }) => [name, String(defaultValue)])
    )
  ),
});

/** Error of a whole number between two limits, or null. */
export function integerError(text, { min, max }) {
  if (String(text ?? '').trim() === '') return { type: 'any.required' };
  const value = Number(text);
  if (!Number.isFinite(value)) return { type: 'number.base' };
  if (!Number.isInteger(value)) return { type: 'number.integer' };
  if (value < min) return { type: 'number.min', limit: min };
  if (value > max) return { type: 'number.max', limit: max };
  return null;
}

/** Same limits as the back end; returns field -> { type, limit? } for FieldError. */
export function validateGeneration(values) {
  const algorithm = algorithmOf(values.algorithm);
  const errors = {
    algorithm: algorithm ? null : { type: 'any.only' },
    horizonMinutes: integerError(values.horizonMinutes, HORIZON_MINUTES),
  };
  for (const parameter of algorithm?.parameters ?? []) {
    errors[parameter.name] = integerError(values[parameter.name], parameter);
  }
  return Object.fromEntries(
    Object.entries(errors).filter(([, error]) => error !== null)
  );
}

/** Body of POST /preparation-plans: only the parameters of the chosen method are sent. */
export function toGenerationRequest(values) {
  const { name, parameters } = algorithmOf(values.algorithm);
  return {
    algorithm: {
      name,
      parameters: Object.fromEntries(
        parameters.map((parameter) => [
          parameter.name,
          Number(values[parameter.name]),
        ])
      ),
    },
    horizonSeconds: Number(values.horizonMinutes) * 60,
  };
}

const MIN_TIMEOUT_MS = 30_000;
/** The back end waits for the search limit plus 10 s; the browser waits 10 s more than that. */
const SEARCH_MARGIN_MS = 20_000;

/** Browser timeout of a generation: never shorter than the back end's own wait. */
export function generationTimeoutMs({ algorithm }) {
  const limit = algorithm.parameters.timeLimitSeconds ?? 0;
  return Math.max(MIN_TIMEOUT_MS, limit * 1000 + SEARCH_MARGIN_MS);
}

/**
 * Idempotency-Key of a generation. Repeating the same request after a failure (for example a
 * timeout whose outcome is unknown) reuses the key, so the back end returns the plan it may have
 * already created. Another request gets another key.
 * @param {{key: string, signature: string}|null} previous - Attempt that did not succeed.
 */
export function attemptFor(previous, body, newKey) {
  const signature = JSON.stringify(body);
  return previous?.signature === signature
    ? previous
    : { key: newKey(), signature };
}

const FORM_FIELDS = Object.freeze({
  horizonSeconds: 'horizonMinutes',
  'algorithm.name': 'algorithm',
  'algorithm.parameters.timeLimitSeconds': 'timeLimitSeconds',
  'algorithm.parameters.maxEvaluations': 'maxEvaluations',
});

/** Codes that mean "there is nothing to plan now", explained with their own text. */
const NOTHING_TO_PLAN = new Set([
  'NO_PENDING_PIZZAS',
  'NO_PLANNABLE_PIZZAS',
  'KITCHEN_CONFIGURATION_NOT_ACTIVE',
]);

const leavesOf = (value) => {
  if (Array.isArray(value)) return value.flatMap(leavesOf);
  if (value && typeof value === 'object') {
    return [value.code, ...leavesOf(value.arguments ?? [])].filter(Boolean);
  }
  return value === null || value === undefined ? [] : [String(value)];
};

/**
 * What a failed generation means for the Manager.
 * @returns {{state: 'invalidInput'|'nothingToPlan'|'invalidData'|'searchBudget'|'unavailable'|
 *   'outcomeUnknown'|'keyReused'|'forbidden'|'unauthenticated'|'unknown', code: string|null,
 *   fieldErrors: object, leftOut: object[], problems: {code: string, subjects: string[]}[],
 *   retryAfterSeconds: number|null}}
 */
export function classifyGenerationError(error) {
  const code = typeof error?.code === 'string' ? error.code : null;
  const base = {
    code,
    fieldErrors: {},
    leftOut: [],
    problems: [],
    retryAfterSeconds: error?.retryAfterSeconds ?? null,
  };
  const kind = kindOf(error);

  if (error?.outcomeUnknown) return { ...base, state: 'outcomeUnknown' };
  if (NOTHING_TO_PLAN.has(code)) {
    return {
      ...base,
      state: 'nothingToPlan',
      leftOut: error.details?.leftOut ?? [],
    };
  }
  if (code === 'IDEMPOTENCY_KEY_REUSED') return { ...base, state: 'keyReused' };
  if (code === 'AI_SEARCH_BUDGET_EXHAUSTED') {
    return { ...base, state: 'searchBudget' };
  }
  if (error?.status === 422) {
    const problems = Array.isArray(error.details?.problems)
      ? error.details.problems
      : [];
    return {
      ...base,
      state: 'invalidData',
      problems: problems.map((problem) => ({
        code: problem?.code ?? String(problem),
        subjects: leavesOf(problem?.arguments ?? []),
      })),
    };
  }
  if (error?.status === 400) {
    const { fieldErrors } = normalizeDetails(error.details);
    return {
      ...base,
      state: 'invalidInput',
      fieldErrors: Object.fromEntries(
        fieldErrors.map(({ field, ...rest }) => [
          FORM_FIELDS[field] ?? field,
          rest,
        ])
      ),
    };
  }
  if (['network', 'timeout', 'server', 'rateLimited'].includes(kind)) {
    return { ...base, state: 'unavailable' };
  }
  if (kind === 'forbidden' || kind === 'unauthenticated') {
    return { ...base, state: kind };
  }
  return { ...base, state: 'unknown' };
}

const unitsOf = (components, role) =>
  components
    .filter((component) => component.role === role)
    .reduce((sum, component) => sum + (component.stockUnits ?? 0), 0);

/**
 * The waiting pizzas by order group, as the planner sees them (complete orders, never merged by
 * marker), in acceptance order.
 * @param {object[]} rows - GET /pizza-queue (QUEUED).
 * @param {object[]} missing - `items` of GET /preparation-plans/missing-work: says which orders
 *   cannot be planned now and why. A pizza of the Active plan is not in that list.
 */
export function queueGroups(rows = [], missing = []) {
  const missingById = new Map(missing.map((item) => [item.workItemId, item]));
  const groups = new Map();
  for (const row of [...rows].sort(
    (a, b) => a.acceptanceSeq - b.acceptanceSeq
  )) {
    const id = String(row.group.id);
    if (!groups.has(id)) {
      groups.set(id, {
        id,
        orderId: row.order.id,
        deliveryMarker: row.order.deliveryMarker ?? null,
        confirmedAt: row.order.confirmedAt,
        blocked: null,
        inActivePlan: true,
        pizzas: [],
      });
    }
    const group = groups.get(id);
    const missingItem = missingById.get(row.workItemId);
    if (missingItem) group.inActivePlan = false;
    group.blocked ??= missingItem?.blocked ?? null;
    const components = row.item.components ?? [];
    group.pizzas.push({
      id: row.workItemId,
      name: row.item.pizza?.name,
      size: row.item.size?.name,
      releaseAt: row.enqueuedAt,
      doughUnits: unitsOf(components, 'DOUGH'),
      components: components.map(({ id: componentId, name, role }) => ({
        id: componentId,
        name,
        role,
      })),
    });
  }
  return [...groups.values()];
}

/** Availability changes that still matter: an interval that ended is history. */
export function currentOverrides(overrides = [], now = Date.now()) {
  return overrides.filter(
    ({ endAt }) => !endAt || new Date(endAt).getTime() > now
  );
}

/** True when the kitchen shown before generating is not the one the plan was calculated with. */
export function kitchenChanged(plan, kitchen) {
  if (!plan?.inputVersions || !kitchen) return false;
  return (
    plan.inputVersions.kitchenConfigurationId !== kitchen.id ||
    plan.inputVersions.resourceConfigVersion !== kitchen.resourceConfigVersion
  );
}
