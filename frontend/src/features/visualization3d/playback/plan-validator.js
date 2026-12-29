import {
  ActivityState,
  CONTRACT_TIME_UNIT,
  RESULT_STATUS_OK,
  ResourceType,
  SUPPORTED_CONTRACT_VERSIONS,
} from './plan-contract.js';

/**
 * Runtime check of an AI plan before playback (VIS08, WEB11).
 *
 * The viewer plays only what the AI planned: any problem blocks playback with
 * its reasons; nothing is repaired, defaulted or recalculated here. Scheduling
 * and resource feasibility stay in the AI; this is a consistency guard.
 */

export const ProblemCode = Object.freeze({
  NOT_A_PLAN: 'NOT_A_PLAN',
  UNSUPPORTED_VERSION: 'UNSUPPORTED_VERSION',
  NOT_OK_STATUS: 'NOT_OK_STATUS',
  UNSUPPORTED_TIME_UNIT: 'UNSUPPORTED_TIME_UNIT',
  INVALID_PLAN_ORIGIN: 'INVALID_PLAN_ORIGIN',
  INFEASIBLE: 'INFEASIBLE',
  VERSION_MISMATCH: 'VERSION_MISMATCH',
  INVALID_ACTIVITY: 'INVALID_ACTIVITY',
  DUPLICATE_PIZZA: 'DUPLICATE_PIZZA',
  UNKNOWN_PIZZA: 'UNKNOWN_PIZZA',
  REJECTED_PIZZA: 'REJECTED_PIZZA',
  DISPATCH_MISMATCH: 'DISPATCH_MISMATCH',
  INVALID_INTERVAL: 'INVALID_INTERVAL',
  BEFORE_RELEASE: 'BEFORE_RELEASE',
  COOKING_BEFORE_ASSEMBLY: 'COOKING_BEFORE_ASSEMBLY',
  UNKNOWN_RESOURCE: 'UNKNOWN_RESOURCE',
  WRONG_RESOURCE_TYPE: 'WRONG_RESOURCE_TYPE',
  INVALID_SLOT: 'INVALID_SLOT',
  RESOURCE_CONFLICT: 'RESOURCE_CONFLICT',
});

/** Tolerance for `end = start + duration` (offsets are whole seconds today). */
const EPSILON = 1e-6;
/** ISO-8601 date-time with an explicit timezone (Z or ±hh:mm). */
const ISO_WITH_ZONE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const STATES = new Set(Object.values(ActivityState));
/**
 * Work already started keeps its real offsets, which may be before the plan
 * origin (negative) and are rounded to whole seconds by the AI.
 */
const isStarted = (interval) =>
  interval.state === ActivityState.IN_PROGRESS ||
  interval.state === ActivityState.COMPLETED;

/**
 * @param plan `result` of the planning contract.
 * @param options.resources operationalResources of the plan's kitchen configuration.
 * @param options.knownPizzaIds ids of the pizzas known to the viewer (optional).
 * @param options.rejectedPizzas Map id -> reason of the pizzas the viewer rejected (optional):
 *   they are not known, but their data is invalid, not missing.
 * @param options.expectedVersions kitchenConfigurationId / resourceConfigVersion
 *   of the configuration loaded in the scene (optional).
 * @returns {{ ok: boolean, problems: {code: string, message: string}[] }}
 */
export function validatePlan(
  plan,
  { resources = [], knownPizzaIds, rejectedPizzas, expectedVersions } = {}
) {
  const problems = [];
  const report = (code, message, details = {}) =>
    problems.push({ code, message, ...details });

  if (!isObject(plan) || !Array.isArray(plan.activities)) {
    report(ProblemCode.NOT_A_PLAN, 'The plan has no activities list');
    return result(problems);
  }

  checkHeader(plan, report);
  checkVersions(plan.versions, expectedVersions, report);

  const resourcesById = new Map(
    resources.filter(isObject).map((resource) => [resource.id, resource])
  );
  const pizzaIds = checkActivities(plan.activities, resourcesById, report);
  if (knownPizzaIds) {
    for (const id of pizzaIds) {
      if (knownPizzaIds.has(id)) continue;
      const reason = rejectedPizzas?.get(id);
      if (reason) {
        report(
          ProblemCode.REJECTED_PIZZA,
          `Pizza ${id} was rejected by the viewer: ${reason}`,
          { pizzaId: id, reason }
        );
      } else {
        report(
          ProblemCode.UNKNOWN_PIZZA,
          `Pizza ${id} is not known to the viewer`,
          { pizzaId: id }
        );
      }
    }
  }
  checkDispatchSequence(plan.dispatchSequence, pizzaIds, report);
  checkResourceConflicts(plan.activities, resourcesById, report);

  return result(problems);
}

function checkHeader(plan, report) {
  if (!SUPPORTED_CONTRACT_VERSIONS.includes(plan.contractVersion)) {
    report(
      ProblemCode.UNSUPPORTED_VERSION,
      `Contract version ${plan.contractVersion} is not supported`
    );
  }
  if (plan.status !== RESULT_STATUS_OK) {
    report(ProblemCode.NOT_OK_STATUS, `Planning status is ${plan.status}`);
  }
  if (plan.timeUnit !== CONTRACT_TIME_UNIT) {
    report(
      ProblemCode.UNSUPPORTED_TIME_UNIT,
      `Time unit ${plan.timeUnit} is not supported`
    );
  }
  if (
    typeof plan.planOrigin !== 'string' ||
    !ISO_WITH_ZONE.test(plan.planOrigin) ||
    Number.isNaN(Date.parse(plan.planOrigin))
  ) {
    report(
      ProblemCode.INVALID_PLAN_ORIGIN,
      'The plan origin must be an absolute timestamp with timezone'
    );
  }
  const diagnostics = plan.diagnostics;
  if (!isObject(diagnostics) || diagnostics.feasible !== true) {
    const errors =
      isObject(diagnostics) && Array.isArray(diagnostics.errors)
        ? diagnostics.errors.map(describe).join('; ')
        : '';
    report(
      ProblemCode.INFEASIBLE,
      errors ? `The plan is infeasible: ${errors}` : 'The plan is infeasible'
    );
  }
}

function checkVersions(versions, expected, report) {
  if (!expected) return;
  for (const key of ['kitchenConfigurationId', 'resourceConfigVersion']) {
    if (expected[key] !== undefined && versions?.[key] !== expected[key]) {
      report(
        ProblemCode.VERSION_MISMATCH,
        `Plan ${key} ${versions?.[key]} does not match the loaded ${expected[key]}; replanning is required`
      );
    }
  }
}

function checkActivities(activities, resourcesById, report) {
  const pizzaIds = new Set();
  for (const activity of activities) {
    const pizzaId = activity?.pizzaId;
    if (typeof pizzaId !== 'string' || pizzaId === '') {
      report(ProblemCode.INVALID_ACTIVITY, 'An activity has no pizza id');
      continue;
    }
    if (pizzaIds.has(pizzaId)) {
      report(ProblemCode.DUPLICATE_PIZZA, `Pizza ${pizzaId} is planned twice`, {
        pizzaId,
      });
      continue;
    }
    pizzaIds.add(pizzaId);

    const { assembly, cooking } = activity;
    const assemblyOk = checkInterval(pizzaId, 'assembly', assembly, report);
    const cookingOk = checkInterval(pizzaId, 'cooking', cooking, report);
    if (!assemblyOk || !cookingOk) continue;

    if (
      !isStarted(assembly) &&
      Number.isFinite(activity.releaseOffset) &&
      assembly.startOffset < activity.releaseOffset - EPSILON
    ) {
      report(
        ProblemCode.BEFORE_RELEASE,
        `Pizza ${pizzaId} is assembled before its release`,
        {
          pizzaId,
        }
      );
    }
    if (cooking.startOffset < assembly.endOffset - EPSILON) {
      report(
        ProblemCode.COOKING_BEFORE_ASSEMBLY,
        `Pizza ${pizzaId} starts cooking before its assembly ends`,
        { pizzaId }
      );
    }
    checkResource(
      pizzaId,
      assembly.employeeId,
      ResourceType.ASSEMBLY_EMPLOYEE,
      resourcesById,
      report
    );
    const oven = checkResource(
      pizzaId,
      cooking.ovenId,
      ResourceType.OVEN,
      resourcesById,
      report
    );
    if (
      oven &&
      !(
        Number.isInteger(cooking.slot) &&
        cooking.slot >= 1 &&
        cooking.slot <= oven.capacity
      )
    ) {
      report(
        ProblemCode.INVALID_SLOT,
        `Pizza ${pizzaId} uses slot ${cooking.slot} of ${oven.id}, which has ${oven.capacity}`,
        { pizzaId, resourceId: oven.id }
      );
    }
  }
  return pizzaIds;
}

function checkInterval(pizzaId, kind, interval, report) {
  if (!isObject(interval)) {
    report(
      ProblemCode.INVALID_ACTIVITY,
      `Pizza ${pizzaId} has no ${kind} activity`,
      { pizzaId }
    );
    return false;
  }
  const { startOffset, endOffset, duration, state } = interval;
  const valid =
    [startOffset, endOffset, duration].every(Number.isFinite) &&
    (startOffset >= 0 || isStarted(interval)) &&
    duration > 0 &&
    Math.abs(endOffset - (startOffset + duration)) <= EPSILON &&
    STATES.has(state);
  if (!valid) {
    report(
      ProblemCode.INVALID_INTERVAL,
      `Pizza ${pizzaId} has an invalid ${kind} interval`,
      { pizzaId }
    );
  }
  return valid;
}

function checkResource(pizzaId, resourceId, type, resourcesById, report) {
  const resource = resourcesById.get(resourceId);
  if (!resource) {
    report(
      ProblemCode.UNKNOWN_RESOURCE,
      `Pizza ${pizzaId} uses unknown resource ${resourceId}`,
      {
        pizzaId,
        resourceId,
      }
    );
    return null;
  }
  if (resource.type !== type) {
    report(
      ProblemCode.WRONG_RESOURCE_TYPE,
      `Pizza ${pizzaId} uses ${resourceId} (${resource.type}) where ${type} is required`,
      { pizzaId, resourceId }
    );
    return null;
  }
  return resource;
}

function checkDispatchSequence(sequence, pizzaIds, report) {
  const valid =
    Array.isArray(sequence) &&
    sequence.length === pizzaIds.size &&
    new Set(sequence).size === sequence.length &&
    sequence.every((id) => pizzaIds.has(id));
  if (!valid) {
    report(
      ProblemCode.DISPATCH_MISMATCH,
      'The dispatch sequence must list every planned pizza exactly once'
    );
  }
}

/**
 * Each employee assembles one pizza at a time and each oven slot holds one
 * pizza at a time. Intervals are half-open: a slot freed at t can be reused at t.
 * Two activities already started are facts recorded by the back end, whose
 * rounded offsets may overlap by a second: they are not a planning conflict.
 */
function checkResourceConflicts(activities, resourcesById, report) {
  const byKey = new Map();
  const add = (key, resourceId, pizzaId, interval) => {
    if (!isObject(interval) || !resourcesById.has(resourceId)) return;
    if (
      !Number.isFinite(interval.startOffset) ||
      !Number.isFinite(interval.endOffset)
    )
      return;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push({
      resourceId,
      pizzaId,
      start: interval.startOffset,
      end: interval.endOffset,
      started: isStarted(interval),
    });
  };
  for (const activity of activities) {
    if (!isObject(activity)) continue;
    const { pizzaId, assembly, cooking } = activity;
    add(
      `employee:${assembly?.employeeId}`,
      assembly?.employeeId,
      pizzaId,
      assembly
    );
    add(
      `oven:${cooking?.ovenId}:${cooking?.slot}`,
      cooking?.ovenId,
      pizzaId,
      cooking
    );
  }
  for (const intervals of byKey.values()) {
    intervals.sort((a, b) => a.start - b.start);
    // Compare with the interval that ends last so far, not only the previous
    // one: a long interval can overlap several later ones.
    let latest = intervals[0];
    for (const current of intervals.slice(1)) {
      const bothStarted = current.started && latest.started;
      if (!bothStarted && current.start < latest.end - EPSILON) {
        report(
          ProblemCode.RESOURCE_CONFLICT,
          `${current.resourceId} is used by ${latest.pizzaId} and ${current.pizzaId} at the same time`,
          { pizzaId: current.pizzaId, resourceId: current.resourceId }
        );
      }
      if (current.end > latest.end) latest = current;
    }
  }
}

const isObject = (value) => value !== null && typeof value === 'object';
const describe = (error) =>
  typeof error === 'string'
    ? error
    : (error?.message ?? error?.code ?? JSON.stringify(error));
const result = (problems) => ({ ok: problems.length === 0, problems });
