/**
 * Automatic generation of preparation plans. Time is divided into slots of
 * `planIntervalSeconds`, aligned to UTC; while the Manager has the option on,
 * a PROPOSED plan is generated at the start of each slot in which orders are waiting.
 * Plans are never saved or activated automatically.
 */
export const DEFAULT_PLAN_INTERVAL_SECONDS = 60;

export const GENERATION_RECORD_RETENTION_SECONDS = 24 * 60 * 60;

export const GenerationStatus = Object.freeze({
  RUNNING: 'RUNNING',
  CREATED: 'CREATED',
  FAILED: 'FAILED',
  // The option was turned off while the calculation was running: its result is not stored.
  DISCARDED: 'DISCARDED',
});

const FINAL_STATUSES = Object.freeze([
  GenerationStatus.CREATED,
  GenerationStatus.FAILED,
  GenerationStatus.DISCARDED,
]);

const isValidDate = (value) => value instanceof Date && !Number.isNaN(value.getTime());

function intervalMs(intervalSeconds) {
  if (!Number.isInteger(intervalSeconds) || intervalSeconds <= 0) {
    throw new Error('The plan interval must be a positive whole number of seconds.');
  }
  return intervalSeconds * 1000;
}

function requireDate(at, name) {
  if (!isValidDate(at)) throw new Error(`${name} must be a valid date.`);
  return at;
}

/**
 * Start of the slot that contains 'at'.
 * With the default interval, a slot starts every full minute.
 *
 * @param {Date} at
 * @param {number} [intervalSeconds]
 * @returns {Date}
 */
export function slotStart(at, intervalSeconds = DEFAULT_PLAN_INTERVAL_SECONDS) {
  const ms = intervalMs(intervalSeconds);
  const time = requireDate(at, 'at').getTime();
  return new Date(Math.floor(time / ms) * ms);
}

/**
 * The first slot that starts strictly after 'now': after the option is turned on,
 * the first plan can be generated at the next slot.
 *
 * @param {Date} now
 * @param {number} [intervalSeconds]
 * @returns {Date}
 */
export function nextSlotAt(now, intervalSeconds = DEFAULT_PLAN_INTERVAL_SECONDS) {
  return new Date(slotStart(now, intervalSeconds).getTime() + intervalMs(intervalSeconds));
}

/**
 * When the record of a slot may be deleted: 24 hours after the slot ends.
 *
 * @param {Date} generationSlot
 * @param {number} [intervalSeconds]
 * @returns {Date}
 */
export function recordExpiresAt(generationSlot, intervalSeconds = DEFAULT_PLAN_INTERVAL_SECONDS) {
  const end = requireDate(generationSlot, 'generationSlot').getTime() + intervalMs(intervalSeconds);
  return new Date(end + GENERATION_RECORD_RETENTION_SECONDS * 1000);
}

export function isFinished(status) {
  return FINAL_STATUSES.includes(status);
}

/** Only a RUNNING generation can end, and only once. */
export function canFinish(from, to) {
  return from === GenerationStatus.RUNNING && FINAL_STATUSES.includes(to);
}

/** The option is always off when the backend starts, whatever it was before. */
export function initialOption() {
  return Object.freeze({ enabled: false, changedAt: null, changedBy: null });
}

/**
 * Turns the option on or off.
 * Repeating the current value changes nothing.
 *
 * @param {{enabled: boolean, changedAt: Date|null, changedBy: string|null}} current
 * @param {{enabled: boolean, by: string, at: Date}} change
 * @returns {{changed: boolean, option: object, previous: object}}
 */
export function changeOption(current, { enabled, by, at }) {
  if (typeof enabled !== 'boolean') throw new Error('enabled must be true or false.');
  if (current.enabled === enabled) return { changed: false, option: current, previous: current };
  if (!by) throw new Error('The author of the change is required.');
  const option = Object.freeze({ enabled, changedAt: requireDate(at, 'at'), changedBy: by });
  return { changed: true, option, previous: current };
}
