import { test, expect } from './support/test.js';
import {
  KITCHEN,
  OPERATOR,
  PLAN,
  mockBackend,
  staff,
} from './support/pizza-progress-backend.js';

/**
 * WEB10 - data that is missing or old: connection status with the time of the last read, cached
 * pizzas, plan and kitchen labelled as such, and nothing recorded with them.
 */

const session = () => structuredClone(OPERATOR);
const status = (page) => page.getByTestId('feed-status');
const cached = (page) =>
  page.getByTestId('pending-pizzas').getByTestId('feed-cached');
const operationalPanel = (page) => page.getByTestId('operational-panel');
const finishAssembly = (page) =>
  operationalPanel(page).getByRole('button', { name: /Finish assembly/ });
const DOWN = { status: 503, code: 'UNAVAILABLE' };
/** The data is read every 10 or 15 s. */
const nextRead = { timeout: 30_000 };
/** The page grows 31 s older, without waiting for them. */
const age = (page) =>
  page.evaluate(() => {
    const now = Date.now;
    Date.now = () => now() + 31_000;
  });

test.describe('WEB10 unavailable and stale data', () => {
  // The 3D scene is slow to load without a GPU, and most tests wait for the polling.
  test.describe.configure({ mode: 'parallel', timeout: 90_000 });

  test('the status goes from live to reconnecting, stale and live again', async ({
    page,
  }) => {
    const { state } = await mockBackend(page, session());
    await page.goto('/visualization3d');
    await expect(status(page)).toContainText('Live');
    await expect(status(page)).toContainText(/Last synchronized: .*\d+:\d\d/);
    await expect(cached(page)).toHaveCount(0);

    state.queueFailure = DOWN;
    await expect(status(page)).toContainText('Reconnecting', nextRead);
    await expect(cached(page)).toContainText('not the current state');
    const lastSync = await status(page).locator('.entity-hint').textContent();

    await age(page);
    await expect(status(page)).toContainText('Stale');
    // Failed attempts do not count as a synchronization.
    await expect(status(page).locator('.entity-hint')).toHaveText(lastSync);

    state.queueFailure = null;
    await page.getByRole('button', { name: 'Resync' }).click();
    await expect(status(page)).toContainText('Live');
    await expect(cached(page)).toHaveCount(0);
  });

  test('before the first answer there is no time and no "live"', async ({
    page,
  }) => {
    const { state } = await mockBackend(page, session());
    state.queueFailure = DOWN;
    await page.goto('/visualization3d');
    await expect(page.getByTestId('feed-failed')).toBeVisible();
    await expect(status(page)).toContainText('Connecting');
    await expect(status(page)).toContainText('Not synchronized yet');
  });

  test('without the permission there is no connection to describe', async ({
    page,
  }) => {
    await mockBackend(page, staff(['plans:read']));
    await page.goto('/visualization3d');
    await expect(page.getByTestId('feed-forbidden')).toBeVisible();
    await expect(status(page)).toHaveCount(0);
  });

  test('progress cannot be recorded with old data, not even in an open confirmation', async ({
    page,
    context,
  }) => {
    const { writes } = await mockBackend(page, session());
    await page.goto('/visualization3d');
    await page.getByRole('radio', { name: 'Operational' }).check();
    await expect(finishAssembly(page)).toBeEnabled();
    await finishAssembly(page).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await context.setOffline(true);
    await expect(status(page)).toContainText('Offline');
    await expect(page.getByTestId('reporting-blocked')).toContainText(
      'not up to date'
    );
    await expect(dialog).toContainText('not up to date');
    await expect(finishAssembly(page)).toBeDisabled();
    expect(writes).toEqual([]);

    await context.setOffline(false);
    await expect(status(page)).toContainText('Live');
    await expect(page.getByTestId('reporting-blocked')).toHaveCount(0);
    await expect(finishAssembly(page)).toBeEnabled();
  });

  test('a plan that could not be read again says when it was last checked', async ({
    page,
  }) => {
    await mockBackend(page, session());
    await page.goto(`/visualization3d?plan=${PLAN.id}`);
    await expect(page.locator('canvas')).toBeVisible();
    await expect(page.getByText('Last checked')).toHaveCount(0);

    await page.route(`**/api/v2/preparation-plans/${PLAN.id}`, (route) =>
      route.fulfill({ status: 503, json: { error: DOWN } })
    );
    await expect(page.getByText(/Last checked: .*\d+:\d\d/)).toBeVisible({
      timeout: 40_000,
    });
    // The plan is a record: it is still played, with the warning.
    await expect(page.locator('canvas')).toBeVisible();
  });

  test('the active kitchen on screen is not shown as current after it changes', async ({
    page,
  }) => {
    const { state } = await mockBackend(page, session());
    await page.goto('/visualization3d');
    const active = page.getByTestId('viewer-active-config');
    const outdated = page.getByTestId('viewer-scene-stale');
    await expect(active).toContainText(KITCHEN.name);
    await expect(outdated).toHaveCount(0);

    state.kitchen = { ...KITCHEN, id: 'kc-other', name: 'Other kitchen' };
    await expect(outdated).toContainText('not the current one', nextRead);
    await expect(active).toContainText(KITCHEN.name);
    await page
      .getByRole('button', { name: 'Load the current kitchen' })
      .click();
    await expect(active).toContainText('Other kitchen');
    await expect(outdated).toHaveCount(0);
  });
});
