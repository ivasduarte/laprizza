import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_POLICY_LENGTH,
  POLICY_VERSION_CONFLICT,
  nextPolicyVersion,
} from '../../src/domain/privacy-policy/privacy-policy.domain.js';
import PrivacyPolicyVersion from '../../src/infrastructure/privacy-policy/privacy-policy.model.js';

const publication = (overrides = {}) => ({
  currentVersion: 1,
  basedOnVersion: 1,
  content: { en: ' # Policy ', pt: '# Política' },
  publishedBy: 'abcdef0000000000000000a1',
  publishedAt: new Date('2026-12-29T00:00:00Z'),
  ...overrides,
});

test('the next version follows the current one', () => {
  const next = nextPolicyVersion(publication());
  assert.equal(next.version, 2);
  assert.deepEqual(next.content, { en: '# Policy', pt: '# Política' });
  assert.equal(nextPolicyVersion(publication({ currentVersion: 0, basedOnVersion: 0 })).version, 1);
});

test('publishing over a version that was not reviewed is a conflict', () => {
  assert.throws(() => nextPolicyVersion(publication({ basedOnVersion: 0 })), {
    code: POLICY_VERSION_CONFLICT,
  });
});

test('the publisher and both texts are mandatory', () => {
  const invalid = [
    { publishedBy: undefined },
    { content: undefined },
    { content: { en: '# Policy', pt: ' ' } },
    { content: { en: 'x'.repeat(MAX_POLICY_LENGTH + 1), pt: '# P' } },
  ];
  for (const overrides of invalid) {
    assert.throws(() => nextPolicyVersion(publication(overrides)), { name: 'DomainError' });
  }
});

test('every stored field is immutable', () => {
  for (const path of ['version', 'content', 'publishedBy', 'publishedAt']) {
    assert.equal(PrivacyPolicyVersion.schema.path(path).options.immutable, true, path);
  }
});
