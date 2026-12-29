import { test, expect } from './support/test.js';
import {
  KITCHEN,
  OPERATOR,
  PLAN,
  mockBackend,
} from './support/pizza-progress-backend.js';

/**
 * WEB10 - a reload shows the same plan from the same camera position, with all the data read again.
 */

const session = () => structuredClone(OPERATOR);
const playback = (page) => page.getByTestId('viewer-playback');
const cameraMark = (page) => page.locator('.viewer-minimap-camera');
const saved = (page) =>
  page.evaluate(() =>
    JSON.parse(sessionStorage.getItem('laprizza.viewerCamera'))
  );
const mark = async (page) => ({
  x: Number(await cameraMark(page).getAttribute('cx')),
  z: Number(await cameraMark(page).getAttribute('cy')),
});

/** Turns the camera with the keyboard and waits until its position is saved. */
async function turnCamera(page, key = 'ArrowLeft') {
  await expect(cameraMark(page)).toBeVisible();
  const before = await saved(page);
  await page.locator('.viewer').focus();
  for (let step = 0; step < 6; step += 1) await page.keyboard.press(key);
  await expect.poll(() => saved(page)).not.toEqual(before);
  // Until the camera has stopped.
  await expect
    .poll(async () => {
      const first = await saved(page);
      await page.waitForTimeout(400);
      return JSON.stringify(first) === JSON.stringify(await saved(page));
    })
    .toBe(true);
  return saved(page);
}

/** The camera on screen (its mark on the mini-map) is the one that was saved. */
async function expectMark(page, expected) {
  await expect
    .poll(async () => {
      const { x, z } = await mark(page);
      return Math.hypot(x - expected.x, z - expected.z);
    })
    .toBeLessThan(0.1);
}

test.describe('WEB10 restore after a reload', () => {
  // The 3D scene is slow to load without a GPU.
  test.describe.configure({ mode: 'parallel', timeout: 90_000 });

  test('the plan and the camera are the same, and the data is read again', async ({
    page,
  }) => {
    const { state } = await mockBackend(page, session());
    await page.goto(`/visualization3d?plan=${PLAN.id}`);
    await expect(playback(page)).toContainText('Running');
    await expect(cameraMark(page)).toBeVisible();
    const initial = await mark(page);
    const camera = await turnCamera(page);
    const turned = await mark(page);
    expect(
      Math.hypot(turned.x - initial.x, turned.z - initial.z)
    ).toBeGreaterThan(1);

    // Changed in the back end meanwhile.
    state.kitchen = { ...KITCHEN, name: 'Renamed kitchen' };
    const reads = [];
    page.on('request', (one) => reads.push(new URL(one.url()).pathname));
    await page.reload();

    await expect(playback(page)).toContainText('Running');
    await expect(page.locator('select').first()).toHaveValue(PLAN.id);
    await expect(page.getByTestId('viewer-active-config')).toContainText(
      'Renamed kitchen'
    );
    await expectMark(page, turned);
    expect((await saved(page)).position.y).toBeCloseTo(camera.position.y, 3);
    for (const path of [
      `/preparation-plans/${PLAN.id}`,
      `/kitchen-configurations/${KITCHEN.id}`,
      '/assembly-line-configurations/line-1',
      '/pizza-queue',
    ])
      expect(reads.some((one) => one.endsWith(path))).toBe(true);
  });

  test('only ids and the camera position are stored', async ({ page }) => {
    await mockBackend(page, session());
    await page.goto(`/visualization3d?plan=${PLAN.id}`);
    await expect(playback(page)).toContainText('Running');
    await turnCamera(page);
    const stored = await page.evaluate(() => ({ ...sessionStorage }));
    expect(Object.keys(stored)).toEqual(['laprizza.viewerCamera']);
    const value = JSON.parse(stored['laprizza.viewerCamera']);
    expect(Object.keys(value).sort()).toEqual(['position', 'target', 'view']);
    expect(value.view).toBe(`${KITCHEN.id}:1`);
  });

  test('"Reset view" is also the view after the reload', async ({ page }) => {
    await mockBackend(page, session());
    await page.goto('/visualization3d');
    await expect(cameraMark(page)).toBeVisible();
    const initial = await mark(page);
    await turnCamera(page);
    await page.getByRole('button', { name: 'Reset view' }).click();
    await expect.poll(() => saved(page)).toBeNull();
    await expectMark(page, initial);
    await page.reload();
    await expect(cameraMark(page)).toBeVisible();
    await expectMark(page, initial);
  });

  test('another layout of the kitchen starts with the initial view', async ({
    page,
  }) => {
    const { state } = await mockBackend(page, session());
    await page.goto('/visualization3d');
    await expect(cameraMark(page)).toBeVisible();
    const initial = await mark(page);
    await turnCamera(page);
    state.kitchen = {
      ...KITCHEN,
      content: { ...KITCHEN.content, layoutVersion: 2 },
    };
    await page.reload();
    await expect(cameraMark(page)).toBeVisible();
    await expectMark(page, initial);
  });

  test('a plan that no longer exists is explained, and no other takes its place', async ({
    page,
  }) => {
    const { state } = await mockBackend(page, session());
    await page.goto(`/visualization3d?plan=${PLAN.id}`);
    await expect(playback(page)).toContainText('Running');
    state.plans = [{ ...PLAN, id: '6b00000000000000000000ff' }];
    await page.route(
      (url) => url.pathname.endsWith(`/preparation-plans/${PLAN.id}`),
      (route) =>
        route.fulfill({
          status: 404,
          json: { error: { status: 404, code: 'NOT_FOUND' } },
        })
    );
    await page.reload();
    await expect(
      page.getByRole('alert').filter({ hasText: /plan/i }).first()
    ).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`plan=${PLAN.id}`));
  });
});
