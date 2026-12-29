import { QUEUE_REFRESH_MS } from './order-views.js';

/**
 * WEB10: rules to keep the pending-order feed (GET /pizza-queue) in step with the server by
 * polling (ADR-0071). Pure functions, without React, timers or requests.
 */

/** Rows the back end returns at most, without saying that it left others out. */
export const FEED_LIMIT = 500;

/** Without a successful read for three polling periods, the data is no longer current. */
export const FEED_STALE_AFTER_MS = 3 * QUEUE_REFRESH_MS;

const FIRST_RETRY_MS = 2_000;
const LAST_RETRY_MS = 60_000;
/** Client errors that a later attempt can solve: request timeout and too many requests. */
const RETRYABLE_CLIENT_ERRORS = new Set([408, 429]);

export const FeedStatus = Object.freeze({
  LIVE: 'live',
  RECONNECTING: 'reconnecting',
  STALE: 'stale',
  OFFLINE: 'offline',
});

/**
 * Network failures, timeouts and server errors are retried. Other client errors are not: a 401
 * arrives here only after the HTTP client failed to renew the session.
 */
export const isRetryable = (error) =>
  !(error?.status >= 400 && error.status < 500) ||
  RETRYABLE_CLIENT_ERRORS.has(error.status);

/**
 * Wait before the next attempt: 2, 4, 8, 16, 32 and then 60 s, of which a random part of up to
 * half is taken off, so that the clients do not all return together. Never less than the
 * Retry-After of the server.
 *
 * @param {number} failureCount - Failures in a row before this one (0 for the first).
 * @param {{retryAfterSeconds?: number|null}} [error]
 * @param {() => number} [random] - From 0 to 1.
 */
export function retryDelayMs(failureCount, error, random = Math.random) {
  const limit = Math.min(FIRST_RETRY_MS * 2 ** failureCount, LAST_RETRY_MS);
  const delay = Math.round(limit * (1 - random() / 2));
  return Math.max(delay, (error?.retryAfterSeconds ?? 0) * 1000);
}

/**
 * Pending pizzas after a read, one per work item id and by arrival. The response replaces the
 * previous list, so repeated reads and reconnections never create a second pizza.
 *
 * A full response may have left out the last pizzas: a known pizza that arrived after its last
 * row is kept and reported in `unconfirmed`, because its absence does not mean that it left.
 *
 * @param {object[]} previous - Pizzas of the previous read.
 * @param {object[]} rows - Rows of GET /pizza-queue.
 * @returns {{pizzas: object[], unconfirmed: string[]}}
 */
export function reconcileFeed(previous, rows) {
  const byId = new Map(rows.map((row) => [row.workItemId, row]));
  const unconfirmed = [];
  if (rows.length >= FEED_LIMIT) {
    const lastSeq = Math.max(...rows.map((row) => row.acceptanceSeq));
    for (const pizza of previous) {
      if (byId.has(pizza.workItemId) || pizza.acceptanceSeq <= lastSeq) {
        continue;
      }
      byId.set(pizza.workItemId, pizza);
      unconfirmed.push(pizza.workItemId);
    }
  }
  const pizzas = [...byId.values()].sort(
    (a, b) => a.acceptanceSeq - b.acceptanceSeq
  );
  return { pizzas, unconfirmed };
}

/**
 * How current the pizzas on screen are.
 *
 * @param {{lastSyncAt: number|null, error?: object|null, online: boolean, now: number}} feed -
 *   `lastSyncAt`: time (ms) of the last successful read; `error`: failure of the last attempt.
 * @returns {string|null} A value of FeedStatus, or null before the first successful read, when
 *   there is no data to describe.
 */
export function feedStatus({ lastSyncAt, error = null, online, now }) {
  if (!online) return FeedStatus.OFFLINE;
  if (!lastSyncAt) return null;
  if (now - lastSyncAt > FEED_STALE_AFTER_MS) return FeedStatus.STALE;
  if (!error) return FeedStatus.LIVE;
  // Without another attempt, nothing is reconnecting.
  return isRetryable(error) ? FeedStatus.RECONNECTING : FeedStatus.STALE;
}

/** What a list of the feed shows. */
export const FeedView = Object.freeze({
  LOADING: 'loading',
  READY: 'ready',
  FAILED: 'failed',
  /** The session ended: the application goes to the login page and comes back. */
  SESSION_EXPIRED: 'sessionExpired',
  FORBIDDEN: 'forbidden',
});

/**
 * @param {{canRead: boolean, error?: object|null, pizzas?: object[]}} feed - `pizzas`: the last
 *   ones read, if any.
 * @returns {string} A value of FeedView.
 */
export function feedView({ canRead, error = null, pizzas }) {
  if (error?.status === 401) return FeedView.SESSION_EXPIRED;
  if (!canRead || error?.status === 403) return FeedView.FORBIDDEN;
  if (error) return FeedView.FAILED;
  return pizzas ? FeedView.READY : FeedView.LOADING;
}
