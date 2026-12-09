import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createGuestOrderTokens } from '../../src/features/orders/guest-order-tokens.js';

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = String(value);
    },
    data,
  };
}

describe('Guest order tokens (WEB08/AA08)', () => {
  it('saves and returns the token of an order, most recent first', () => {
    const tokens = createGuestOrderTokens(memoryStorage());
    tokens.save('o1', 't1', '2026-12-09T10:00:00Z');
    tokens.save('o2', 't2', '2026-12-09T10:05:00Z');
    assert.equal(tokens.get('o1'), 't1');
    assert.deepEqual(
      tokens.list().map((entry) => entry.orderId),
      ['o2', 'o1']
    );
  });

  it('a retry of the same order replaces its entry instead of duplicating it', () => {
    const tokens = createGuestOrderTokens(memoryStorage());
    tokens.save('o1', 't1');
    tokens.save('o1', 't1');
    assert.equal(tokens.list().length, 1);
  });

  it('ignores corrupted storage and unknown orders', () => {
    const tokens = createGuestOrderTokens(
      memoryStorage({ 'laprizza.guestOrderTokens': '{not json' })
    );
    assert.deepEqual(tokens.list(), []);
    assert.equal(tokens.get('missing'), null);
  });

  it('never throws when the storage is unavailable or full', () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    assert.equal(createGuestOrderTokens(full).save('o1', 't1'), false);
    assert.equal(createGuestOrderTokens(null).get('o1'), null);
  });
});
