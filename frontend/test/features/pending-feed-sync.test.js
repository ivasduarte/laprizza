import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { QUEUE_REFRESH_MS } from '../../src/features/orders/order-views.js';
import { FEED_LIMIT } from '../../src/features/orders/pending-feed.js';
import { createFeedSync } from '../../src/features/orders/pending-feed-sync.js';
import { ApiError } from '../../src/shared/api/http-client.js';

const failure = (status, options = {}) =>
  new ApiError('failed', { status, ...options });
const row = (seq, overrides = {}) => ({
  workItemId: `order-${seq}-1-1`,
  acceptanceSeq: seq,
  status: 'QUEUED',
  ...overrides,
});

/** A sync whose reads give these answers, in order. An Error is a failed read. */
function syncWith(...answers) {
  const read = mock.fn(async () => {
    const answer = answers.shift();
    if (answer instanceof Error) throw answer;
    return answer;
  });
  const random = mock.fn(() => 0);
  return { sync: createFeedSync({ read, random }), read, random };
}

/** Reads until the answers end; returns the wait after each one. */
async function waits(sync, count) {
  const result = [];
  for (let i = 0; i < count; i += 1) {
    const error = await sync.read().then(
      () => null,
      (reason) => reason
    );
    result.push(sync.nextReadMs(error));
  }
  return result;
}

describe('Pending-order feed: synchronization (WEB10)', () => {
  it('never creates a second pizza with repeated answers and reconnections', async () => {
    const started = row(1, { status: 'IN_PROGRESS' });
    const { sync } = syncWith([row(1), row(2)], [row(1), row(2)], failure(0), [
      started,
      row(2),
      row(2),
      row(3),
    ]);
    let known = await sync.read();
    known = await sync.read(known);
    assert.deepEqual(known, [row(1), row(2)]);
    await assert.rejects(sync.read(known));
    assert.deepEqual(await sync.read(known), [started, row(2), row(3)]);
  });

  it('keeps a known pizza that a full answer may have left out', async () => {
    const full = Array.from({ length: FEED_LIMIT }, (_, i) => row(i + 1));
    const { sync } = syncWith(full);
    const pizzas = await sync.read([row(FEED_LIMIT + 5)]);
    assert.equal(pizzas.length, FEED_LIMIT + 1);
  });

  it('gives the abort signal to the request', async () => {
    const { sync, read } = syncWith([]);
    const { signal } = new AbortController();
    await sync.read([], signal);
    assert.deepEqual(read.mock.calls[0].arguments, [signal]);
  });

  it('waits longer after each failure in a row, and 10 s again after an answer', async () => {
    const down = () => failure(503);
    const { sync } = syncWith(down(), down(), down(), [], down());
    assert.deepEqual(await waits(sync, 5), [
      2_000,
      4_000,
      8_000,
      QUEUE_REFRESH_MS,
      2_000,
    ]);
  });

  it('chooses the wait once per failure, so that drawing the page does not move it', async () => {
    const error = failure(503);
    const { sync, random } = syncWith(error);
    await assert.rejects(sync.read());
    const wait = sync.nextReadMs(error);
    assert.equal(sync.nextReadMs(error), wait);
    assert.equal(random.mock.callCount(), 1);
  });

  it('respects the Retry-After of the server', async () => {
    const { sync } = syncWith(failure(429, { retryAfterSeconds: 45 }));
    assert.deepEqual(await waits(sync, 1), [45_000]);
  });

  it('does not read again by itself after a refusal, which ends the series of failures', async () => {
    for (const status of [400, 401, 403]) {
      const { sync } = syncWith(failure(503), failure(status), failure(503));
      assert.deepEqual(await waits(sync, 3), [2_000, false, 2_000]);
    }
  });

  it('a cancelled read is not a failure of the connection', async () => {
    const aborted = new DOMException('aborted', 'AbortError');
    const { sync } = syncWith(failure(503), aborted, failure(503));
    await waits(sync, 2);
    assert.equal(sync.lastError().status, 503);
    assert.deepEqual(await waits(sync, 1), [4_000]);
  });
});
