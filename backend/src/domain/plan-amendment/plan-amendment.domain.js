import { WorkItemStatus } from '../orders/order.domain.js';
import { PlanStatus } from '../preparation-plan/preparation-plan.domain.js';

export const AmendmentStatus = Object.freeze({
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
});

export const AmendmentErrorCode = Object.freeze({
  AMENDMENT_NOT_FOUND: 'AMENDMENT_NOT_FOUND',
  AMENDMENT_ALREADY_CONFIRMED: 'AMENDMENT_ALREADY_CONFIRMED',
  AMENDMENT_STALE: 'AMENDMENT_STALE',
});

/** How each pizza of the Active plan or of the revision is affected. */
export const PizzaChange = Object.freeze({
  ADDED: 'ADDED',
  CHANGED: 'CHANGED',
  UNCHANGED: 'UNCHANGED',
  /** Completed work of the Active plan: it is history and never replanned. */
  KEPT: 'KEPT',
  /** Unfinished work of the Active plan that the revision does not plan. */
  REMOVED: 'REMOVED',
});

export const SupersessionReason = Object.freeze({
  REPLACED_ACTIVE: 'replaced_active',
  OLDER_SAVED: 'older_saved',
});

export const AmendmentWarning = Object.freeze({
  STARTED_WORK_ON_CHANGED_RESOURCE: 'started_work_on_changed_resource',
  STARTED_WORK_NOT_IN_REVISION: 'started_work_not_in_revision',
  UNFINISHED_WORK_NOT_IN_REVISION: 'unfinished_work_not_in_revision',
});

const at = (origin, offsetSeconds) => new Date(new Date(origin).getTime() + offsetSeconds * 1000);
const iso = (value) => (value ? new Date(value).toISOString() : null);

export const pizzaIdsOf = (plan) =>
  (plan?.input?.snapshot?.queue?.pizzas ?? []).map((pizza) => pizza.id);

export const orderIdsOf = (plan) =>
  (plan?.input?.snapshot?.queue?.groups ?? []).map((group) => group.orderId);

/**
 * Time in which an availability change acts: the blocking interval, or from effectiveAt on
 * (end null = no end).
 */
export function changeWindow(change) {
  if (change.startAt && change.endAt) {
    return { start: new Date(change.startAt), end: new Date(change.endAt) };
  }
  return { start: new Date(change.effectiveAt), end: null };
}

/** The planned activities of a plan, with absolute times and the resource each one uses. */
export function activityWindows(plan) {
  if (!plan?.planOrigin) return [];
  return (plan.result?.activities ?? []).flatMap((activity) => {
    const windows = [];
    const { assembly, cooking } = activity;
    if (assembly) {
      windows.push({
        pizzaId: activity.pizzaId,
        stage: 'assembly',
        resourceId: assembly.employeeId,
        start: at(plan.planOrigin, assembly.startOffset),
        end: at(plan.planOrigin, assembly.endOffset),
      });
    }
    if (cooking) {
      windows.push({
        pizzaId: activity.pizzaId,
        stage: 'cooking',
        resourceId: cooking.ovenId,
        start: at(plan.planOrigin, cooking.startOffset),
        end: at(plan.planOrigin, cooking.endOffset),
      });
    }
    return windows;
  });
}

const overlaps = (window, activity) =>
  activity.end > window.start && (window.end === null || activity.start < window.end);

/** The activity of a started pizza that is open now, on its real resource, or null. */
function openActivityOf({ assembly, cooking }) {
  if (cooking) {
    return cooking.endedAt
      ? null
      : { stage: 'cooking', resourceId: cooking.ovenId, startedAt: new Date(cooking.startedAt) };
  }
  return assembly.endedAt
    ? null
    : {
        stage: 'assembly',
        resourceId: assembly.employeeId,
        startedAt: new Date(assembly.startedAt),
      };
}

/**
 * The planned activity when it is the one in progress, with its real resource and start, and its
 * planned duration. A late activity is still in progress now, so its end is never in the past.
 */
function inProgressWindow(planned, execution, now) {
  const open = openActivityOf(execution);
  if (open?.stage !== planned.stage) return null;
  const expectedEnd = open.startedAt.getTime() + (planned.end - planned.start);
  return {
    resourceId: open.resourceId,
    start: open.startedAt,
    end: new Date(Math.max(expectedEnd, now.getTime() + 1)),
  };
}

/**
 * In-progress work on a resource whose availability changes while that work uses it.
 * The change is a fact and is always recorded, but it only acts on unstarted activities: the
 * revision never moves or restarts work in progress (it enters the plan as fixed work). These
 * activities are reported so the Manager decides on the spot. Completed work is history and
 * is never replanned, so it is not reported.
 *
 * The execution (BCK17) says which activity is open and its real resource: an activity that has
 * ended, or that has not started, does not count. An IN_PROGRESS pizza without execution data
 * counts with both activities, as planned.
 *
 * @param {object[]} changes - Availability changes (BCK13 override entries).
 * @param {object|null} activePlan - The Active plan (with planOrigin and result).
 * @param {Map<string, string>} statusById - Current status of each work item.
 * @param {Map<string, object>} [executions] - Executions of the started pizzas, as in the
 *   scheduling contract 2.1.
 * @param {Date} [now]
 * @returns {object[]} One entry per change and in-progress activity; empty when none.
 */
export function findStartedWorkOnChangedResources(
  changes,
  activePlan,
  statusById,
  executions = new Map(),
  now = new Date(),
) {
  const inProgress = activityWindows(activePlan)
    .filter((planned) => statusById.get(planned.pizzaId) === WorkItemStatus.IN_PROGRESS)
    .map((planned) => {
      const execution = executions.get(planned.pizzaId);
      return { planned, actual: execution ? inProgressWindow(planned, execution, now) : planned };
    })
    .filter(({ actual }) => actual);
  return changes.flatMap((change, changeIndex) => {
    const window = changeWindow(change);
    return inProgress
      .filter(({ actual }) => actual.resourceId === change.resourceId && overlaps(window, actual))
      .map(({ planned, actual }) => ({
        changeIndex,
        changeId: change.id ?? null,
        resourceId: actual.resourceId,
        pizzaId: planned.pizzaId,
        stage: planned.stage,
        plannedStartAt: planned.start.toISOString(),
        plannedEndAt: planned.end.toISOString(),
      }));
  });
}

/** Warning for the in-progress activities on changed resources (none when the list is empty). */
export function startedWorkWarnings(entries) {
  if (entries.length === 0) return [];
  return [
    {
      code: AmendmentWarning.STARTED_WORK_ON_CHANGED_RESOURCE,
      pizzaIds: [...new Set(entries.map((entry) => entry.pizzaId))],
      activities: entries,
    },
  ];
}

const isSet = (value) => value !== undefined && value !== null;

/** State of a resource: usable slots (0 = unavailable). */
const stateOf = (available, capacity) => ({ available: capacity > 0 && available, capacity });

/**
 * State of a resource at an instant, from its base values and the overrides already recorded
 * (same reading as the scheduling service): effectiveAt overrides in force (the latest wins),
 * then the blocking intervals that contain the instant, which only restrict.
 */
export function resourceStateAt(resource, overrides, at) {
  const baseCapacity = Number.isInteger(resource.capacity) ? resource.capacity : 0;
  let state = stateOf(
    resource.availability !== false,
    resource.availability === false ? 0 : baseCapacity,
  );
  const mine = overrides.filter((o) => o.resourceId === resource.id);

  const inForce = mine
    .filter((o) => isSet(o.effectiveAt) && new Date(o.effectiveAt) <= at)
    .map((o, index) => ({ o, index }))
    .sort((a, b) => new Date(a.o.effectiveAt) - new Date(b.o.effectiveAt) || a.index - b.index);
  for (const { o } of inForce) {
    const capacity = isSet(o.effectiveCapacity)
      ? o.effectiveCapacity
      : o.available === false
        ? 0
        : baseCapacity;
    state = stateOf(o.available !== false, o.available === false ? 0 : capacity);
  }

  for (const o of mine) {
    if (!isSet(o.startAt) || !isSet(o.endAt)) continue;
    if (!(new Date(o.startAt) <= at && at < new Date(o.endAt))) continue;
    if (o.available === false) state = stateOf(false, 0);
    else if (isSet(o.effectiveCapacity)) {
      state = stateOf(state.available, Math.min(state.capacity, o.effectiveCapacity));
    }
  }
  return state;
}

/**
 * Old and new values of each availability change: the state of the resource when the change
 * starts (from the overrides recorded before it) and the state the change sets.
 */
export function compareAvailability(changes, operationalResources, recordedOverrides) {
  const resources = new Map(operationalResources.map((resource) => [resource.id, resource]));
  return changes.map((change) => {
    const resource = resources.get(change.resourceId) ?? { id: change.resourceId, capacity: 0 };
    const window = changeWindow(change);
    const previous = resourceStateAt(resource, recordedOverrides, window.start);
    const capacity = isSet(change.effectiveCapacity)
      ? change.effectiveCapacity
      : change.available === false
        ? 0
        : previous.capacity;
    return {
      changeId: change.id,
      resourceId: change.resourceId,
      startAt: window.start.toISOString(),
      endAt: window.end ? window.end.toISOString() : null,
      previous,
      revision: stateOf(change.available !== false, change.available === false ? 0 : capacity),
    };
  });
}

/** The allocation of one pizza in a plan, with absolute times (plans have different origins). */
function allocationsOf(plan) {
  const map = new Map();
  if (!plan?.planOrigin) return map;
  for (const activity of plan.result?.activities ?? []) {
    const { assembly = {}, cooking = {} } = activity;
    map.set(activity.pizzaId, {
      groupId: activity.groupId ?? null,
      assembly: {
        employeeId: assembly.employeeId ?? null,
        startAt: iso(at(plan.planOrigin, assembly.startOffset ?? 0)),
        endAt: iso(at(plan.planOrigin, assembly.endOffset ?? 0)),
      },
      cooking: {
        ovenId: cooking.ovenId ?? null,
        slot: cooking.slot ?? null,
        startAt: iso(at(plan.planOrigin, cooking.startOffset ?? 0)),
        endAt: iso(at(plan.planOrigin, cooking.endOffset ?? 0)),
      },
    });
  }
  return map;
}

const sameAllocation = (a, b) =>
  a.assembly.employeeId === b.assembly.employeeId &&
  a.assembly.startAt === b.assembly.startAt &&
  a.assembly.endAt === b.assembly.endAt &&
  a.cooking.ovenId === b.cooking.ovenId &&
  a.cooking.slot === b.cooking.slot &&
  a.cooking.startAt === b.cooking.startAt &&
  a.cooking.endAt === b.cooking.endAt;

const withoutGroup = ({ groupId: _groupId, ...allocation }) => allocation;

function objectiveOf(plan) {
  const objective = plan?.result?.objective;
  if (!objective) return null;
  return {
    totalWaitingSeconds: objective.totalWaitingSeconds ?? null,
    totalReadinessGapSeconds: objective.totalReadinessGapSeconds ?? null,
    planFinishAt: Number.isFinite(objective.planFinishSeconds)
      ? iso(at(plan.planOrigin, objective.planFinishSeconds))
      : null,
  };
}

function tablesOf(plan) {
  const map = new Map();
  for (const table of plan?.result?.tables ?? []) {
    map.set(table.groupId, {
      deliveryMarker: table.deliveryMarker ?? null,
      waitingSeconds: table.waitingSeconds ?? null,
      readinessGapSeconds: table.readinessGapSeconds ?? null,
      lastReadyAt: Number.isFinite(table.lastReadyOffset)
        ? iso(at(plan.planOrigin, table.lastReadyOffset))
        : null,
    });
  }
  return map;
}

function pizzaChange(previous, revision, status) {
  if (!previous) return PizzaChange.ADDED;
  if (!revision)
    return status === WorkItemStatus.COMPLETED ? PizzaChange.KEPT : PizzaChange.REMOVED;
  return sameAllocation(previous, revision) ? PizzaChange.UNCHANGED : PizzaChange.CHANGED;
}

/**
 * Old and new values of an amendment: per pizza, per table (order group), the objective and
 * each availability change (see compareAvailability).
 * Times are absolute, so the two plans compare although their origins differ.
 *
 * @param {object|null} previousPlan - The Active plan (null when there is none).
 * @param {object} revisionPlan - The revised plan.
 * @param {Map<string, string>} statusById - Current status of each work item.
 * @param {object[]} [availability] - Result of compareAvailability.
 */
export function comparePlans(
  previousPlan,
  revisionPlan,
  statusById = new Map(),
  availability = [],
) {
  const previous = allocationsOf(previousPlan);
  const revision = allocationsOf(revisionPlan);
  const ids = [...new Set([...previous.keys(), ...revision.keys()])].sort();

  const pizzas = ids.map((pizzaId) => {
    const before = previous.get(pizzaId) ?? null;
    const after = revision.get(pizzaId) ?? null;
    return {
      pizzaId,
      groupId: (after ?? before).groupId,
      status: statusById.get(pizzaId) ?? null,
      change: pizzaChange(before, after, statusById.get(pizzaId)),
      previous: before ? withoutGroup(before) : null,
      revision: after ? withoutGroup(after) : null,
    };
  });

  const previousTables = tablesOf(previousPlan);
  const revisionTables = tablesOf(revisionPlan);
  const groupIds = [...new Set([...previousTables.keys(), ...revisionTables.keys()])].sort();
  const tables = groupIds.map((groupId) => ({
    groupId,
    deliveryMarker:
      revisionTables.get(groupId)?.deliveryMarker ??
      previousTables.get(groupId)?.deliveryMarker ??
      null,
    previous: previousTables.get(groupId) ?? null,
    revision: revisionTables.get(groupId) ?? null,
  }));

  const summary = Object.fromEntries(
    Object.values(PizzaChange).map((change) => [
      change.toLowerCase(),
      pizzas.filter((pizza) => pizza.change === change).length,
    ]),
  );

  return {
    objective: { previous: objectiveOf(previousPlan), revision: objectiveOf(revisionPlan) },
    summary,
    pizzas,
    tables,
    availability,
  };
}

/**
 * Warnings shown before the confirmation: unfinished work of the Active plan that the revision
 * does not plan. BCK14 refuses to activate a plan that loses unfinished pizzas.
 */
export function comparisonWarnings(comparison) {
  const removed = comparison.pizzas.filter((pizza) => pizza.change === PizzaChange.REMOVED);
  const started = removed.filter((pizza) => pizza.status === WorkItemStatus.IN_PROGRESS);
  const waiting = removed.filter((pizza) => pizza.status !== WorkItemStatus.IN_PROGRESS);
  const warnings = [];
  if (started.length > 0) {
    warnings.push({
      code: AmendmentWarning.STARTED_WORK_NOT_IN_REVISION,
      pizzaIds: started.map((pizza) => pizza.pizzaId),
    });
  }
  if (waiting.length > 0) {
    warnings.push({
      code: AmendmentWarning.UNFINISHED_WORK_NOT_IN_REVISION,
      pizzaIds: waiting.map((pizza) => pizza.pizzaId),
    });
  }
  return warnings;
}

/**
 * Plans that activating the revision supersedes (BCK14 rules): the Active plan, and every
 * other SAVED plan saved up to the activation.
 *
 * @param {{activePlan: object|null, savedPlans: object[], revisionPlanId: string, at: Date}} params
 */
export function plansToSupersede({ activePlan, savedPlans, revisionPlanId, at: when }) {
  const summary = (plan, reason) => ({
    id: plan.id,
    status: plan.status,
    planVersion: plan.planVersion ?? null,
    savedAt: iso(plan.savedAt),
    reason,
  });
  const plans = [];
  if (activePlan && activePlan.id !== revisionPlanId) {
    plans.push(summary(activePlan, SupersessionReason.REPLACED_ACTIVE));
  }
  for (const plan of savedPlans) {
    if (plan.status !== PlanStatus.SAVED) continue;
    if (plan.id === revisionPlanId || plan.id === activePlan?.id) continue;
    if (!(new Date(plan.savedAt) <= when)) continue;
    plans.push(summary(plan, SupersessionReason.OLDER_SAVED));
  }
  return plans;
}

/** The kitchen configuration document as it would be with the changes recorded. */
export function withAvailabilityChanges(kitchenDocument, changes) {
  const content = kitchenDocument.content ?? {};
  return {
    ...kitchenDocument,
    content: {
      ...content,
      resourceAvailabilityOverrides: [...(content.resourceAvailabilityOverrides ?? []), ...changes],
    },
  };
}
