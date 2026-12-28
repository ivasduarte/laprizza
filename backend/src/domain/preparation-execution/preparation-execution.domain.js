import { DomainError } from '../domain-error.js';
import { OperationalResourceType } from '../kitchen-configuration/kitchen-configuration.domain.js';
import {
  deriveOrderStatus,
  OrderStatus,
  WORK_ITEM_TRANSITIONS,
  WorkItemStatus,
} from '../orders/order.domain.js';
import { pizzaIdsOf, resourceStateAt } from '../plan-amendment/plan-amendment.domain.js';

export const MAX_DEPARTURE_REASON_LENGTH = 500;

/** Team decision: no project document sets it. Longer deviations are departures from the plan. */
export const DEFAULT_START_TOLERANCE_MINUTES = 2;

export const Departure = Object.freeze({
    DIFFERENT_EMPLOYEE: 'DIFFERENT_EMPLOYEE',
    DIFFERENT_ORDER: 'DIFFERENT_ORDER',
    OUTSIDE_TIME_TOLERANCE: 'OUTSIDE_TIME_TOLERANCE',
});

export const ExecutionErrorCode = Object.freeze({
    PIZZA_NOT_FOUND: 'PIZZA_NOT_FOUND',
    ORDER_NOT_STARTABLE: 'ORDER_NOT_STARTABLE',
    PIZZA_NOT_QUEUED: 'PIZZA_NOT_QUEUED',
    NO_ACTIVE_PLAN: 'NO_ACTIVE_PLAN',
    PIZZA_NOT_IN_ACTIVE_PLAN: 'PIZZA_NOT_IN_ACTIVE_PLAN',
    KITCHEN_CONFIGURATION_MISMATCH: 'KITCHEN_CONFIGURATION_MISMATCH',
    EMPLOYEE_NOT_FOUND: 'EMPLOYEE_NOT_FOUND',
    EMPLOYEE_UNAVAILABLE: 'EMPLOYEE_UNAVAILABLE',
    EMPLOYEE_BUSY: 'EMPLOYEE_BUSY',
    DEPARTURE_REASON_REQUIRED: 'DEPARTURE_REASON_REQUIRED',
    DEPARTURE_REASON_TOO_LONG: 'DEPARTURE_REASON_TOO_LONG',
});

export const STARTABLE_ORDER_STATUSES = Object.freeze([OrderStatus.CONFIRMED, OrderStatus.IN_PREPARATION]);

const executionError = (message, code) => new DomainError(message, code);

function assertPizzaIsStartable(order, workItemId) {
    const workItem = order?.workItems?.find((item) => item.id === workItemId);
    if(!workItem) throw executionError('Pizza not found in order', ExecutionErrorCode.PIZZA_NOT_FOUND);
    if(!STARTABLE_ORDER_STATUSES.includes(order.status)) throw executionError(`A ${order.status} order cannot start preparation.`, ExecutionErrorCode.ORDER_NOT_STARTABLE);
    if (!WORK_ITEM_TRANSITIONS[workItem.status]?.includes(WorkItemStatus.IN_PROGRESS)) throw executionError('Only a waiting pizza can be started.', ExecutionErrorCode.PIZZA_NOT_QUEUED);
}

function plannedAssemblyOf(activePlan, workItemId) {
  if (!activePlan) {
    throw executionError('There is no Active plan.', ExecutionErrorCode.NO_ACTIVE_PLAN);
  }
  const activity = pizzaIdsOf(activePlan).includes(workItemId)
    ? activePlan.result?.activities?.find((candidate) => candidate.pizzaId === workItemId)
    : null;
  if (!activity?.assembly) {
    throw executionError(
      'The pizza is not part of the Active plan.',
      ExecutionErrorCode.PIZZA_NOT_IN_ACTIVE_PLAN,
    );
  }
  return activity.assembly;
}

/** BCK14: execution requires the configuration the plan was calculated with. */
export function assertSameKitchen(activePlan, kitchen) {
  const planned = activePlan.input?.snapshot?.kitchenConfiguration;
  if (
    !planned ||
    !kitchen ||
    String(planned.id) !== String(kitchen.id) ||
    planned.resourceConfigVersion !== kitchen.resourceConfigVersion
  ) {
    throw executionError(
      'The kitchen configuration does not match the Active plan; replan first.',
      ExecutionErrorCode.KITCHEN_CONFIGURATION_MISMATCH,
    );
  }
}

function assertEmployeeAvailable(kitchen, employeeId, at) {
  const employee = kitchen.operationalResources?.find(
    (resource) =>
      resource.id === employeeId && resource.type === OperationalResourceType.ASSEMBLY_EMPLOYEE,
  );
  if (!employee) {
    throw executionError('Assembly employee not found.', ExecutionErrorCode.EMPLOYEE_NOT_FOUND);
  }
  if (!resourceStateAt(employee, kitchen.resourceAvailabilityOverrides ?? [], at).available) {
    throw executionError(
      'The assembly employee is not available.',
      ExecutionErrorCode.EMPLOYEE_UNAVAILABLE,
    );
  }
}

/** BCK17: one employee assembles one pizza at a time. The refusal says which one is open. */
function assertEmployeeFree(employeeId, openAssemblyId) {
  if (!openAssemblyId) return;
  const error = executionError(
    'The assembly employee has another open assembly.',
    ExecutionErrorCode.EMPLOYEE_BUSY,
  );
  error.openAssembly = { employeeId, workItemId: openAssemblyId };
  throw error;
}

/** True when a waiting pizza of the same planned employee should have been started first. */
function jumpsTheQueue(activePlan, planned, queuedPizzaIds) {
  return activePlan.result.activities.some(
    ({ pizzaId, assembly }) =>
      assembly?.employeeId === planned.employeeId &&
      assembly.startOffset < planned.startOffset &&
      queuedPizzaIds.has(pizzaId),
  );
}

function detectDepartures({
  activePlan,
  planned,
  employeeId,
  queuedPizzaIds,
  startedAt,
  toleranceSeconds,
}) {
  const plannedStart = new Date(activePlan.planOrigin).getTime() + planned.startOffset * 1000;
  const departures = [];
  if (employeeId !== planned.employeeId) departures.push(Departure.DIFFERENT_EMPLOYEE);
  if (jumpsTheQueue(activePlan, planned, queuedPizzaIds)) {
    departures.push(Departure.DIFFERENT_ORDER);
  }
  if (Math.abs(startedAt.getTime() - plannedStart) > toleranceSeconds * 1000) {
    departures.push(Departure.OUTSIDE_TIME_TOLERANCE);
  }
  return departures;
}

/** The reason to store: required with departures, ignored without them. */
function departureReason(reason, departures) {
  if (departures.length === 0) return null;
  const trimmed = typeof reason === 'string' ? reason.trim() : '';
  if (!trimmed) {
    const error = executionError(
      'A reason is required to depart from the plan.',
      ExecutionErrorCode.DEPARTURE_REASON_REQUIRED,
    );
    error.departures = departures;
    throw error;
  }
  if (trimmed.length > MAX_DEPARTURE_REASON_LENGTH) {
    throw executionError(
      `The reason can have at most ${MAX_DEPARTURE_REASON_LENGTH} characters.`,
      ExecutionErrorCode.DEPARTURE_REASON_TOO_LONG,
    );
  }
  return trimmed;
}

/**
 * Order status once the given pizza is IN_PROGRESS. For a startable order it is always
 * IN_PREPARATION, whatever the other pizzas are doing, so an order read before a concurrent
 * start of another pizza still gives the right status.
 */
export function orderStatusAfterStart(order, workItemId) {
  return deriveOrderStatus({
    status: order.status,
    workItems: order.workItems.map((item) =>
      item.id === workItemId ? { ...item, status: WorkItemStatus.IN_PROGRESS } : item,
    ),
  });
}

/**
 * BCK16: the record of a pizza preparation start. Pure: it changes neither the order nor the
 * stock. `startedBy` (authenticated user) and `employeeId` (kitchen resource) are independent.
 *
 * @param {object} input
 * @param {string} input.id - Unique execution id.
 * @param {string} input.workItemId
 * @param {{status: string, workItems: {id: string, status: string}[]}} input.order
 * @param {object|null} input.activePlan - Plan pointed at by the control document.
 * @param {object} input.kitchen - Active kitchen configuration.
 * @param {Set<string>} input.queuedPizzaIds - Pizzas still waiting, across all orders.
 * @param {string} input.employeeId - Assembly employee who actually prepares the pizza.
 * @param {string|null} [input.openAssemblyId] - Pizza that the employee is still assembling.
 * @param {string} input.startedBy
 * @param {Date} input.startedAt - Server clock.
 * @param {number} input.toleranceSeconds - Accepted deviation from the planned start.
 * @param {string} [input.reason]
 * @throws {DomainError} with a code of ExecutionErrorCode.
 */
export function createExecution({
  id,
  workItemId,
  order,
  activePlan,
  kitchen,
  queuedPizzaIds,
  employeeId,
  openAssemblyId = null,
  startedBy,
  startedAt,
  toleranceSeconds,
  reason,
}) {
  // Wiring mistakes, not business refusals: fail loudly instead of hiding a departure.
  if (!id || !startedBy) throw new Error('An execution needs its id and responsible user.');
  if (!(startedAt instanceof Date) || Number.isNaN(startedAt.getTime())) {
    throw new Error('startedAt must be a valid date.');
  }
  if (!Number.isFinite(toleranceSeconds) || toleranceSeconds < 0) {
    throw new Error('toleranceSeconds must be zero or a positive number.');
  }

  assertPizzaIsStartable(order, workItemId);
  const planned = plannedAssemblyOf(activePlan, workItemId);
  assertSameKitchen(activePlan, kitchen);
  assertEmployeeAvailable(kitchen, employeeId, startedAt);
  assertEmployeeFree(employeeId, openAssemblyId);

  const departures = detectDepartures({
    activePlan,
    planned,
    employeeId,
    queuedPizzaIds,
    startedAt,
    toleranceSeconds,
  });

  return Object.freeze({
    id: String(id),
    workItemId,
    planVersion: activePlan.planVersion,
    startedAt: new Date(startedAt),
    startedBy: String(startedBy),
    employeeId,
    departures: Object.freeze(departures),
    reason: departureReason(reason, departures),
  });
}