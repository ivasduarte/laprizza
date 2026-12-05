import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { createAuthController } from '../../src/api/auth/auth.controller.js';
import { AuthErrorCode, authError } from '../../src/application/auth/auth-errors.js';

const CONFIG = {
  cookie: { name: 'lp_rt', secure: true, sameSite: 'strict', path: '/api/v2/auth' },
};
const EXPIRES_AT = new Date('2026-11-09T10:00:00.000Z');
const SESSION_RESULT = {
  accessToken: 'access.jwt.token',
  expiresIn: 3600,
  refreshToken: 'opaque-refresh-token',
  refreshTokenExpiresAt: EXPIRES_AT,
  user: {
    id: 'u1',
    email: 'a@b.pt',
    status: 'active',
    roles: ['EMPLOYEE'],
    permissions: ['catalogue:read', 'kitchen:read', 'products:read', 'resources:read', 'stock:read'],
    customerId: null,
  },
};

/** Mocked Express response: every method is a chainable mock. */
function createResponseMock() {
  const res = {};
  for (const method of ['cookie', 'clearCookie', 'status', 'json', 'end', 'set']) {
    res[method] = mock.fn(() => res);
  }
  return res;
}

/** What the controller sent through the mocked response. */
function sent(res) {
  return {
    statusCode: res.status.mock.calls.at(-1)?.arguments[0],
    body: res.json.mock.calls.at(-1)?.arguments[0],
    ended: res.end.mock.callCount() > 0,
    cookies: res.cookie.mock.calls.map(({ arguments: [name, value, options] }) => ({
      name,
      value,
      options,
    })),
    cleared: res.clearCookie.mock.calls.map(({ arguments: [name, options] }) => ({
      name,
      options,
    })),
  };
}

/** Minimal request. */
function createRequest({ body = {}, cookies = {}, user, baseUrl } = {}) {
  return {
    body,
    cookies,
    user,
    baseUrl,
    ip: '127.0.0.1',
    get: (h) => (h === 'user-agent' ? 'node-test' : undefined),
  };
}

/** Mocked authService: each use case resolves with a successful result by default. */
function createAuthServiceMock() {
  return {
    login: mock.fn(async () => SESSION_RESULT),
    refresh: mock.fn(async () => ({ ...SESSION_RESULT, refreshToken: 'rotated-refresh-token' })),
    logout: mock.fn(async () => {}),
    logoutAll: mock.fn(async () => {}),
    resetPassword: mock.fn(async () => {}),
    changePassword: mock.fn(async () => {}),
    requestPasswordReset: mock.fn(),
    getCurrentUser: mock.fn(async () => SESSION_RESULT.user),
  };
}

/** Runs a controller action and returns what was sent ({ res }) and the error passed to next. */
async function run(action, req) {
  const res = createResponseMock();
  const next = mock.fn();
  await action(req, res, next);
  return { res: sent(res), error: next.mock.calls.at(-1)?.arguments[0] };
}

/**
 * Unit test: login -> 200 with the access token in the body and the refresh token ONLY in the cookie
 * (httpOnly, Secure, SameSite, restricted Path, expiry of the session).
 */
test('login returns the access token and sets the refresh cookie securely', async () => {
  const authService = createAuthServiceMock();
  const controller = createAuthController({ authService, config: CONFIG });

  const { res } = await run(
    controller.login,
    createRequest({ body: { email: 'a@b.pt', password: 'x' } }),
  );

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, {
    accessToken: 'access.jwt.token',
    tokenType: 'Bearer',
    expiresIn: 3600,
    user: SESSION_RESULT.user,
  });
  assert.ok(!JSON.stringify(res.body).includes('opaque-refresh-token'));

  assert.deepEqual(res.cookies, [
    {
      name: 'lp_rt',
      value: 'opaque-refresh-token',
      options: {
        httpOnly: true,
        secure: true,
        sameSite: 'strict',
        path: '/api/v2/auth',
        expires: EXPIRES_AT,
      },
    },
  ]);
  assert.equal(authService.login.mock.callCount(), 1);
  assert.deepEqual(authService.login.mock.calls[0].arguments, [
    { email: 'a@b.pt', password: 'x' },
    { ip: '127.0.0.1', userAgent: 'node-test' },
  ]);
});

/**
 * Unit test: the cookie path follows the API version that issued it (req.baseUrl).
 */
test('login scopes the refresh cookie to the auth path of the requested API version', async () => {
  const controller = createAuthController({ authService: createAuthServiceMock(), config: CONFIG });

  const { res } = await run(
    controller.login,
    createRequest({ body: { email: 'a@b.pt', password: 'x' }, baseUrl: '/api/v1/auth' }),
  );

  assert.equal(res.cookies[0].options.path, '/api/v1/auth');
});

/**
 * Unit test: login errors go to the errorHandler and no cookie is set.
 */
test('login forwards errors without setting a cookie', async () => {
  const failure = authError(AuthErrorCode.INVALID_CREDENTIALS, 401);
  const authService = createAuthServiceMock();
  authService.login.mock.mockImplementation(async () => {
    throw failure;
  });
  const controller = createAuthController({ authService, config: CONFIG });

  const { res, error } = await run(controller.login, createRequest());

  assert.equal(error, failure);
  assert.equal(res.cookies.length, 0);
});

/**
 * Unit test: refresh reads the cookie and sends the rotated one.
 */
test('refresh reads the cookie and rotates it', async () => {
  const authService = createAuthServiceMock();
  const controller = createAuthController({ authService, config: CONFIG });

  const { res } = await run(controller.refresh, createRequest({ cookies: { lp_rt: 'current' } }));

  assert.equal(authService.refresh.mock.calls[0].arguments[0], 'current');
  assert.equal(res.statusCode, 200);
  assert.equal(res.cookies[0].value, 'rotated-refresh-token');
});

/**
 * Unit test: failed refresh (401) clears the cookie.
 */
test('refresh clears the cookie when the session is invalid', async () => {
  const failure = authError(AuthErrorCode.REFRESH_INVALID, 401);
  const authService = createAuthServiceMock();
  authService.refresh.mock.mockImplementation(async () => {
    throw failure;
  });
  const controller = createAuthController({ authService, config: CONFIG });

  const { res, error } = await run(controller.refresh, createRequest());

  assert.equal(error, failure);
  assert.deepEqual(res.cleared, [
    {
      name: 'lp_rt',
      options: { httpOnly: true, secure: true, sameSite: 'strict', path: '/api/v2/auth' },
    },
  ]);
});

/**
 * Unit test: logout and logout-all -> 204 and clear the cookie.
 */
test('logout and logoutAll answer 204 and clear the cookie', async () => {
  const authService = createAuthServiceMock();
  const controller = createAuthController({ authService, config: CONFIG });
  const user = { userId: 'u1', sessionId: 's1' };

  // 1. Testar logout
  const { res: resLogout } = await run(controller.logout, createRequest({ user }));
  assert.equal(resLogout.statusCode, 204);
  assert.ok(resLogout.ended);
  assert.equal(resLogout.cleared.length, 1);
  assert.deepEqual(authService.logout.mock.calls[0].arguments[0], user);

  // 2. Testar logoutAll
  const { res: resLogoutAll } = await run(controller.logoutAll, createRequest({ user }));
  assert.equal(resLogoutAll.statusCode, 204);
  assert.ok(resLogoutAll.ended);
  assert.equal(resLogoutAll.cleared.length, 1);
  assert.deepEqual(authService.logoutAll.mock.calls[0].arguments[0], user);
});

/**
 * Unit test (non-enumeration): forgot always answers 202 with the same body.
 */
test('forgotPassword always answers 202 with the same body', async () => {
  const authService = createAuthServiceMock();
  const controller = createAuthController({ authService, config: CONFIG });

  const { res } = await run(
    controller.forgotPassword,
    createRequest({ body: { email: 'x@y.pt' } }),
  );

  assert.equal(res.statusCode, 202);
  assert.deepEqual(res.body, { code: 'PASSWORD_RESET_REQUESTED' });
  assert.equal(authService.requestPasswordReset.mock.callCount(), 1);
  assert.deepEqual(authService.requestPasswordReset.mock.calls[0].arguments[0], {
    email: 'x@y.pt',
  });
});

/**
 * Unit test (non-enumeration): the local sign-up always answers 202 with the same body, and a
 * failure after the response is only logged.
 */
test('register always answers 202 with the same body', async () => {
  const usersService = { registerCustomer: mock.fn(async () => {}) };
  const securityLogger = { log: mock.fn() };
  const controller = createAuthController({
    authService: createAuthServiceMock(),
    usersService,
    securityLogger,
    config: CONFIG,
  });

  const { res } = await run(controller.register, createRequest({ body: { email: 'x@y.pt' } }));

  assert.equal(res.statusCode, 202);
  assert.deepEqual(res.body, { code: 'REGISTRATION_REQUESTED' });
  assert.equal(usersService.registerCustomer.mock.callCount(), 1);
  assert.deepEqual(usersService.registerCustomer.mock.calls[0].arguments[0], { email: 'x@y.pt' });

  usersService.registerCustomer.mock.mockImplementation(async () => {
    throw new Error('db down');
  });
  const { res: failed } = await run(
    controller.register,
    createRequest({ body: { email: 'x@y.pt' } }),
  );
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(failed.statusCode, 202);
  assert.equal(securityLogger.log.mock.calls.at(-1).arguments[0], 'SELF_REGISTRATION_ERROR');
});

/**
 * Unit test (security): changePassword uses the userId/sessionId of the session, never those of the body.
 */
test('changePassword takes the user and session from req.user, not from the body', async () => {
  const authService = createAuthServiceMock();
  const controller = createAuthController({ authService, config: CONFIG });
  const req = createRequest({
    body: { currentPassword: 'a', newPassword: 'b', userId: 'attacker', sessionId: 'attacker' },
    user: { userId: 'u1', sessionId: 's1' },
  });

  const { res } = await run(controller.changePassword, req);

  assert.equal(res.statusCode, 204);
  const [payload] = authService.changePassword.mock.calls[0].arguments;
  assert.equal(payload.userId, 'u1');
  assert.equal(payload.sessionId, 's1');
});

/**
 * Unit test: resetPassword -> 204.
 */
test('resetPassword answers 204', async () => {
  const authService = createAuthServiceMock();
  const controller = createAuthController({ authService, config: CONFIG });
  const { res } = await run(
    controller.resetPassword,
    createRequest({ body: { token: 't', newPassword: 'p' } }),
  );
  assert.equal(res.statusCode, 204);
  assert.deepEqual(authService.resetPassword.mock.calls[0].arguments[0], {
    token: 't',
    newPassword: 'p',
  });
});

/**
 * Unit test (AA05): GET /auth/me answers 200 with the current user of the session.
 */
test('me answers 200 with the current user of the session', async () => {
  const authService = createAuthServiceMock();
  const controller = createAuthController({ authService, config: CONFIG });

  const { res } = await run(
    controller.me,
    createRequest({ user: { userId: 'u1', sessionId: 's1' } }),
  );

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, SESSION_RESULT.user);
  assert.equal(authService.getCurrentUser.mock.calls[0].arguments[0], 'u1');
});

test('me forwards a revoked session as an error (401)', async () => {
  const authService = createAuthServiceMock();
  authService.getCurrentUser.mock.mockImplementation(async () => {
    throw authError(AuthErrorCode.SESSION_REVOKED, 401);
  });
  const controller = createAuthController({ authService, config: CONFIG });

  const { error } = await run(controller.me, createRequest({ user: { userId: 'u1' } }));

  assert.equal(error.status, 401);
  assert.equal(error.code, AuthErrorCode.SESSION_REVOKED);
});

test('guestPermissions answers the Guest permissions and may be cached', async () => {
  const controller = createAuthController({ authService: createAuthServiceMock(), config: CONFIG });
  const res = createResponseMock();

  controller.guestPermissions(createRequest(), res);

  assert.deepEqual(res.set.mock.calls[0].arguments, ['Cache-Control', 'public, max-age=300']);
  assert.equal(res.status.mock.calls[0].arguments[0], 200);
  assert.deepEqual(res.json.mock.calls[0].arguments[0], { permissions: ['catalogue:read', 'orders:create', 'orders:read:own'] });
});
