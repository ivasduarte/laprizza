import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  FEED_LIMIT,
  FEED_STALE_AFTER_MS,
  FeedStatus,
  FeedView,
  feedStatus,
  feedView,
  isRetryable,
  reconcileFeed,
  retryDelayMs,
} from '../../src/features/orders/pending-feed.js';
import { pendingFeedMessages } from '../../src/shared/i18n/pending-feed-messages.js';
import { ApiError } from '../../src/shared/api/http-client.js';

const failure = (status, options = {}) =>
  new ApiError('failed', { status, ...options });
const row = (seq, overrides = {}) => ({
  workItemId: `order-${seq}-1-1`,
  acceptanceSeq: seq,
  status: 'QUEUED',
  ...overrides,
});
const rows = (from, count) =>
  Array.from({ length: count }, (_, index) => row(from + index));
const ids = (pizzas) => pizzas.map(({ workItemId }) => workItemId);

describe('Pending-order feed: retry (WEB10)', () => {
  it('retries network failures, timeouts, server errors, 408 and 429', () => {
    for (const status of [0, 408, 429, 500, 502, 503, 504]) {
      assert.equal(isRetryable(failure(status)), true, String(status));
    }
  });

  it('does not retry a refused session, permission or request', () => {
    for (const status of [400, 401, 403, 404]) {
      assert.equal(isRetryable(failure(status)), false, String(status));
    }
  });

  it('doubles the wait from 2 s up to 60 s', () => {
    const random = mock.fn(() => 0);
    const waits = [0, 1, 2, 3, 4, 5, 6, 50].map((count) =>
      retryDelayMs(count, failure(503), random)
    );
    assert.deepEqual(
      waits,
      [2_000, 4_000, 8_000, 16_000, 32_000, 60_000, 60_000, 60_000]
    );
    assert.equal(random.mock.callCount(), waits.length);
  });

  it('takes off a random part of up to half of the wait', () => {
    assert.equal(
      retryDelayMs(
        2,
        null,
        mock.fn(() => 0.5)
      ),
      6_000
    );
    assert.equal(
      retryDelayMs(
        2,
        null,
        mock.fn(() => 1)
      ),
      4_000
    );
  });

  it('never returns before the Retry-After of the server', () => {
    const random = mock.fn(() => 0);
    const limited = failure(429, { retryAfterSeconds: 90 });
    assert.equal(retryDelayMs(0, limited, random), 90_000);
    const short = failure(503, { retryAfterSeconds: 1 });
    assert.equal(retryDelayMs(3, short, random), 16_000);
  });
});

describe('Pending-order feed: deduplication (WEB10)', () => {
  it('gives the same pizzas when the same response is repeated', () => {
    const first = reconcileFeed([], rows(1, 3));
    const second = reconcileFeed(first.pizzas, rows(1, 3));
    assert.deepEqual(second, first);
    assert.equal(second.pizzas.length, 3);
  });

  it('updates, adds and removes pizzas after a reconnection', () => {
    const started = row(2, { status: 'IN_PROGRESS' });
    const { pizzas, unconfirmed } = reconcileFeed(rows(1, 3), [
      started,
      row(3),
      row(4),
    ]);
    assert.deepEqual(pizzas, [started, row(3), row(4)]);
    assert.deepEqual(unconfirmed, []);
  });

  it('keeps one pizza when a response repeats its id', () => {
    const latest = row(1, { status: 'IN_PROGRESS' });
    assert.deepEqual(reconcileFeed([], [row(1), latest]).pizzas, [latest]);
  });

  it('orders the pizzas by arrival and leaves the inputs unchanged', () => {
    const previous = Object.freeze(rows(1, 2));
    const response = Object.freeze([row(3), row(1), row(2)]);
    assert.deepEqual(reconcileFeed(previous, response).pizzas, rows(1, 3));
  });

  it('empties the list when the server has no pending pizza', () => {
    assert.deepEqual(reconcileFeed(rows(1, 2), []), {
      pizzas: [],
      unconfirmed: [],
    });
  });

  it('keeps, as unconfirmed, the pizzas after the end of a full response', () => {
    // 1 left the queue; 502 arrived after the last row (501), so nothing is known about it.
    const previous = [row(1), row(2), row(502)];
    const { pizzas, unconfirmed } = reconcileFeed(
      previous,
      rows(2, FEED_LIMIT)
    );
    assert.deepEqual(unconfirmed, ids([row(502)]));
    assert.equal(pizzas.length, FEED_LIMIT + 1);
    assert.equal(ids(pizzas).includes(row(1).workItemId), false);
    assert.deepEqual(pizzas.at(-1), row(502));
  });
});

describe('Pending-order feed: stale data (WEB10)', () => {
  const now = Date.parse('2026-12-28T15:00:00Z');
  const status = (overrides = {}) =>
    feedStatus({ lastSyncAt: now, online: true, now, ...overrides });

  it('is live up to 30 s after the last successful read, then stale', () => {
    assert.equal(FEED_STALE_AFTER_MS, 30_000);
    assert.equal(status(), FeedStatus.LIVE);
    assert.equal(status({ lastSyncAt: now - 30_000 }), FeedStatus.LIVE);
    assert.equal(status({ lastSyncAt: now - 30_001 }), FeedStatus.STALE);
  });

  it('is reconnecting while a failure is retried and the data is recent', () => {
    const error = failure(503);
    assert.equal(status({ error }), FeedStatus.RECONNECTING);
    assert.equal(status({ error, lastSyncAt: now - 30_001 }), FeedStatus.STALE);
  });

  it('is stale at once when the failure is not retried', () => {
    assert.equal(status({ error: failure(401) }), FeedStatus.STALE);
    assert.equal(status({ error: failure(403) }), FeedStatus.STALE);
  });

  it('is offline without network, whatever the age of the data', () => {
    assert.equal(status({ online: false }), FeedStatus.OFFLINE);
    assert.equal(
      status({ online: false, lastSyncAt: null }),
      FeedStatus.OFFLINE
    );
  });

  it('has no status before the first successful read', () => {
    assert.equal(status({ lastSyncAt: null }), null);
    assert.equal(status({ lastSyncAt: null, error: failure(503) }), null);
  });
});

describe('Pending-order feed: what is shown (WEB10)', () => {
  const read = { canRead: true, pizzas: [row(1)] };

  it('tells loading, ready and failed apart', () => {
    assert.equal(feedView({ canRead: true }), FeedView.LOADING);
    assert.equal(feedView(read), FeedView.READY);
    // Having no pizza is an answer, not a missing one.
    assert.equal(feedView({ ...read, pizzas: [] }), FeedView.READY);
    for (const status of [0, 429, 500]) {
      const error = failure(status);
      assert.equal(feedView({ canRead: true, error }), FeedView.FAILED);
      assert.equal(feedView({ ...read, error }), FeedView.FAILED);
    }
  });

  it('an ended session and a missing permission have their own state, also with pizzas read before', () => {
    assert.equal(
      feedView({ ...read, error: failure(401) }),
      FeedView.SESSION_EXPIRED
    );
    assert.equal(
      feedView({ ...read, error: failure(403) }),
      FeedView.FORBIDDEN
    );
    assert.equal(feedView({ ...read, canRead: false }), FeedView.FORBIDDEN);
  });
});

describe('Pending-order feed: texts (WEB10)', () => {
  it('has the same texts, and one for every status, in both languages', () => {
    const { en, pt } = pendingFeedMessages;
    const keys = ({ orders: { feed } }) => [
      Object.keys(feed).sort(),
      Object.keys(feed.status).sort(),
    ];
    assert.deepEqual(keys(pt), keys(en));
    // Before the first answer the feed has no status: "connecting".
    assert.deepEqual(
      Object.keys(en.orders.feed.status).sort(),
      [...Object.values(FeedStatus), 'connecting'].sort()
    );
  });
});
