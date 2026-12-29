import { test, expect } from './support/test.js';
import {
  KITCHEN,
  OPERATOR,
  PLAN,
  mockBackend,
} from './support/pizza-progress-backend.js';

/**
 * WEB10 - the whole service stops answering and comes back: before the page has any data, while it
 * is used, and while the user leaves and returns.
 */

const session = () => structuredClone(OPERATOR);
const status = (page) => page.getByTestId('feed-status');
const playback = (page) => page.getByTestId('viewer-playback');
const waitingRows = (page) =>
  page.getByTestId('pending-pizzas').locator('tbody tr');
const operationalPanel = (page) => page.getByTestId('operational-panel');
const menu = (page, name) =>
  page
    .getByRole('navigation', { name: 'Primary navigation' })
    .getByRole('link', { name });
const newPizza = {
  workItemId: '507f1f77bcf86cd799439012-1-1',
  acceptanceSeq: 2,
  status: 'QUEUED',
  enqueuedAt: '2026-12-28T10:00:00.000Z',
  order: { id: 'order-2', deliveryMarker: 'M02' },
  group: { id: 'order-2' },
  item: { pizza: { name: 'Diavola' }, size: { name: 'M' } },
};
/** The data is read every 10 or 15 s, and up to 8 s later after some failures. */
const nextRead = { timeout: 40_000 };

test.describe('WEB10 service outage and recovery', () => {
  // The 3D scene is slow to load without a GPU, and the tests wait for the polling.
  test.describe.configure({ mode: 'parallel', timeout: 120_000 });

  test('during the work: nothing can be recorded, and the page catches up by itself', async ({
    page,
  }) => {
    const { state, writes, recordElsewhere } = await mockBackend(
      page,
      session()
    );
    await page.goto('/visualization3d');
    await page.getByRole('radio', { name: 'Operational' }).check();
    const finish = operationalPanel(page).getByRole('button', {
      name: /Finish assembly/,
    });
    await expect(finish).toBeEnabled();

    state.down = true;
    await expect(status(page)).toContainText(/Reconnecting|Stale/, nextRead);
    await expect(finish).toBeDisabled();
    await expect(page.locator('.viewer canvas')).toBeVisible();

    // Meanwhile the kitchen goes on without this page.
    recordElsewhere('assembly/end');
    state.waiting = [newPizza];
    state.down = false;
    await expect(status(page)).toContainText('Live', nextRead);
    await expect(waitingRows(page)).toHaveCount(1);
    await expect(
      operationalPanel(page).getByRole('button', { name: /Start cooking/ })
    ).toBeEnabled(nextRead);
    await expect(operationalPanel(page).locator('tbody tr')).toHaveCount(1);
    expect(writes).toEqual([]);
  });

  test('when the page opens with a plan: it can be tried again', async ({
    page,
  }) => {
    const { state } = await mockBackend(page, session());
    state.down = true;
    await page.goto(`/visualization3d?plan=${PLAN.id}`);
    const failed = page
      .getByRole('alert')
      .filter({ hasText: 'could not complete the request' })
      .filter({ has: page.getByRole('button', { name: 'Try again' }) });
    await expect(failed).toBeVisible(nextRead);
    await expect(page.locator('canvas')).toHaveCount(0);

    state.down = false;
    await failed.getByRole('button', { name: 'Try again' }).click();
    await expect(playback(page)).toContainText('Running');
    await expect(status(page)).toContainText('Live', nextRead);
  });

  test('when the page opens without a plan: an outage is not a missing kitchen', async ({
    page,
  }) => {
    const { state } = await mockBackend(page, session());
    state.down = true;
    await page.goto('/visualization3d');
    const failed = page.getByTestId('viewer-kitchen-failed');
    await expect(failed).toBeVisible();
    await expect(page.getByText('No active kitchen')).toHaveCount(0);

    state.down = false;
    await failed.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByTestId('viewer-active-config')).toContainText(
      KITCHEN.name
    );
  });

  test('leaving and returning during the outage does not present old pizzas as current', async ({
    page,
  }) => {
    const { state } = await mockBackend(page, session());
    state.waiting = [newPizza];
    await page.goto('/visualization3d');
    await expect(waitingRows(page)).toHaveCount(1);

    state.down = true;
    await menu(page, 'Stock').click();
    await expect(page.locator('canvas')).toHaveCount(0);
    await menu(page, '3D Visualization').click();
    await expect(status(page)).toContainText(/Reconnecting|Stale/);
    await expect(page.getByTestId('feed-cached')).toContainText(
      'not the current state'
    );
    await expect(waitingRows(page)).toHaveCount(1);

    state.down = false;
    await page.getByRole('button', { name: 'Resync' }).click();
    await expect(status(page)).toContainText('Live');
    await expect(page.getByTestId('feed-cached')).toHaveCount(0);
    await expect(waitingRows(page)).toHaveCount(1);
  });
});
