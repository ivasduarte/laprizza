import { DomainError } from '../domain-error.js';
import {
  OperationalResourceType,
  PreparationStage,
} from '../kitchen-configuration/kitchen-configuration.domain.js';
import { resourceStateAt } from '../plan-amendment/plan-amendment.domain.js';
import { assertSameKitchen } from './preparation-execution.domain.js';

/** Stages of an execution, in the order in which they happen. */
const STAGES = Object.freeze([PreparationStage.ASSEMBLY, PreparationStage.COOKING]);

export const ActivityStatus = Object.freeze({
  PLANNED: 'PLANNED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
});

/** Resource used instead of the planned one. Recorded as a fact: it needs no reason. */
export const ResourceDifference = Object.freeze({
  DIFFERENT_EMPLOYEE: 'DIFFERENT_EMPLOYEE',
  DIFFERENT_OVEN: 'DIFFERENT_OVEN',
  DIFFERENT_SLOT: 'DIFFERENT_SLOT',
});

export const ProgressErrorCode = Object.freeze({
  PIZZA_NOT_STARTED: 'PIZZA_NOT_STARTED',
  ASSEMBLY_ALREADY_ENDED: 'ASSEMBLY_ALREADY_ENDED',
  ASSEMBLY_NOT_ENDED: 'ASSEMBLY_NOT_ENDED',
  COOKING_ALREADY_STARTED: 'COOKING_ALREADY_STARTED',
  COOKING_NOT_STARTED: 'COOKING_NOT_STARTED',
  COOKING_ALREADY_ENDED: 'COOKING_ALREADY_ENDED',
  INVALID_CHRONOLOGY: 'INVALID_CHRONOLOGY',
  COOKING_NOT_IN_ACTIVE_PLAN: 'COOKING_NOT_IN_ACTIVE_PLAN',
  OVEN_NOT_FOUND: 'OVEN_NOT_FOUND',
  OVEN_UNAVAILABLE: 'OVEN_UNAVAILABLE',
  OVEN_SLOT_NOT_FOUND: 'OVEN_SLOT_NOT_FOUND',
  OVEN_SLOT_UNAVAILABLE: 'OVEN_SLOT_UNAVAILABLE',
});

const Code = ProgressErrorCode;
const progressError = (message, code) => new DomainError(message, code);

const timeOf = (value) => new Date(value).getTime();
/** Whole seconds; `+ 0` avoids a negative zero. */
const toSeconds = (milliseconds) => Math.round(milliseconds / 1000) + 0;

/** Identifier of one activity of an execution. */
export const operationIdOf = (executionId, stage) => `${executionId}:${stage.toLowerCase()}`;

/** Wiring mistakes, not business refusals: fail loudly. */
function assertRecordedBy(at, userId) {
  if (!userId) throw new Error('A progress event needs its responsible user.');
  if (!(at instanceof Date) || Number.isNaN(at.getTime())) {
    throw new Error('The time of a progress event must be a valid date.');
  }
}

function assertStarted(execution) {
  if (!execution) {
    throw progressError('The pizza has not been started.', Code.PIZZA_NOT_STARTED);
  }
}

function assertEndsAfterStart(startedAt, endedAt) {
  if (endedAt.getTime() <= timeOf(startedAt)) {
    throw progressError('An activity must end after it starts.', Code.INVALID_CHRONOLOGY);
  }
}

/** The planned activity of one stage, or null when the plan does not have it. */
const plannedActivityOf = (plan, workItemId, stage) =>
  plan?.result?.activities?.find(({ pizzaId }) => pizzaId === workItemId)?.[stage.toLowerCase()] ??
  null;

/** The end of an activity is compared with the same plan version as its start. */
function plannedActivityOfVersion(plan, planVersion, workItemId, stage) {
  if (plan?.planVersion !== planVersion) {
    throw new Error(`The ${stage} must be compared with the plan version ${planVersion}.`);
  }
  const planned = plannedActivityOf(plan, workItemId, stage);
  if (!planned) throw new Error(`The plan version ${planVersion} does not have the ${stage}.`);
  return planned;
}

/**
 * Differences between an activity and its plan, in whole seconds: a positive delay is late, a
 * negative one is early. The end values are null while the activity is open.
 */
function differencesFrom(plan, planned, { startedAt, endedAt = null, resources }) {
  const delayFrom = (at, offset) => toSeconds(timeOf(at) - timeOf(plan.planOrigin) - offset * 1000);
  return Object.freeze({
    startDelaySeconds: delayFrom(startedAt, planned.startOffset),
    endDelaySeconds: endedAt ? delayFrom(endedAt, planned.endOffset) : null,
    plannedDurationSeconds: planned.endOffset - planned.startOffset,
    actualDurationSeconds: endedAt ? toSeconds(timeOf(endedAt) - timeOf(startedAt)) : null,
    resources: Object.freeze(resources),
  });
}

const employeeDifferences = (planned, employeeId) =>
  planned.employeeId === employeeId ? [] : [ResourceDifference.DIFFERENT_EMPLOYEE];

/** Slot numbers are only comparable within the same oven. */
function ovenDifferences(planned, { ovenId, slot }) {
  if (planned.ovenId !== ovenId) return [ResourceDifference.DIFFERENT_OVEN];
  return planned.slot === slot ? [] : [ResourceDifference.DIFFERENT_SLOT];
}

function assertSlotUsable(kitchen, { ovenId, slot }, at) {
  const oven = kitchen?.operationalResources?.find(
    ({ id, type }) => id === ovenId && type === OperationalResourceType.OVEN,
  );
  if (!oven) throw progressError('Oven not found.', Code.OVEN_NOT_FOUND);
  if (!Number.isInteger(slot) || slot < 1 || slot > oven.capacity) {
    throw progressError('The oven does not have this slot.', Code.OVEN_SLOT_NOT_FOUND);
  }
  const { available, capacity } = resourceStateAt(
    oven,
    kitchen.resourceAvailabilityOverrides ?? [],
    at,
  );
  if (!available) throw progressError('The oven is not available.', Code.OVEN_UNAVAILABLE);
  if (slot > capacity) {
    throw progressError('The oven slot is not available now.', Code.OVEN_SLOT_UNAVAILABLE);
  }
}

/**
 * BCK17: ends the assembly that BCK16 started. Pure, like the other events: it returns the record
 * to store and changes neither the execution nor the plan.
 *
 * @param {object} input
 * @param {object|null} input.execution - Execution of BCK16, with `assembly` and `cooking` once
 *   recorded.
 * @param {object} input.plan - Plan version under which the assembly started.
 * @param {Date} input.endedAt - Server clock.
 * @param {string} input.endedBy - Authenticated user.
 * @returns {{endedAt: Date, endedBy: string, planVersion: number, differences: object}}
 * @throws {DomainError} with a code of ProgressErrorCode.
 */
export function endAssembly({ execution, plan, endedAt, endedBy }) {
  assertRecordedBy(endedAt, endedBy);
  assertStarted(execution);
  if (execution.assembly?.endedAt) {
    throw progressError('The assembly has already ended.', Code.ASSEMBLY_ALREADY_ENDED);
  }
  const { planVersion, workItemId, startedAt, employeeId } = execution;
  assertEndsAfterStart(startedAt, endedAt);
  const planned = plannedActivityOfVersion(
    plan,
    planVersion,
    workItemId,
    PreparationStage.ASSEMBLY,
  );
  return Object.freeze({
    endedAt: new Date(endedAt),
    endedBy: String(endedBy),
    planVersion,
    differences: differencesFrom(plan, planned, {
      startedAt,
      endedAt,
      resources: employeeDifferences(planned, employeeId),
    }),
  });
}

/**
 * BCK17: starts the cooking. The Active plan may be newer than the one of the assembly, so its
 * version is kept with the record. Whether another pizza occupies the slot is not decided here:
 * it needs the state of every order.
 *
 * @param {object} input
 * @param {object|null} input.execution
 * @param {object|null} input.activePlan
 * @param {object} input.kitchen - Active kitchen configuration.
 * @param {string} input.ovenId
 * @param {number} input.slot - From 1.
 * @param {Date} input.startedAt - Server clock.
 * @param {string} input.startedBy - Authenticated user.
 * @returns {object} The cooking record, still open.
 * @throws {DomainError} with a code of ProgressErrorCode, or KITCHEN_CONFIGURATION_MISMATCH as in
 *   the start of the pizza.
 */
export function startCooking({
  execution,
  activePlan,
  kitchen,
  ovenId,
  slot,
  startedAt,
  startedBy,
}) {
  assertRecordedBy(startedAt, startedBy);
  assertStarted(execution);
  if (execution.cooking) {
    throw progressError('The cooking has already started.', Code.COOKING_ALREADY_STARTED);
  }
  const assemblyEnd = execution.assembly?.endedAt;
  if (!assemblyEnd) {
    throw progressError('The assembly has not ended yet.', Code.ASSEMBLY_NOT_ENDED);
  }
  if (startedAt.getTime() < timeOf(assemblyEnd)) {
    throw progressError('Cooking cannot start before the assembly ends.', Code.INVALID_CHRONOLOGY);
  }
  const planned = plannedActivityOf(activePlan, execution.workItemId, PreparationStage.COOKING);
  if (!planned) {
    throw progressError(
      'The Active plan does not have the cooking of this pizza.',
      Code.COOKING_NOT_IN_ACTIVE_PLAN,
    );
  }
  assertSameKitchen(activePlan, kitchen);
  assertSlotUsable(kitchen, { ovenId, slot }, startedAt);
  return Object.freeze({
    ovenId,
    slot,
    startedAt: new Date(startedAt),
    startedBy: String(startedBy),
    endedAt: null,
    endedBy: null,
    planVersion: activePlan.planVersion,
    differences: differencesFrom(activePlan, planned, {
      startedAt,
      resources: ovenDifferences(planned, { ovenId, slot }),
    }),
  });
}

/**
 * BCK17: ends the cooking. The pizza stays IN_PROGRESS until it is completed (BCK18, see
 * completePizza).
 *
 * @param {object} input
 * @param {object|null} input.execution
 * @param {object} input.plan - Plan version under which the cooking started.
 * @param {Date} input.endedAt - Server clock.
 * @param {string} input.endedBy - Authenticated user.
 * @returns {object} The cooking record, ended.
 * @throws {DomainError} with a code of ProgressErrorCode.
 */
export function endCooking({ execution, plan, endedAt, endedBy }) {
  assertRecordedBy(endedAt, endedBy);
  assertStarted(execution);
  const { cooking, workItemId } = execution;
  if (!cooking) throw progressError('The cooking has not started.', Code.COOKING_NOT_STARTED);
  if (cooking.endedAt) {
    throw progressError('The cooking has already ended.', Code.COOKING_ALREADY_ENDED);
  }
  assertEndsAfterStart(cooking.startedAt, endedAt);
  const planned = plannedActivityOfVersion(
    plan,
    cooking.planVersion,
    workItemId,
    PreparationStage.COOKING,
  );
  return Object.freeze({
    ...cooking,
    endedAt: new Date(endedAt),
    endedBy: String(endedBy),
    differences: differencesFrom(plan, planned, {
      startedAt: cooking.startedAt,
      endedAt,
      resources: ovenDifferences(planned, cooking),
    }),
  });
}

function statusOf({ startedAt, endedAt }) {
  if (endedAt) return ActivityStatus.COMPLETED;
  return startedAt ? ActivityStatus.IN_PROGRESS : ActivityStatus.PLANNED;
}

/** The start of the assembly is stored in the execution itself (BCK16). */
function recordOf(execution, stage) {
  if (stage === PreparationStage.COOKING) return execution.cooking ?? {};
  const { startedAt, startedBy, employeeId, planVersion } = execution;
  return { planVersion, ...execution.assembly, startedAt, startedBy, employeeId };
}

function resourceOf(stage, record) {
  if (!record.startedAt) return null;
  return stage === PreparationStage.ASSEMBLY
    ? Object.freeze({ employeeId: record.employeeId })
    : Object.freeze({ ovenId: record.ovenId, slot: record.slot });
}

/**
 * The two activities of an execution, assembly first, with the same shape for both. An execution
 * stored by BCK16 has its assembly in progress and its cooking still planned.
 * @param {object} execution
 */
export function activitiesOf(execution) {
  return STAGES.map((stage) => {
    const record = recordOf(execution, stage);
    return Object.freeze({
      operationId: operationIdOf(execution.id, stage),
      stage,
      status: statusOf(record),
      resource: resourceOf(stage, record),
      startedAt: record.startedAt ?? null,
      startedBy: record.startedBy ?? null,
      endedAt: record.endedAt ?? null,
      endedBy: record.endedBy ?? null,
      planVersion: record.planVersion ?? null,
      differences: record.differences ?? null,
    });
  });
}
