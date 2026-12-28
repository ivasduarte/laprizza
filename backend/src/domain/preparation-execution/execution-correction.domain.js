import { DomainError } from '../domain-error.js';
import { OperationalResourceType } from '../kitchen-configuration/kitchen-configuration.domain.js';
import { endAssembly, endCooking, ProgressErrorCode } from './activity-progress.domain.js';
import { ExecutionErrorCode } from './preparation-execution.domain.js';

export const MAX_CORRECTION_REASON_LENGTH = 500;

export const CorrectionErrorCode = Object.freeze({
  PIZZA_NOT_COMPLETED: 'PIZZA_NOT_COMPLETED',
  CORRECTION_REASON_REQUIRED: 'CORRECTION_REASON_REQUIRED',
  CORRECTION_WITHOUT_CHANGES: 'CORRECTION_WITHOUT_CHANGES',
});

/** Correctable fields and where the execution stores them. The users are never correctable. */
const STORED_PATHS = Object.freeze({
  'assembly.employeeId': 'employeeId',
  'assembly.startedAt': 'startedAt',
  'assembly.endedAt': 'assembly.endedAt',
  'cooking.ovenId': 'cooking.ovenId',
  'cooking.slot': 'cooking.slot',
  'cooking.startedAt': 'cooking.startedAt',
  'cooking.endedAt': 'cooking.endedAt',
});
export const CORRECTABLE_FIELDS = Object.freeze(Object.keys(STORED_PATHS));

const valueAt = (source, path) => path.split('.').reduce((value, key) => value?.[key], source);
const isTime = (field) => field.endsWith('At');
const timeOf = (value) => new Date(value).getTime();

const invalidChronology = (message) =>
  new DomainError(message, ProgressErrorCode.INVALID_CHRONOLOGY);

const resourcesOf = (plan, type) =>
  (plan?.input?.snapshot?.kitchenConfiguration?.operationalResources ?? []).filter(
    (resource) => resource.type === type,
  );

/** The resource must exist in the kitchen of the plan. Its availability is not checked: a
 * correction records what really happened. */
function assertResourcesExist(changed, value, { assemblyPlan, cookingPlan }) {
  if (changed.has('assembly.employeeId')) {
    const employees = resourcesOf(assemblyPlan, OperationalResourceType.ASSEMBLY_EMPLOYEE);
    if (!employees.some(({ id }) => id === value('assembly.employeeId'))) {
      throw new DomainError('Assembly employee not found.', ExecutionErrorCode.EMPLOYEE_NOT_FOUND);
    }
  }
  if (changed.has('cooking.ovenId') || changed.has('cooking.slot')) {
    const oven = resourcesOf(cookingPlan, OperationalResourceType.OVEN).find(
      ({ id }) => id === value('cooking.ovenId'),
    );
    if (!oven) throw new DomainError('Oven not found.', ProgressErrorCode.OVEN_NOT_FOUND);
    const slot = value('cooking.slot');
    if (!Number.isInteger(slot) || slot < 1 || slot > oven.capacity) {
      throw new DomainError(
        'The oven does not have this slot.',
        ProgressErrorCode.OVEN_SLOT_NOT_FOUND,
      );
    }
  }
}

/** Submission <= assembly < end <= cooking < end <= completion. endAssembly and endCooking check
 * that each activity ends after it starts. */
function assertChronology(value, { enqueuedAt, completedAt }) {
  if (timeOf(value('assembly.startedAt')) < timeOf(enqueuedAt)) {
    throw invalidChronology('The assembly cannot start before the order was submitted.');
  }
  if (timeOf(value('cooking.startedAt')) < timeOf(value('assembly.endedAt'))) {
    throw invalidChronology('Cooking cannot start before the assembly ends.');
  }
  if (timeOf(value('cooking.endedAt')) > timeOf(completedAt)) {
    throw invalidChronology('Cooking cannot end after the pizza was completed.');
  }
}

/**
 * BCK18: corrects the recorded times and resources of a completed pizza. Pure: it returns the
 * old and new values and what to store. The differences from the plan are calculated again with
 * the plan versions already recorded; the plan, the pizza status, the order and the departures
 * declared at the start never change.
 *
 * @param {object} input
 * @param {object} input.execution - Stored execution, with its `workItemId`.
 * @param {Date} input.enqueuedAt - When the pizza entered the queue.
 * @param {object} input.assemblyPlan - Plan version of the assembly.
 * @param {object} input.cookingPlan - Plan version of the cooking.
 * @param {{assembly?: object, cooking?: object}} input.corrections - New values.
 * @param {string} input.reason
 * @returns {{reason: string, changes: {field: string, from: any, to: any}[],
 *   values: Record<string, any>}} `values` by path inside the stored execution.
 * @throws {DomainError} with a code of CorrectionErrorCode, ProgressErrorCode or
 *   ExecutionErrorCode.
 */
export function correctExecution({
  execution,
  enqueuedAt,
  assemblyPlan,
  cookingPlan,
  corrections,
  reason,
}) {
  const completedAt = execution.completion?.completedAt;
  if (!completedAt) {
    throw new DomainError(
      'Only a completed pizza can be corrected.',
      CorrectionErrorCode.PIZZA_NOT_COMPLETED,
    );
  }
  const trimmed = typeof reason === 'string' ? reason.trim() : '';
  if (!trimmed) {
    throw new DomainError(
      'A reason is required to correct an execution.',
      CorrectionErrorCode.CORRECTION_REASON_REQUIRED,
    );
  }

  const currentOf = (field) => valueAt(execution, STORED_PATHS[field]);
  const value = (field) => valueAt(corrections, field) ?? currentOf(field);
  const comparable = (field, raw) => (isTime(field) ? timeOf(raw) : raw);
  const changes = CORRECTABLE_FIELDS.filter(
    (field) => comparable(field, value(field)) !== comparable(field, currentOf(field)),
  ).map((field) => Object.freeze({ field, from: currentOf(field), to: value(field) }));
  if (changes.length === 0) {
    throw new DomainError(
      'The correction does not change any value.',
      CorrectionErrorCode.CORRECTION_WITHOUT_CHANGES,
    );
  }

  const changed = new Set(changes.map(({ field }) => field));
  assertResourcesExist(changed, value, { assemblyPlan, cookingPlan });
  assertChronology(value, { enqueuedAt, completedAt });

  // The end of each activity is decided again by the rules of BCK17, over the corrected start.
  const assembly = endAssembly({
    execution: {
      ...execution,
      startedAt: value('assembly.startedAt'),
      employeeId: value('assembly.employeeId'),
      assembly: null,
    },
    plan: assemblyPlan,
    endedAt: new Date(value('assembly.endedAt')),
    endedBy: execution.assembly.endedBy,
  });
  const cooking = endCooking({
    execution: {
      ...execution,
      cooking: {
        ...execution.cooking,
        ovenId: value('cooking.ovenId'),
        slot: value('cooking.slot'),
        startedAt: value('cooking.startedAt'),
        endedAt: null,
      },
    },
    plan: cookingPlan,
    endedAt: new Date(value('cooking.endedAt')),
    endedBy: execution.cooking.endedBy,
  });

  const values = Object.fromEntries(changes.map(({ field, to }) => [STORED_PATHS[field], to]));
  const stageChanged = (stage) => changes.some(({ field }) => field.startsWith(`${stage}.`));
  if (stageChanged('assembly')) values['assembly.differences'] = assembly.differences;
  if (stageChanged('cooking')) values['cooking.differences'] = cooking.differences;
  return Object.freeze({
    reason: trimmed,
    changes: Object.freeze(changes),
    values: Object.freeze(values),
  });
}
