import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp, loadConfig } from '../../src/index.js';
import { API_PREFIX } from '../../src/api/api-versions.js';
import { MAX_POLICY_LENGTH } from '../../src/domain/privacy-policy/privacy-policy.domain.js';
import { PERSONAS, TEST_JWT_SECRET, createAuthMocks, tokenFor } from '../support/auth-fixtures.js';

/** In-memory repository with the unique index on `version`. */
function createRepository() {
  const versions = [];
  return {
    versions,
    findLatest: async () => versions.at(-1) ?? null,
    findByVersion: async (version) => versions.find((v) => v.version === version) ?? null,
    listVersions: async () => [...versions].reverse(),
    insert: async (data) => {
      if (versions.some((v) => v.version === data.version)) {
        throw Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
      }
      versions.push(Object.freeze(data));
      return data;
    },
  };
}

async function startServer(t) {
  const privacyPolicyRepository = createRepository();
  const authMocks = createAuthMocks();
  const app = createApp(loadConfig({ NODE_ENV: 'test', JWT_SECRET: TEST_JWT_SECRET }), {
    ...authMocks,
    privacyPolicyRepository,
  });
  const server = app.listen(0);
  await once(server, 'listening');
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const base = `http://127.0.0.1:${server.address().port}${API_PREFIX}/privacy-policy`;
  const request = async (path, { persona = 'GUEST', body } = {}) => {
    const token = tokenFor(persona);
    const res = await fetch(`${base}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };
  const events = (name) =>
    authMocks.securityLogger.log.mock.calls
      .filter((call) => call.arguments[0] === name)
      .map((call) => call.arguments[1]);
  return { repository: privacyPolicyRepository, request, events };
}

const draft = (basedOnVersion, label = `v${basedOnVersion + 1}`) => ({
  basedOnVersion,
  content: { en: `# Policy ${label}`, pt: `# Política ${label}` },
});

test('before the first publication the current policy is 404 and the history is empty', async (t) => {
  const { request } = await startServer(t);
  const current = await request('');
  assert.equal(current.status, 404);
  assert.equal(current.body.error.code, 'PRIVACY_POLICY_NOT_FOUND');
  assert.deepEqual(await request('/versions'), { status: 200, body: [] });
});

test('the Manager publishes; guests and users read the current and the archived versions', async (t) => {
  const { request, repository, events } = await startServer(t);
  const first = await request('/versions', { persona: 'MANAGER', body: draft(0) });
  assert.equal(first.status, 201);
  const second = await request('/versions', { persona: 'MANAGER', body: draft(1) });
  assert.equal(second.body.version, 2);

  for (const persona of ['GUEST', 'CUSTOMER']) {
    const current = await request('', { persona });
    assert.equal(current.status, 200);
    assert.equal(current.body.version, 2);
    assert.ok(!Number.isNaN(Date.parse(current.body.publishedAt)));
    assert.equal(current.body.publishedBy, undefined, 'the publisher is not public');

    const archived = await request('/versions/1', { persona });
    assert.deepEqual(archived.body, first.body, 'version 1 is unchanged');
    const history = await request('/versions', { persona });
    assert.deepEqual(
      history.body.map((v) => v.version),
      [2, 1],
    );
  }

  // Traceable to the publisher in the database and in the audit log.
  assert.equal(repository.versions[0].publishedBy, PERSONAS.MANAGER._id);
  assert.deepEqual(events('PRIVACY_POLICY_PUBLICATION')[0], {
    userId: PERSONAS.MANAGER._id,
    basedOnVersion: 0,
    version: 1,
    result: 'OK',
  });
});

test('users without the permission cannot publish and the attempt is recorded', async (t) => {
  const { request, repository, events } = await startServer(t);
  const refused = [
    ['GUEST', 401],
    ['CUSTOMER', 403],
    ['EMPLOYEE', 403],
    ['ADMINISTRATOR', 403],
  ];
  for (const [persona, status] of refused) {
    const res = await request('/versions', { persona, body: draft(0) });
    assert.equal(res.status, status, persona);
  }
  assert.equal(repository.versions.length, 0);
  assert.equal(events('ACCESS_DENIED').length, refused.length);
});

test('a repeated or outdated publication is 409 and never overwrites a version', async (t) => {
  const { request, repository, events } = await startServer(t);
  await request('/versions', { persona: 'MANAGER', body: draft(0) });
  const repeated = await request('/versions', { persona: 'MANAGER', body: draft(0, 'other') });
  assert.equal(repeated.status, 409);
  assert.equal(repeated.body.error.code, 'PRIVACY_POLICY_VERSION_CONFLICT');
  assert.equal(repository.versions.length, 1);
  assert.equal(repository.versions[0].content.en, '# Policy v1');
  assert.equal(events('PRIVACY_POLICY_PUBLICATION').at(-1).result, 'ERROR_409');
});

test('of two simultaneous publications only one is accepted', async (t) => {
  const { request, repository } = await startServer(t);
  // Both read "no version yet" before any of them inserts.
  repository.findLatest = async () => null;
  const results = await Promise.all([
    request('/versions', { persona: 'MANAGER', body: draft(0, 'A') }),
    request('/versions', { persona: 'MANAGER', body: draft(0, 'B') }),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  assert.equal(repository.versions.length, 1);
});

test('both languages are mandatory and limited; an invalid version is 400, an unknown one 404', async (t) => {
  const { request, repository } = await startServer(t);
  const invalid = [
    { basedOnVersion: 0, content: { en: '# Policy' } },
    { basedOnVersion: 0, content: { en: '# Policy', pt: '   ' } },
    { basedOnVersion: 0, content: { en: 'x'.repeat(MAX_POLICY_LENGTH + 1), pt: '# P' } },
    { content: { en: '# Policy', pt: '# P' } },
  ];
  for (const body of invalid) {
    assert.equal((await request('/versions', { persona: 'MANAGER', body })).status, 400);
  }
  assert.equal(repository.versions.length, 0);
  assert.equal((await request('/versions/abc')).status, 400);
  assert.equal((await request('/versions/9')).status, 404);
});
