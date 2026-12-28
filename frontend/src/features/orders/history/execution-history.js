/** BCK18: filters and corrections of the preparation history, without React or requests. */

export const HISTORY_PAGE_SIZE = 25;
export const HISTORY_STATUSES = Object.freeze(['IN_PROGRESS', 'COMPLETED']);
/** Longest correction reason accepted by the API. */
export const REASON_MAX_LENGTH = 500;

const ORDER_ID = /^[0-9a-f]{24}$/;
const TIME_FIELDS = ['startedAt', 'endedAt'];
const FIELDS = Object.freeze({
  assembly: ['employeeId', ...TIME_FIELDS],
  cooking: ['ovenId', 'slot', ...TIME_FIELDS],
});

export const EMPTY_FILTERS = Object.freeze({
  from: '',
  to: '',
  orderId: '',
  resourceId: '',
  status: '',
});

/** Text of a `datetime-local` input (local time, to the second) as the ISO time of the API. */
const toIso = (local) => new Date(local).toISOString();

/** ISO time of the API as the text of a `datetime-local` input. */
export function toLocalInput(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 19);
}

/**
 * Query of GET /preparation-executions. An invalid filter is reported instead of being sent.
 * @returns {{params: object, errors: Record<string, {type: string}>}}
 */
export function historyQuery(filters, page = 1) {
  const { from, to, orderId, resourceId, status } = filters;
  const errors = {};
  const id = orderId.trim().toLowerCase();
  if (id && !ORDER_ID.test(id))
    errors.orderId = { type: 'string.pattern.base' };
  if (from && to && Date.parse(from) >= Date.parse(to)) {
    errors.to = { type: 'invalidPeriod' };
  }
  const params = {
    page,
    pageSize: HISTORY_PAGE_SIZE,
    ...(from ? { from: toIso(from) } : {}),
    ...(to ? { to: toIso(to) } : {}),
    ...(id ? { orderId: id } : {}),
    ...(resourceId ? { resourceId } : {}),
    ...(status ? { status } : {}),
  };
  return { params, errors };
}

/** Pages of the API in the shape that <Pagination> shows. */
export function historyPagination({ page, pageSize, total, items }, goTo) {
  const from = items.length === 0 ? 0 : (page - 1) * pageSize + 1;
  return {
    page,
    pages: Math.max(1, Math.ceil(total / pageSize)),
    total,
    from,
    to: from === 0 ? 0 : from + items.length - 1,
    goTo,
  };
}

/** @returns {{key: string, params: object}|null} Translation of a duration; null when unknown. */
export function durationText(seconds) {
  if (!Number.isFinite(seconds)) return null;
  if (seconds < 60)
    return { key: 'orders.history.seconds', params: { seconds } };
  return {
    key: 'orders.history.minutes',
    params: { minutes: Math.floor(seconds / 60), seconds: seconds % 60 },
  };
}

const activityOf = (execution, stage) =>
  execution.activities.find((item) => item.stage === stage.toUpperCase());

/** Current values of an execution as the texts of the form, by field (`assembly.startedAt`). */
export function correctionValues(execution) {
  return Object.fromEntries(
    Object.entries(FIELDS).flatMap(([stage, names]) => {
      const activity = activityOf(execution, stage);
      return names.map((name) => [
        `${stage}.${name}`,
        TIME_FIELDS.includes(name)
          ? toLocalInput(activity[name])
          : String(activity.resource[name]),
      ]);
    })
  );
}

/**
 * Body of the correction: only the fields whose text the user changed, so a time shown to the
 * second never replaces the recorded one by accident.
 * @returns {object|null} Null when nothing changed.
 */
export function correctionBody(execution, values, reason) {
  const recorded = correctionValues(execution);
  const body = { revision: execution.revision, reason: reason.trim() };
  for (const [field, value] of Object.entries(values)) {
    if (value === recorded[field]) continue;
    const [stage, name] = field.split('.');
    const isTime = TIME_FIELDS.includes(name);
    body[stage] = {
      ...body[stage],
      [name]: isTime ? toIso(value) : name === 'slot' ? Number(value) : value,
    };
  }
  return body.assembly || body.cooking ? body : null;
}

/** Refusals with their own text: orders.history.correctionErrors.<CODE>. */
const CORRECTION_ERROR_CODES = new Set([
  'PIZZA_NOT_COMPLETED',
  'EXECUTION_CHANGED',
  'CORRECTION_WITHOUT_CHANGES',
  'INVALID_CHRONOLOGY',
  'EMPLOYEE_NOT_FOUND',
  'OVEN_NOT_FOUND',
  'OVEN_SLOT_NOT_FOUND',
  'IDEMPOTENCY_KEY_REUSED',
]);

/** Translation key of a refusal, or null when the generic text of the error is enough. */
export function correctionErrorKey(error) {
  return CORRECTION_ERROR_CODES.has(error?.code)
    ? `orders.history.correctionErrors.${error.code}`
    : null;
}
