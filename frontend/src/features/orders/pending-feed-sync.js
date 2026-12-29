import { isAbortError } from '../../shared/api/error-normalizer.js';
import { QUEUE_REFRESH_MS } from './order-views.js';
import { isRetryable, reconcileFeed, retryDelayMs } from './pending-feed.js';

/**
 * WEB10: reads the pending-order feed, reconciles each answer with the pizzas already known and
 * says when to read again: every 10 s, or with a growing wait after failures in a row (ADR-0071).
 * It has no timers: the caller keeps them.
 *
 * @param {{read: (signal?: AbortSignal) => Promise<object[]>, random?: () => number}} deps
 */
export function createFeedSync({ read, random }) {
  let failures = 0;
  let last = { error: null, waitMs: QUEUE_REFRESH_MS };

  return {
    /** @param {object[]} [known] - Pizzas of the previous read. */
    async read(known = [], signal) {
      try {
        const { pizzas } = reconcileFeed(known, await read(signal));
        failures = 0;
        return pizzas;
      } catch (error) {
        // A cancelled read says nothing about the connection.
        if (isAbortError(error)) throw error;
        const retried = isRetryable(error);
        last = {
          error,
          waitMs: retried && retryDelayMs(failures, error, random),
        };
        failures = retried ? failures + 1 : 0;
        throw error;
      }
    },

    /**
     * Wait until the next read, false when it would give the same refusal. The wait is chosen once
     * per failure, so asking again does not move it.
     */
    nextReadMs(error) {
      if (!error) return QUEUE_REFRESH_MS;
      if (error === last.error) return last.waitMs;
      return isRetryable(error) && QUEUE_REFRESH_MS;
    },

    lastError: () => last.error,
  };
}
