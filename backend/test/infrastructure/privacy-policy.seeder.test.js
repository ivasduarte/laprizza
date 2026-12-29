import test from 'node:test';
import assert from 'node:assert/strict';
import PrivacyPolicyVersion from '../../src/infrastructure/privacy-policy/privacy-policy.model.js';
import { seedInitialPrivacyPolicy } from '../../src/infrastructure/seeder.js';

test('an empty database gets version 1, attributed to the seeding process', async (t) => {
  t.mock.method(console, 'log', () => {});
  t.mock.method(PrivacyPolicyVersion, 'exists', async () => null);
  const create = t.mock.method(PrivacyPolicyVersion, 'create', async (data) => data);

  await seedInitialPrivacyPolicy();

  const [data] = create.mock.calls[0].arguments;
  assert.equal(data.version, 1);
  assert.match(data.content.en, /^# Privacy Policy/);
  assert.match(data.content.pt, /^# Política de Privacidade/);
  assert.equal(new PrivacyPolicyVersion(data).validateSync(), undefined);
  const anonymous = new PrivacyPolicyVersion({ ...data, publishedByProcess: null });
  assert.ok(anonymous.validateSync().errors.publishedBy, 'a version always has a publisher');
});

test('a database with a published version is never changed', async (t) => {
  t.mock.method(PrivacyPolicyVersion, 'exists', async () => ({ _id: 'x' }));
  const create = t.mock.method(PrivacyPolicyVersion, 'create', async () => {});
  await seedInitialPrivacyPolicy();
  assert.equal(create.mock.callCount(), 0);
});

test('two instances starting together do not stop the start-up; other errors do', async (t) => {
  t.mock.method(PrivacyPolicyVersion, 'exists', async () => null);
  let code = 11000;
  t.mock.method(PrivacyPolicyVersion, 'create', async () => {
    throw Object.assign(new Error('insert failed'), { code });
  });
  await seedInitialPrivacyPolicy();
  code = 1;
  await assert.rejects(seedInitialPrivacyPolicy(), /insert failed/);
});
