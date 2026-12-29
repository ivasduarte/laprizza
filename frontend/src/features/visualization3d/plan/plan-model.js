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

/** Version of a part of a configuration; the back end also reads a missing one as 1. */
const resourceVersion = (content) => content?.resourceConfigVersion ?? 1;
const layoutVersion = (content) => content?.layoutVersion ?? 1;

/** What each history of the back end keeps: the rest of a configuration has no versions there. */
const RESOURCES = {
  key: 'resourceConfigVersion',
  history: 'resourceConfigHistory',
  fields: ['operationalResources', 'preparationDefinitions'],
};
const KITCHEN_LAYOUT = {
  key: 'layoutVersion',
  history: 'layoutHistory',
  fields: ['dimensions', 'walls', 'floor', 'elements', 'assemblyLine'],
};
const LINE_LAYOUT = {
  ...KITCHEN_LAYOUT,
  fields: ['dimensions', 'elements'],
};

/** The content with one part as it was in `version`; null when that version does not exist. */
function atVersion(content, { key, history, fields }, version) {
  if (version === (content?.[key] ?? 1)) return content;
  const entry = content?.[history]?.find((one) => one.version === version);
  if (!entry) return null;
  return {
    ...content,
    [key]: version,
    ...Object.fromEntries(fields.map((field) => [field, entry[field]])),
  };
}

/**
 * WEB10: the kitchen of a plan with the resources and the layout of the versions the plan was
 * calculated with. There is no approximation: without those exact versions it cannot be shown.
 * A plan from before the layout versions has no `layoutVersion`: it keeps the current layout, and
 * `planNotes` says so.
 *
 * @param {object|null} kitchen - GET /kitchen-configurations/:id, with its histories.
 * @param {object} [versions] - `inputVersions` of the plan.
 * @returns {object|null} The same object when those versions are the current ones.
 */
export function kitchenOfPlan(kitchen, versions) {
  if (!kitchen || !versions?.resourceConfigVersion) return null;
  if (kitchen.id !== versions.kitchenConfigurationId) return null;
  const planned = atVersion(
    kitchen.content,
    RESOURCES,
    versions.resourceConfigVersion
  );
  const content =
    planned && versions.layoutVersion
      ? atVersion(planned, KITCHEN_LAYOUT, versions.layoutVersion)
      : planned;
  if (!content) return null;
  return content === kitchen.content ? kitchen : { ...kitchen, content };
}

/** Which part of a plan's kitchen is not available: viewerPlan.versionUnavailable.<part>. */
export const MissingPart = Object.freeze({
  /** The plan does not say its version. */
  UNKNOWN: 'unknown',
  RESOURCES: 'resources',
  LAYOUT: 'layout',
  LINE: 'line',
});

/**
 * Why `kitchenOfPlan` has no kitchen for these versions (WEB10).
 * @returns {{part: string, version?: number}}
 */
export function missingPart(kitchen, versions) {
  if (!versions?.resourceConfigVersion) return { part: MissingPart.UNKNOWN };
  return atVersion(kitchen.content, RESOURCES, versions.resourceConfigVersion)
    ? { part: MissingPart.LAYOUT, version: versions.layoutVersion }
    : { part: MissingPart.RESOURCES, version: versions.resourceConfigVersion };
}

/**
 * The assembly line of a plan, in the version it had then and placed where the kitchen of the plan
 * had it.
 * @param {object} line - GET /assembly-line-configurations/:id, with its history.
 * @param {number|null} [version] - `inputVersions.assemblyLineVersion` of the plan.
 * @param {object} placement - `content.assemblyLine` of the kitchen of the plan.
 * @returns {object|null} null when that version does not exist.
 */
export function lineOfPlan(line, version, placement) {
  const content = version
    ? atVersion(line.content, LINE_LAYOUT, version)
    : line.content;
  return content && { ...line, content, placement };
}

/**
 * A periodic read that has data but whose last attempt failed, or is waiting for the network:
 * what is on screen may be out of date.
 */
export const refreshFailed = ({ data, isError, fetchStatus }) =>
  Boolean(data) && (isError || fetchStatus === 'paused');

/**
 * When everything on screen was last known to be current: the oldest of the reads.
 * @param {{dataUpdatedAt: number}[]} reads
 * @returns {number|null} null when one of them never succeeded.
 */
export const lastCheckedAt = (reads) =>
  Math.min(...reads.map(({ dataUpdatedAt }) => dataUpdatedAt)) || null;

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
  RESOURCES_CHANGED: 'resourcesChanged',
  LAYOUT_CHANGED: 'layoutChanged',
  LAYOUT_UNKNOWN: 'layoutUnknown',
  RULES_CHANGED: 'rulesChanged',
  AVAILABILITY_CHANGED: 'availabilityChanged',
});

/**
 * Notes shown with a plan. They never block it: it is the record of what was planned. What makes
 * the playback impossible (missing version, unknown pizzas...) is blocked by the viewer.
 * @param {object} plan - GET /preparation-plans/:id.
 * @param {object|null} kitchen - The kitchen configuration of the plan, as it is now.
 * @param {object|null} [line] - The assembly line of that kitchen, as it is now.
 */
export function planNotes(plan, kitchen, line = null) {
  const versions = plan.inputVersions;
  const layoutChanged =
    versions?.layoutVersion !== layoutVersion(kitchen?.content) ||
    Boolean(
      line &&
      versions.assemblyLineVersion &&
      versions.assemblyLineVersion !== layoutVersion(line.content)
    );
  const planned = plan.input?.snapshot?.kitchenConfiguration;
  const checks = {
    [PlanNote.SUPERSEDED]: plan.status === 'SUPERSEDED',
    [PlanNote.EXPIRED]:
      Boolean(plan.expired) && ['PROPOSED', 'SAVED'].includes(plan.status),
    [PlanNote.KITCHEN_NOT_ACTIVE]: kitchen?.isActive === false,
    [PlanNote.RESOURCES_CHANGED]:
      Boolean(kitchen) &&
      versions?.resourceConfigVersion !== resourceVersion(kitchen.content),
    [PlanNote.LAYOUT_CHANGED]:
      Boolean(kitchen && versions?.layoutVersion) && layoutChanged,
    [PlanNote.LAYOUT_UNKNOWN]: !versions?.layoutVersion,
    [PlanNote.RULES_CHANGED]:
      Boolean(kitchen) &&
      versions?.ruleVersion !== latestRuleVersion(kitchen.content),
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
