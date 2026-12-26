import { DomainError } from '../domain-error.js';
import { OperationalResourceType } from '../kitchen-configuration/kitchen-configuration.domain.js';
import { OrderStatus, WORK_ITEM_TRANSITIONS, WorkItemStatus } from '../orders/order.domain.js';
import {
  activityWindows,
  pizzaIdsOf,
  resourceStateAt,
} from '../plan-amendment/plan-amendment.domain.js';
import { PlanStatus } from '../preparation-plan/preparation-plan.domain.js';

/** One code per refusal of a start (BCK16). */
export const ExecutionErrorCode = Object.freeze({
  PIZZA_NOT_QUEUED: 'PIZZA_NOT_QUEUED',
  ORDER_NOT_STARTABLE: 'ORDER_NOT_STARTABLE',
  NO_ACTIVE_PLAN: 'NO_ACTIVE_PLAN',
  PIZZA_NOT_IN_ACTIVE_PLAN: 'PIZZA_NOT_IN_ACTIVE_PLAN',
  EMPLOYEE_NOT_FOUND: 'EMPLOYEE_NOT_FOUND',
  EMPLOYEE_UNAVAILABLE: 'EMPLOYEE_UNAVAILABLE',
  DEPARTURE_REASON_REQUIRED: 'DEPARTURE_REASON_REQUIRED',
  REASON_TOO_LONG: 'REASON_TOO_LONG',
});

/** How a start can differ from the Active plan. */
export const DepartureType = Object.freeze({
  EMPLOYEE: 'EMPLOYEE',
  ORDER: 'ORDER',
  START_TIME: 'START_TIME',
});

export const MAX_REASON_LENGTH = 500;

/** Order states in which a waiting pizza can start. */
const STARTABLE_ORDER_STATUSES = Object.freeze([OrderStatus.CONFIRMED, OrderStatus.IN_PREPARATION]);

/** A refused start. `details` holds the data that explains the refusal. */
export class ExecutionStartError extends DomainError {
  constructor(message, code, details = null) {
    super(message, code);
    this.name = 'ExecutionStartError';
    this.details = details;
  }
}

const refuse = (message, code, details) => new ExecutionStartError(message, code, details);

const isValidDate = (value) => value instanceof Date && !Number.isNaN(value.getTime());
const isNonBlankString = (value) => typeof value === 'string' && value.trim().length > 0;

const assemblyWindowsOf = (plan) =>
  activityWindows(plan).filter((window) => window.stage === 'assembly');

function assertPizzaCanStart({ id, status, orderStatus }) {
  if (!WORK_ITEM_TRANSITIONS[status]?.includes(WorkItemStatus.IN_PROGRESS)) {
    throw refuse('Only a queued pizza can start.', ExecutionErrorCode.PIZZA_NOT_QUEUED, {
      workItemId: id,
      status,
    });
  }
  if (!STARTABLE_ORDER_STATUSES.includes(orderStatus)) {
    throw refuse(
      'The state of the order does not allow its pizzas to start.',
      ExecutionErrorCode.ORDER_NOT_STARTABLE,
      { workItemId: id, orderStatus },
    );
  }
}

/** The planned assembly of the pizza in the Active plan. */
function plannedAssemblyOf(workItemId, activePlan) {
  if (activePlan?.status !== PlanStatus.ACTIVE) {
    throw refuse('There is no active preparation plan.', ExecutionErrorCode.NO_ACTIVE_PLAN);
  }
  const planned = pizzaIdsOf(activePlan).includes(workItemId)
    ? assemblyWindowsOf(activePlan).find((window) => window.pizzaId === workItemId)
    : undefined;
  if (!planned) {
    throw refuse(
      'The pizza is not in the active preparation plan.',
      ExecutionErrorCode.PIZZA_NOT_IN_ACTIVE_PLAN,
      { workItemId, planVersion: activePlan.planVersion },
    );
  }
  return planned;
}

function assertEmployeeCanStart(employeeId, { operationalResources, overrides }, startedAt) {
  const employee = operationalResources.find(
    ({ id, type }) => id === employeeId && type === OperationalResourceType.ASSEMBLY_EMPLOYEE,
  );
  if (!employee) {
    throw refuse(
      'The employee is not an assembly employee of the kitchen.',
      ExecutionErrorCode.EMPLOYEE_NOT_FOUND,
      { employeeId },
    );
  }
  if (!resourceStateAt(employee, overrides, startedAt).available) {
    throw refuse(
      'The employee is not available at the start time.',
      ExecutionErrorCode.EMPLOYEE_UNAVAILABLE,
      { employeeId },
    );
  }
}

/**
 * Departures of a start from the plan:
 * - EMPLOYEE: the pizza is prepared by another employee;
 * - ORDER: pizzas planned earlier for the same planned employee are still waiting. Employees work
 *   in parallel, so the pizzas planned for the others do not count;
 * - START_TIME: the start is earlier or later than planned by more than the tolerance.
 */
function detectDepartures({
  planned,
  activePlan,
  workItemStates,
  employeeId,
  startedAt,
  startToleranceSeconds,
}) {
  const departures = [];
  if (employeeId !== planned.resourceId) {
    departures.push({
      type: DepartureType.EMPLOYEE,
      plannedEmployeeId: planned.resourceId,
      actualEmployeeId: employeeId,
    });
  }

  const waiting = new Set(
    workItemStates
      .filter(
        (item) =>
          item.status === WorkItemStatus.QUEUED &&
          STARTABLE_ORDER_STATUSES.includes(item.orderStatus),
      )
      .map((item) => item.id),
  );
  const skipped = assemblyWindowsOf(activePlan)
    .filter(
      (window) =>
        window.resourceId === planned.resourceId &&
        window.start < planned.start &&
        waiting.has(window.pizzaId),
    )
    .sort((a, b) => a.start - b.start)
    .map((window) => window.pizzaId);
  if (skipped.length > 0) {
    departures.push({ type: DepartureType.ORDER, skippedWorkItemIds: skipped });
  }

  const differenceSeconds = (startedAt.getTime() - planned.start.getTime()) / 1000;
  if (Math.abs(differenceSeconds) > startToleranceSeconds) {
    departures.push({
      type: DepartureType.START_TIME,
      plannedStartAt: planned.start,
      actualStartAt: startedAt,
      differenceSeconds,
    });
  }
  return departures;
}

/** The trimmed reason, or null. A start that follows the plan may still carry one. */
function validateReason(reason, departures) {
  const text = isNonBlankString(reason) ? reason.trim() : null;
  if (text === null && departures.length > 0) {
    throw refuse(
      'A start that departs from the plan needs a reason.',
      ExecutionErrorCode.DEPARTURE_REASON_REQUIRED,
      { departures },
    );
  }
  if (text !== null && text.length > MAX_REASON_LENGTH) {
    throw refuse(
      `The reason can have at most ${MAX_REASON_LENGTH} characters.`,
      ExecutionErrorCode.REASON_TOO_LONG,
      { maxLength: MAX_REASON_LENGTH },
    );
  }
  return text;
}

/**
 * Starts the preparation of one pizza (BCK16): checks that it can start, compares the start with
 * the Active plan and builds the execution record. Nothing is stored or changed here.
 *
 * `responsibleUserId` is the account that starts the pizza and `employeeId` the kitchen resource
 * that prepares it: there is no link between the two.
 *
 * @param {{
 *   id: string,
 *   workItem: {id: string, status: string, orderStatus: string},
 *   workItemStates: {id: string, status: string, orderStatus: string}[],
 *   activePlan: object|null,
 *   kitchen: {operationalResources?: object[], resourceAvailabilityOverrides?: object[]},
 *   employeeId: string,
 *   responsibleUserId: string,
 *   startedAt: Date,
 *   startToleranceSeconds: number,
 *   reason?: string|null,
 * }} input - workItemStates: current states of the pizzas of the plan. startToleranceSeconds: no
 *   default, because the team has not decided the value yet; a difference equal to it is accepted.
 * @returns {{id: string, workItemId: string, planVersion: number, startedAt: Date,
 *   responsibleUserId: string, employeeId: string, departures: object[], reason: string|null}}
 * @throws {ExecutionStartError}
 */
export function startExecution({
  id,
  workItem,
  workItemStates,
  activePlan,
  kitchen,
  employeeId,
  responsibleUserId,
  startedAt,
  startToleranceSeconds,
  reason = null,
}) {
  if (!isNonBlankString(id)) throw new Error('An execution needs an id.');
  if (!isNonBlankString(responsibleUserId)) {
    throw new Error('An execution needs its responsible user.');
  }
  if (!isValidDate(startedAt)) throw new Error('startedAt must be a valid date.');
  if (!Number.isFinite(startToleranceSeconds) || startToleranceSeconds < 0) {
    throw new Error('startToleranceSeconds must be a number of seconds, zero or more.');
  }

  assertPizzaCanStart(workItem);
  const planned = plannedAssemblyOf(workItem.id, activePlan);
  assertEmployeeCanStart(
    employeeId,
    {
      operationalResources: kitchen.operationalResources ?? [],
      overrides: kitchen.resourceAvailabilityOverrides ?? [],
    },
    startedAt,
  );

  const departures = detectDepartures({
    planned,
    activePlan,
    workItemStates,
    employeeId,
    startedAt,
    startToleranceSeconds,
  });
  return {
    id,
    workItemId: workItem.id,
    planVersion: activePlan.planVersion,
    startedAt,
    responsibleUserId,
    employeeId,
    departures,
    reason: validateReason(reason, departures),
  };
}
