import { test, expect } from './support/test.js';

/**
 * WEB11.2 preparation plan tab of the AI page (mocked API): shows the queue and the kitchen the
 * plan will use, and generates a proposal once, also when the first attempt gets no answer.
 */
// Not '**/api/*': it also matches the modules that Vite serves from /src/api.
const API = '**/api/v2';
const ORDER_ID = '6b2af70fc5da8948b67aba32';
const PIZZA_ID = `${ORDER_ID}-0-0`;
const KITCHEN_ID = '6b2ff59d0f9c0e0652acb874';

const managerSession = {
  accessToken: 'fake-jwt-token',
  user: {
    id: '1',
    email: 'admin@laprizza.pt',
    roles: ['MANAGER'],
    permissions: ['forecasts:read', 'planning:execute', 'plans:generate'],
  },
};
const queueRow = {
  workItemId: PIZZA_ID,
  acceptanceSeq: 1,
  enqueuedAt: '2026-12-26T18:00:00Z',
  status: 'QUEUED',
  order: {
    id: ORDER_ID,
    confirmedAt: '2026-12-26T18:00:00Z',
    deliveryMarker: 'M07',
  },
  group: { id: ORDER_ID },
  item: {
    pizza: { name: 'Demo pizza' },
    size: { name: 'M' },
    components: [{ id: 'c1', name: 'Dough', role: 'DOUGH', stockUnits: 2 }],
  },
};
const kitchen = {
  id: KITCHEN_ID,
  name: 'Demo kitchen',
  resourceConfigVersion: 3,
  activeRuleVersion: { version: 2, sizeRules: [] },
  operationalResources: [
    { id: 'emp-1', type: 'ASSEMBLY_EMPLOYEE', capacity: 1, availability: true },
    { id: 'oven-1', type: 'OVEN', capacity: 2, availability: true },
  ],
};

test('preparation plan: shows its inputs and never sends two plans for one request', async ({
  page,
}) => {
  // Reads this test is not about answer an empty list.
  await page.route(`${API}/**`, (route) =>
    route.request().url().includes('/auth/')
      ? route.fallback()
      : route.fulfill({ json: [] })
  );
  await page.route(`${API}/pizza-queue?*`, (route) =>
    route.fulfill({ json: [queueRow] })
  );
  await page.route(`${API}/preparation-plans/missing-work`, (route) =>
    route.fulfill({
      json: { items: [{ workItemId: PIZZA_ID, blocked: null }] },
    })
  );
  await page.route(`${API}/ai-data/snapshot`, (route) =>
    route.fulfill({ json: { kitchenConfiguration: kitchen } })
  );
  const keys = [];
  await page.route(`${API}/preparation-plans`, (route) => {
    keys.push(route.request().headers()['idempotency-key']);
    if (keys.length === 1) return route.abort();
    return route.fulfill({
      status: 201,
      json: {
        id: '6b2ff6d00f9c0e0652acd2e9',
        status: 'PROPOSED',
        feasible: true,
        algorithm: route.request().postDataJSON().algorithm,
        inputVersions: {
          snapshotId: 'snap-1',
          kitchenConfigurationId: KITCHEN_ID,
          resourceConfigVersion: 3,
          ruleVersion: 2,
        },
        result: {
          dispatchSequence: [PIZZA_ID],
          diagnostics: { warnings: [] },
        },
      },
    });
  });

  await page.route(`${API}/auth/login`, (route) =>
    route.fulfill({ json: managerSession })
  );
  await page.goto('/login');
  await page.fill('input[type="email"]', managerSession.user.email);
  await page.fill('input[type="password"]', 'StrongPassword123!');
  await Promise.all([
    page.waitForResponse(`${API}/auth/login`),
    page.click('button[type="submit"]'),
  ]);
  await page.getByRole('link', { name: 'AI', exact: true }).first().click();
  await page.getByRole('tab', { name: 'Preparation plan' }).click();

  await expect(page.getByText('M07')).toBeVisible();
  await expect(page.getByText('Can be planned')).toBeVisible();
  await expect(page.getByText('Demo kitchen')).toBeVisible();

  await page.getByRole('button', { name: 'Generate plan' }).click();
  await expect(
    page.getByText('the same request never creates two plans', { exact: false })
  ).toBeVisible();
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(
    page.getByRole('heading', { name: 'Generated plan' })
  ).toBeVisible();
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toBe(keys[0]);
});
