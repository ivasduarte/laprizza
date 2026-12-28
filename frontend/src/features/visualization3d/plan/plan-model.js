/**
 * WEB11.5: adapts a preparation plan of the back end (BCK14) to the kitchen viewer. Pure
 * functions: the sequence, resources, offsets and durations of the AI are passed on untouched;
 * nothing is recalculated, reordered or filled in.
 */

/**
 * Input of the viewer for a stored plan (GET /preparation-plans/:id) or a simulated one
 * (special pizza): the pizzas of the snapshot it was calculated with, and its result.
 * @returns {{pizzas: object[], result: object}|null} null when the plan has no result.
 */
export function toViewerInput(plan) {
  if (!plan?.result) return null;
  const queue = plan.queue ?? plan.input?.snapshot?.queue;
  const specialId = plan.specialPizza?.pizzaId;
  return {
    pizzas: (queue?.pizzas ?? []).map((pizza) =>
      pizza.id === specialId ? { ...pizza, special: true } : pizza
    ),
    result: plan.result,
  };
}

/** Kitchen configuration the plan was calculated with: the only one it can be shown in. */
export const kitchenOf = (plan) =>
  plan?.inputVersions?.kitchenConfigurationId ?? null;

/** The resources changed after `loaded` was read: the viewer must read the kitchen again. */
export const resourcesChanged = (loaded, latest) =>
  Boolean(loaded && latest) &&
  latest.content?.resourceConfigVersion > loaded.content?.resourceConfigVersion;

/**
 * A periodic read that has data but whose last attempt failed, or is waiting for the network:
 * what is on screen may be out of date.
 */
export const refreshFailed = ({ data, isError, fetchStatus }) =>
  Boolean(data) && (isError || fetchStatus === 'paused');

const latestRuleVersion = (content) =>
  Math.max(
    ...(content?.preparationRuleVersions ?? []).map(({ version }) => version)
  );
const overrideIds = (overrides) =>
  JSON.stringify((overrides ?? []).map(({ id }) => id).sort());

/** Why a plan that can be played does not describe the kitchen as it is now. */
export const PlanNote = Object.freeze({
  SUPERSEDED: 'superseded',
  EXPIRED: 'expired',
  KITCHEN_NOT_ACTIVE: 'kitchenNotActive',
  RULES_CHANGED: 'rulesChanged',
  AVAILABILITY_CHANGED: 'availabilityChanged',
});

/**
 * Notes shown with a plan. They never block it: it is the record of what was planned. What makes
 * the playback impossible (other resources, unknown pizzas...) is blocked by the viewer.
 * @param {object} plan - GET /preparation-plans/:id.
 * @param {object|null} kitchen - The kitchen configuration of the plan, as it is now.
 */
export function planNotes(plan, kitchen) {
  const planned = plan.input?.snapshot?.kitchenConfiguration;
  const checks = {
    [PlanNote.SUPERSEDED]: plan.status === 'SUPERSEDED',
    [PlanNote.EXPIRED]:
      Boolean(plan.expired) && ['PROPOSED', 'SAVED'].includes(plan.status),
    [PlanNote.KITCHEN_NOT_ACTIVE]: kitchen?.isActive === false,
    [PlanNote.RULES_CHANGED]:
      Boolean(kitchen) &&
      plan.inputVersions?.ruleVersion !== latestRuleVersion(kitchen.content),
    [PlanNote.AVAILABILITY_CHANGED]:
      Boolean(kitchen && planned) &&
      overrideIds(planned.resourceAvailabilityOverrides) !==
        overrideIds(kitchen.content?.resourceAvailabilityOverrides),
  };
  return Object.keys(checks).filter((note) => checks[note]);
}

/** Plans to choose from: the active one first, then the most recent (as the API sends them). */
export const planOptions = (plans = []) => [
  ...plans.filter((plan) => plan.active),
  ...plans.filter((plan) => !plan.active),
];
