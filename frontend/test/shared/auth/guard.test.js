import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveGuard } from '../../../src/shared/auth/guard.js';

describe('Route guard decision (AA04)', () => {
  it('allows only an authenticated session', () => {
    assert.equal(resolveGuard('authenticated'), 'allow');
  });

  it('sends anonymous visitors (logout, expiry, never logged in) to login', () => {
    assert.equal(resolveGuard('anonymous'), 'login');
  });

  it('waits while the session is being restored, never granting access', () => {
    assert.equal(resolveGuard('unknown'), 'wait');
    assert.equal(resolveGuard('loading'), 'wait');
  });

  it('never asks for the phone: a missing permission is only denied', () => {
    assert.equal(resolveGuard('authenticated', { allowed: false }), 'denied');
    assert.equal(resolveGuard('authenticated', { allowed: true }), 'allow');
  });

  it('fails closed for any unexpected status', () => {
    assert.equal(resolveGuard(undefined), 'wait');
    assert.equal(resolveGuard('admin'), 'wait');
  });
});
