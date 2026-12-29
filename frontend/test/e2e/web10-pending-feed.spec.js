import { test, expect } from './support/test.js';
import {
  KITCHEN,
  OPERATOR,
  mockBackend,
  staff,
} from './support/pizza-progress-backend.js';

/**
 * WEB10 - the pending-order feed in the 3D page: loading, empty and error states, an expired
 * session (401) and a missing permission (403), and the recovery of the connection: growing wait,
 * "Resync", hidden tab and no repeated pizza.
 */

const waitingPizza = (seq, name) => ({
  workItemId: `507f1f77bcf86cd79943901${seq}-1-1`,
  acceptanceSeq: seq,
  status: 'QUEUED',
  enqueuedAt: '2026-12-28T10:00:00.000Z',
  order: { id: `order-${seq}`, deliveryMarker: `M0${seq}` },
  group: { id: `order-${seq}` },
  item: { pizza: { name }, size: { name: 'M' } },
});
const session = () => structuredClone(OPERATOR);
const panel = (page) => page.getByTestId('pending-pizzas');
const rows = (page) => panel(page).locator('tbody tr');
const resync = (page) => panel(page).getByRole('button', { name: 'Resync' });
const title = (page) => page.getByRole('heading', { level: 1 }).first();
/** The feed is read every 10 s. */
const nextRead = { timeout: 30_000 };

test.describe('WEB10 pending-order feed', () => {
  // The 3D scene is slow to load without a GPU, and most tests wait for the polling.
  test.describe.configure({ mode: 'parallel', timeout: 90_000 });

  test('lists the waiting pizzas by arrival and shows a new one, without writing anything', async ({
    page,
  }) => {
    const { state, writes } = await mockBackend(page, session());
    await page.goto('/visualization3d');
    // The started pizza of the queue is not waiting.
    await expect(panel(page)).toContainText('No pizza is waiting to start');

    state.waiting = [waitingPizza(2, 'Diavola'), waitingPizza(3, 'Marinara')];
    await expect(rows(page)).toHaveCount(2, nextRead);
    await expect(rows(page).nth(0)).toContainText('Diavola');
    await expect(rows(page).nth(0)).toContainText('M02');
    await expect(rows(page).nth(1)).toContainText('Marinara');
    expect(writes).toEqual([]);
  });

  test('says that it is loading until the first answer', async ({ page }) => {
    await mockBackend(page, session());
    let answer;
    const held = new Promise((resolve) => (answer = resolve));
    await page.route('**/api/v2/pizza-queue?*', async (route) => {
      await held;
      return route.fallback();
    });
    await page.goto('/visualization3d');
    await expect(panel(page)).toBeVisible();
    await expect(panel(page)).toContainText('Loading');
    await expect(panel(page)).not.toContainText('No pizza is waiting');
    answer();
    await expect(panel(page)).toContainText('No pizza is waiting to start');
  });

  test('a failed read is explained once, keeps the last pizzas and can be repeated', async ({
    page,
  }) => {
    const { state } = await mockBackend(page, session());
    state.waiting = [waitingPizza(2, 'Diavola')];
    await page.goto('/visualization3d');
    await expect(rows(page)).toHaveCount(1);

    state.queueFailure = { status: 503, code: 'UNAVAILABLE' };
    await expect(page.getByTestId('feed-failed')).toContainText(
      'could not complete the request',
      nextRead
    );
    await expect(rows(page)).toHaveCount(1);
    // Only in the panel, not also in a global message at every read.
    await expect(page.getByText('could not complete the request')).toHaveCount(
      1
    );

    state.queueFailure = null;
    await resync(page).click();
    await expect(page.getByTestId('feed-failed')).toHaveCount(0);
  });

  test('without the permission nothing is requested', async ({ page }) => {
    const { state } = await mockBackend(page, staff(['plans:read']));
    await page.goto('/visualization3d');
    await expect(page.getByTestId('feed-forbidden')).toContainText(
      'You do not have permission to see the pizza queue'
    );
    await expect(resync(page)).toHaveCount(0);
    await expect(page.locator('canvas')).toBeVisible();
    expect(state.queueReads).toBe(0);
  });

  test('a permission lost while the page is open (403) hides the pizzas and stops the reads', async ({
    page,
  }) => {
    const user = session();
    const { state } = await mockBackend(page, user);
    state.waiting = [waitingPizza(2, 'Diavola')];
    await page.goto('/visualization3d');
    await expect(rows(page)).toHaveCount(1);

    user.user.permissions = user.user.permissions.filter(
      (permission) => permission !== 'orders:queue:read'
    );
    state.queueFailure = { status: 403, code: 'FORBIDDEN' };
    await expect(page.getByTestId('feed-forbidden')).toBeVisible(nextRead);
    await expect(rows(page)).toHaveCount(0);
    // The rest of the page still works.
    await expect(page.getByTestId('viewer-active-config')).toContainText(
      KITCHEN.name
    );
    const { queueReads } = state;
    await page.waitForTimeout(12_000);
    expect(state.queueReads).toBe(queueReads);
  });

  test('an expired token is renewed without the user noticing', async ({
    page,
  }) => {
    const { state } = await mockBackend(page, session());
    state.waiting = [waitingPizza(2, 'Diavola')];
    let expired = true;
    await page.route('**/api/v2/pizza-queue?*', (route) => {
      if (!expired) return route.fallback();
      expired = false;
      return route.fulfill({
        status: 401,
        json: { error: { status: 401, code: 'TOKEN_EXPIRED' } },
      });
    });
    await page.goto('/visualization3d');
    await expect(rows(page)).toHaveCount(1);
    expect(expired).toBe(false);
    await expect(title(page)).toHaveText('3D Visualization');
  });

  test('an ended session (401) asks for a new login and returns to the page', async ({
    page,
  }) => {
    const user = session();
    const { state } = await mockBackend(page, user);
    state.waiting = [waitingPizza(2, 'Diavola')];
    await page.route('**/api/v2/auth/login', (route) =>
      route.fulfill({ json: user })
    );
    await page.goto('/visualization3d?pizza=pizza-1');
    await expect(rows(page)).toHaveCount(1);

    state.queueFailure = { status: 401, code: 'SESSION_REVOKED' };
    await expect(page).toHaveURL(/\/login$/, nextRead);
    await expect(page.getByText('Your session has ended')).toBeVisible();
    await expect(panel(page)).toHaveCount(0);

    state.queueFailure = null;
    await page.fill('input[type="email"]', 'emp@laprizza.pt');
    await page.fill('input[type="password"]', 'StrongPassword123!');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/visualization3d\?pizza=pizza-1$/);
    await expect(rows(page)).toHaveCount(1);
  });

  test('reconnects by itself, waiting longer each time, without repeating a pizza', async ({
    page,
  }) => {
    const { state } = await mockBackend(page, session());
    state.waiting = [waitingPizza(2, 'Diavola')];
    await page.goto('/visualization3d');
    await expect(rows(page)).toHaveCount(1);

    const attempts = [];
    page.on('request', (request) => {
      if (request.url().includes('/pizza-queue?')) attempts.push(Date.now());
    });
    state.queueFailure = { status: 503, code: 'UNAVAILABLE' };
    await expect.poll(() => attempts.length, nextRead).toBe(4);
    const [first, second, third] = attempts
      .slice(1)
      .map((time, index) => time - attempts[index]);
    // 2, 4 and 8 s, less up to half. The margin is the time of the request itself.
    expect(first).toBeGreaterThanOrEqual(950);
    expect(first).toBeLessThan(3_500);
    expect(second).toBeGreaterThanOrEqual(1_950);
    expect(third).toBeGreaterThanOrEqual(3_950);

    // The server is back with the same pizza, sent twice, and a new one.
    const known = state.waiting[0];
    state.waiting = [known, known, waitingPizza(3, 'Marinara')];
    state.queueFailure = null;
    await expect(rows(page)).toHaveCount(2, nextRead);
    await expect(page.getByTestId('feed-failed')).toHaveCount(0);
  });

  test('Resync reads at once and keeps the keyboard focus', async ({
    page,
  }) => {
    const { state } = await mockBackend(page, session());
    await page.goto('/visualization3d');
    await expect(panel(page)).toContainText('No pizza is waiting to start');

    state.waiting = [waitingPizza(2, 'Diavola')];
    await resync(page).focus();
    await page.keyboard.press('Enter');
    // Well before the next read of the polling.
    await expect(rows(page)).toHaveCount(1, { timeout: 3_000 });
    await expect(resync(page)).toBeFocused();
    await resync(page).click();
    await expect(rows(page)).toHaveCount(1);
  });

  test('a hidden tab does not read the feed, and reads it at once on return', async ({
    page,
  }) => {
    const { state } = await mockBackend(page, session());
    await page.goto('/visualization3d');
    await expect(panel(page)).toContainText('No pizza is waiting to start');
    const setVisibility = (value) =>
      page.evaluate((visibility) => {
        Object.defineProperty(document, 'visibilityState', {
          configurable: true,
          get: () => visibility,
        });
        document.dispatchEvent(
          new Event('visibilitychange', { bubbles: true })
        );
      }, value);

    await setVisibility('hidden');
    await page.waitForTimeout(1_000);
    const { queueReads } = state;
    state.waiting = [waitingPizza(2, 'Diavola')];
    await page.waitForTimeout(12_000);
    expect(state.queueReads).toBe(queueReads);
    await expect(rows(page)).toHaveCount(0);

    await setVisibility('visible');
    await expect(rows(page)).toHaveCount(1, { timeout: 3_000 });
  });

  test('without network nothing is read, and the feed is read at once when it is back', async ({
    page,
    context,
  }) => {
    const { state } = await mockBackend(page, session());
    await page.goto('/visualization3d');
    await expect(panel(page)).toContainText('No pizza is waiting to start');

    await context.setOffline(true);
    await page.waitForTimeout(1_000);
    const { queueReads } = state;
    state.waiting = [waitingPizza(2, 'Diavola')];
    await page.waitForTimeout(12_000);
    expect(state.queueReads).toBe(queueReads);

    await context.setOffline(false);
    await expect(rows(page)).toHaveCount(1, { timeout: 3_000 });
  });

  test('without a first answer the error stays while it tries again', async ({
    page,
  }) => {
    const { state } = await mockBackend(page, session());
    state.queueFailure = { status: 503, code: 'UNAVAILABLE' };
    await page.goto('/visualization3d');
    await expect(page.getByTestId('feed-failed')).toBeVisible();
    await panel(page).evaluate((element) => {
      window.feedLoadings = 0;
      new MutationObserver(() => {
        if (element.textContent.includes('Loading')) window.feedLoadings += 1;
      }).observe(element, { childList: true, subtree: true });
    });
    const { queueReads } = state;
    await expect
      .poll(() => state.queueReads, nextRead)
      .toBeGreaterThan(queueReads);
    expect(await page.evaluate(() => window.feedLoadings)).toBe(0);
    state.queueFailure = null;
    await expect(panel(page)).toContainText(
      'No pizza is waiting to start',
      nextRead
    );
  });

  test('warns that a queue longer than one answer may be incomplete', async ({
    page,
  }) => {
    const { state } = await mockBackend(page, session());
    // With the started pizza, the 500 rows the API returns at most.
    state.waiting = Array.from({ length: 499 }, (_, index) => ({
      ...waitingPizza(2, 'Diavola'),
      workItemId: `order-${index}-1-1`,
      acceptanceSeq: index + 2,
    }));
    await page.goto('/visualization3d');
    await expect(rows(page)).toHaveCount(499);
    await expect(panel(page)).toContainText('too long to be read at once');

    state.waiting = state.waiting.slice(0, 5);
    await resync(page).click();
    await expect(rows(page)).toHaveCount(5);
    await expect(panel(page)).not.toContainText('too long');
  });
});
