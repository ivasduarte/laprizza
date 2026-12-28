/**
 * BCK17: rules to record the progress of a started pizza, without React or requests. Used by the
 * pizza queue and by the operational mode of the 3D page.
 */

/** What the staff can confirm next, in this order. The start of a pizza is in the pizza queue. */
export const Transition = Object.freeze({
  END_ASSEMBLY: 'endAssembly',
  START_COOKING: 'startCooking',
  END_COOKING: 'endCooking',
  COMPLETE: 'complete', // BCK18: pizza-ready
});

/** The two activities of an execution. */
export function activitiesOf(execution) {
  const activity = (stage) =>
    execution?.activities?.find((item) => item.stage === stage) ?? null;
  return { assembly: activity('ASSEMBLY'), cooking: activity('COOKING') };
}

/** @returns {string|null} The next Transition of a started pizza, or null when it is completed. */
export function nextTransition(execution) {
  const { assembly, cooking } = activitiesOf(execution);
  if (assembly?.status === 'IN_PROGRESS') return Transition.END_ASSEMBLY;
  if (cooking?.status === 'PLANNED') return Transition.START_COOKING;
  if (cooking?.status === 'IN_PROGRESS') return Transition.END_COOKING;
  if (cooking && !execution.completedAt) return Transition.COMPLETE;
  return null;
}

/** Planned oven slot of a pizza in the Active plan, or null when the plan does not have it. */
export function plannedCooking(plan, workItemId) {
  const cooking = plan?.result?.activities?.find(
    ({ pizzaId }) => pizzaId === workItemId
  )?.cooking;
  return cooking ? { ovenId: cooking.ovenId, slot: cooking.slot } : null;
}

export const isSameSlot = (a, b) =>
  Boolean(a && b) && a.ovenId === b.ovenId && a.slot === b.slot;

/** Every oven slot of a kitchen configuration. Whether one can be used is decided by the API. */
export function ovenSlots(kitchen) {
  return (kitchen?.content?.operationalResources ?? [])
    .filter(({ type }) => type === 'OVEN')
    .flatMap(({ id, capacity }) =>
      Array.from({ length: capacity }, (_, index) => ({
        ovenId: id,
        slot: index + 1,
      }))
    );
}

const MINUTE_SECONDS = 60;

/** @returns {{kind: 'late'|'early'|'onTime', minutes: number}} Whole minutes; positive is late. */
export function delayOf(seconds) {
  const minutes = Math.floor(Math.abs(seconds) / MINUTE_SECONDS);
  if (minutes === 0) return { kind: 'onTime', minutes };
  return { kind: seconds > 0 ? 'late' : 'early', minutes };
}

/**
 * The API compares an assembly with the plan only when it ends: until then its start is compared
 * here, with the same plan version.
 */
function assemblyStartDelay(execution, assembly, plan) {
  const planned = plan?.result?.activities?.find(
    ({ pizzaId }) => pizzaId === execution.workItemId
  )?.assembly;
  if (!planned || plan.planVersion !== assembly.planVersion) return null;
  const plannedStart = Date.parse(plan.planOrigin) + planned.startOffset * 1000;
  return (Date.parse(assembly.startedAt) - plannedStart) / 1000;
}

/**
 * Difference between the last recorded event of a pizza and its plan.
 * @param {object} [execution]
 * @param {object|null} [plan] - The Active plan.
 * @returns {{event: 'started'|'ended', kind: 'late'|'early'|'onTime', minutes: number}|null}
 *   Whole minutes; null when the planned time is not known.
 */
export function planDelay(execution, plan) {
  const { assembly, cooking } = activitiesOf(execution);
  const activity = cooking?.startedAt ? cooking : assembly;
  if (!activity?.startedAt) return null;
  const event = activity.endedAt ? 'ended' : 'started';
  const seconds = activity.differences
    ? activity.differences[
        event === 'ended' ? 'endDelaySeconds' : 'startDelaySeconds'
      ]
    : assemblyStartDelay(execution, assembly, plan);
  if (!Number.isFinite(seconds)) return null;
  return { event, ...delayOf(seconds) };
}

/**
 * One Idempotency-Key per transition and target, kept while the page is open: a
 * confirmation repeated after a lost answer is the same request, and records one event.
 */
export function createTransitionKeys(newKey) {
  const keys = new Map();
  return ({ executionId, transition, ovenId, slot }) => {
    const id = JSON.stringify([executionId, transition, ovenId, slot]);
    if (!keys.has(id)) keys.set(id, newKey());
    return keys.get(id);
  };
}

/**
 * Sends one confirmed transition.
 * @param {{endAssembly: Function, startCooking: Function, endCooking: Function,
 *   complete: Function}} api - Each one (workItemId, body, options).
 * @returns {Promise<object>} The execution after the transition.
 */
export function requestTransition(
  api,
  { transition, workItemId, executionId, idempotencyKey, ovenId, slot }
) {
  const body =
    transition === Transition.START_COOKING
      ? { executionId, ovenId, slot }
      : { executionId };
  return api[transition](workItemId, body, {
    headers: { 'Idempotency-Key': idempotencyKey },
  });
}

/** Refusals with their own text: orders.progress.errors.<CODE>. */
const TRANSITION_ERROR_CODES = new Set([
  'PIZZA_NOT_FOUND',
  'PIZZA_NOT_STARTED',
  'EXECUTION_MISMATCH',
  'EXECUTION_CHANGED',
  'ASSEMBLY_ALREADY_ENDED',
  'ASSEMBLY_NOT_ENDED',
  'COOKING_ALREADY_STARTED',
  'COOKING_NOT_STARTED',
  'COOKING_ALREADY_ENDED',
  'INVALID_CHRONOLOGY',
  'COOKING_NOT_IN_ACTIVE_PLAN',
  'KITCHEN_CONFIGURATION_MISMATCH',
  'OVEN_NOT_FOUND',
  'OVEN_UNAVAILABLE',
  'OVEN_SLOT_NOT_FOUND',
  'OVEN_SLOT_UNAVAILABLE',
  'OVEN_SLOT_OCCUPIED',
  'IDEMPOTENCY_KEY_REUSED',
  'PIZZA_ALREADY_COMPLETED',
  'ACTIVITIES_NOT_FINISHED',
  'ORDER_NOT_IN_PREPARATION',
  'EXECUTION_NOT_RECORDED',
]);

/** Translation key of a refusal, or null when the generic text of the error is enough. */
export function transitionErrorKey(error) {
  return TRANSITION_ERROR_CODES.has(error?.code)
    ? `orders.progress.errors.${error.code}`
    : null;
}
