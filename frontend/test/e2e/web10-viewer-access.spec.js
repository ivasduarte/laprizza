import { permissionsFor } from '../../../backend/src/domain/auth/permissions.domain.js';
import { test, expect } from './support/test.js';

/**
 * WEB10 (640): who may open the 3D viewer by typing its URL, with a plan and a pizza in it.
 * The API is simulated, but each role has the permissions of the back-end matrix.
 */
test.use({ viewport: { width: 1440, height: 900 } });

const PLAN_ID = '6b0000000000000000000001';
const PIZZA_ID = '507f1f77bcf86cd799439011-1-1';
const VIEWER = `/visualization3d?plan=${PLAN_ID}&pizza=${PIZZA_ID}`;
const VIEWER_DATA =
  /^\/(kitchen-configurations|assembly-line-configurations|preparation-plans|pizza-queue)/;

const sessionOf = (roles) => ({
  accessToken: 'fake-jwt-token',
  tokenType: 'Bearer',
  expiresIn: 3600,
  user: {
    id: '1',
    email: 'user@laprizza.pt',
    status: 'active',
    roles,
    permissions: permissionsFor(roles),
    customerId: null,
  },
});

/** The session of the refresh cookie (null: none). Returns the requests for viewer data. */
async function mockSession(page, roles) {
  const state = { session: roles && sessionOf(roles) };
  const requests = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname.replace('/api/v2', '');
    if (VIEWER_DATA.test(path)) requests.push(path);
  });
  if (state.session) {
    await page.route('**/api/v2/auth/refresh', (route) =>
      route.fulfill({ json: state.session })
    );
  }
  await page.route('**/api/v2/auth/login', (route) =>
    route.fulfill({ json: state.session })
  );
  await page.route('**/api/v2/auth/me', (route) =>
    route.fulfill({ json: state.session.user })
  );
  return {
    requests,
    setRoles: (next) => {
      state.session = sessionOf(next);
    },
  };
}

const title = (page) => page.getByRole('heading', { level: 1 }).first();
const viewerLink = (page) =>
  page
    .getByRole('navigation', { name: 'Primary navigation' })
    .getByRole('link', { name: '3D Visualization' });

for (const roles of [['CUSTOMER'], ['ADMINISTRATOR'], []]) {
  test(`${roles[0] ?? 'A user without roles'} is denied, and no viewer data is requested`, async ({
    page,
  }) => {
    const { requests } = await mockSession(page, roles);
    await page.goto(VIEWER);
    await expect(title(page)).toHaveText(/access denied/i);
    await expect(viewerLink(page)).toHaveCount(0);
    await expect(page.locator('canvas')).toHaveCount(0);
    expect(requests).toEqual([]);
  });
}

for (const roles of [['EMPLOYEE'], ['MANAGER']]) {
  test(`${roles[0]} opens the viewer, which asks for the plan of the address`, async ({
    page,
  }) => {
    const { requests } = await mockSession(page, roles);
    await page.goto(VIEWER);
    await expect(title(page)).toHaveText('3D Visualization');
    await expect(viewerLink(page)).toBeVisible();
    await expect
      .poll(() => requests)
      .toContain(`/preparation-plans/${PLAN_ID}`);
  });
}

test('a Guest logs in first and returns to the same plan and pizza', async ({
  page,
}) => {
  const { requests, setRoles } = await mockSession(page, null);
  await page.goto(VIEWER);
  await expect(page).toHaveURL(/\/login$/);
  expect(requests).toEqual([]);

  setRoles(['EMPLOYEE']);
  await page.fill('input[type="email"]', 'user@laprizza.pt');
  await page.fill('input[type="password"]', 'StrongPassword123!');
  await page.click('button[type="submit"]');
  await expect(title(page)).toHaveText('3D Visualization');
  const { pathname, search } = new URL(page.url());
  expect(pathname + search).toBe(VIEWER);
});

test('losing the role closes the viewer without a new login', async ({
  page,
}) => {
  const { setRoles } = await mockSession(page, ['EMPLOYEE']);
  await page.goto(VIEWER);
  await expect(title(page)).toHaveText('3D Visualization');

  setRoles(['CUSTOMER']);
  // The tab becomes visible again: the application reads the user once more.
  await page.evaluate(() =>
    document.dispatchEvent(new Event('visibilitychange'))
  );
  await expect(title(page)).toHaveText(/access denied/i);
  await expect(viewerLink(page)).toHaveCount(0);
});
