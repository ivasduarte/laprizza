/** Longest departure reason accepted by the API. */
export const REASON_MAX_LENGTH = 500;

/** Refusals of the start (BCK16) with their own text: orders.start.errors.<CODE>. */
const START_ERROR_CODES = new Set([
  'PIZZA_NOT_FOUND',
  'ORDER_NOT_STARTABLE',
  'PIZZA_NOT_QUEUED',
  'NO_ACTIVE_PLAN',
  'PIZZA_NOT_IN_ACTIVE_PLAN',
  'KITCHEN_CONFIGURATION_MISMATCH',
  'EMPLOYEE_NOT_FOUND',
  'EMPLOYEE_UNAVAILABLE',
  'EMPLOYEE_BUSY',
  'STOCK_INSUFFICIENT',
  'IDEMPOTENCY_KEY_REUSED',
]);

/** Translation key of a refusal, or null when the generic text of the error is enough. */
export function startErrorKey(error) {
  return START_ERROR_CODES.has(error?.code)
    ? `orders.start.errors.${error.code}`
    : null;
}

/** Planned assembly employee of each pizza of a plan, by work item id. */
export function plannedEmployees(plan) {
  return new Map(
    (plan?.result?.activities ?? [])
      .filter((activity) => activity.assembly?.employeeId)
      .map((activity) => [activity.pizzaId, activity.assembly.employeeId])
  );
}

/** Ids of the assembly employees of a kitchen configuration. */
export function assemblyEmployeeIds(kitchen) {
  return (kitchen?.content?.operationalResources ?? [])
    .filter((resource) => resource.type === 'ASSEMBLY_EMPLOYEE')
    .map((resource) => resource.id);
}

/**
 * Asks the API to start a pizza. The reason is only sent once the user has seen the departures
 * it explains, so a departure is never recorded without being shown first.
 *
 * @param {Function} post - postPizzaQueueWorkItemIdStart(workItemId, body, options).
 * @param {{workItemId: string, employeeId: string, idempotencyKey: string,
 *   departures?: string[], reason?: string}} input
 * @returns {Promise<{execution: object} | {departures: string[]} | {openAssemblyId: string}>} The
 *   execution, the departures from the plan that need a reason, or the pizza that the employee is
 *   still assembling. Any other refusal is thrown.
 */
export async function requestStart(
  post,
  { workItemId, employeeId, idempotencyKey, departures = [], reason = '' }
) {
  const body = { employeeId };
  if (departures.length > 0) body.reason = reason.trim();
  try {
    const execution = await post(workItemId, body, {
      headers: { 'Idempotency-Key': idempotencyKey },
    });
    return { execution };
  } catch (error) {
    const found = error?.details?.departures;
    if (error?.code === 'DEPARTURE_REASON_REQUIRED' && Array.isArray(found)) {
      return { departures: found };
    }
    if (error?.code === 'EMPLOYEE_BUSY' && error.details?.workItemId) {
      return { openAssemblyId: error.details.workItemId };
    }
    throw error;
  }
}
