import { test, expect as baseExpect } from './support/test.js';
import {
  EXECUTION_ID,
  OPERATOR,
  PLANNED_SLOT,
  mockBackend,
  staff,
} from './support/pizza-progress-backend.js';

/**
 * BCK17 - demonstration and operational modes of the 3D page, in a real browser.
 */

// Without a graphics card the page stops answering for seconds while the 3D scene starts.
const expect = baseExpect.configure({ timeout: 60_000 });

const viewerMode = (page) => page.getByTestId('viewer-kitchen-mode');
const status = (page) => page.getByTestId('playback-status');
const speed = (page, factor) =>
  page.getByRole('radio', { name: `${factor}×`, exact: true });
const operational = (page) => page.getByRole('radio', { name: 'Operational' });
const step = (page, name) =>
  page.getByTestId('operational-panel').getByRole('button', { name });
const dialog = (page) => page.getByRole('dialog');
const confirm = (page) =>
  dialog(page).getByRole('button', { name: 'Confirm', exact: true });

async function open(page) {
  await page.goto('/visualization3d');
  await expect(viewerMode(page)).toHaveText('Demonstration');
}

test.describe('BCK17 demonstration and operational modes', () => {
  // The 3D scene is slow to load without a GPU.
  test.describe.configure({ timeout: 180_000 });

  test('the demonstration sends nothing, and entering the operational mode records nothing', async ({
    page,
  }) => {
    const { writes } = await mockBackend(page, OPERATOR);
    await open(page);

    await page.getByRole('button', { name: 'Start simulation' }).click();
    await page.getByRole('button', { name: '+ Simulated pizza' }).click();
    await speed(page, 20).click();
    await expect(status(page)).toHaveText('Finished', { timeout: 30000 });

    await operational(page).check();
    await expect(viewerMode(page)).toHaveText('Operational');
    await expect(status(page)).toHaveText('Running');
    await expect(step(page, /Finish assembly/)).toBeEnabled();
    // Only the pizza of the queue: the simulated one is gone and cannot be simulated here.
    await expect(
      page.getByTestId('operational-panel').locator('tbody tr')
    ).toHaveCount(1);
    await expect(
      page.getByRole('button', { name: '+ Simulated pizza' })
    ).toHaveCount(0);
    expect(writes).toEqual([]);

    await page.reload();
    await expect(viewerMode(page)).toHaveText('Demonstration');
    await expect(page.getByTestId('operational-panel')).toHaveCount(0);
  });

  test('accelerated or paused playback blocks reporting', async ({ page }) => {
    await mockBackend(page, OPERATOR);
    await open(page);
    await operational(page).check();
    await expect(step(page, /Finish assembly/)).toBeEnabled();

    await speed(page, 2).click();
    await expect(step(page, /Finish assembly/)).toBeDisabled();
    await expect(page.getByTestId('reporting-blocked')).toContainText('1×');
    await speed(page, 1).click();
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(step(page, /Finish assembly/)).toBeDisabled();
    await page.getByRole('button', { name: 'Resume' }).click();
    await expect(step(page, /Finish assembly/)).toBeEnabled();
  });

  test('the keyboard takes a pizza to its completion, one confirmation each', async ({
    page,
  }) => {
    const { writes } = await mockBackend(page, OPERATOR);
    await open(page);
    await page.getByRole('radio', { name: 'Demonstration' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(viewerMode(page)).toHaveText('Operational');

    await expect(step(page, /Finish assembly/)).toBeEnabled();
    await step(page, /Finish assembly/).focus();
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    expect(writes).toEqual([]);

    for (const name of [
      /Finish assembly/,
      /Start cooking/,
      /Finish cooking/,
      /Complete pizza/,
    ]) {
      await expect(step(page, name)).toBeEnabled();
      await step(page, name).focus();
      await page.keyboard.press('Enter');
      await confirm(page).focus();
      await page.keyboard.press('Enter');
      await expect(dialog(page)).toHaveCount(0);
    }

    // BCK18: a completed pizza leaves the panel.
    await expect(
      page.getByTestId('operational-panel').locator('tbody tr')
    ).toHaveCount(0);
    expect(writes.map(({ event, body }) => [event, body])).toEqual([
      ['assembly/end', { executionId: EXECUTION_ID }],
      ['cooking/start', { executionId: EXECUTION_ID, ...PLANNED_SLOT }],
      ['cooking/end', { executionId: EXECUTION_ID }],
      ['complete', { executionId: EXECUTION_ID }],
    ]);
    expect(new Set(writes.map(({ key }) => key)).size).toBe(4);
  });

  test('after a lost answer, the same confirmation uses the same key', async ({
    page,
  }) => {
    const { writes, state } = await mockBackend(page, OPERATOR);
    await open(page);
    await operational(page).check();
    await expect(step(page, /Finish assembly/)).toBeEnabled();
    await step(page, /Finish assembly/).click();

    state.loseAnswer = true;
    const reads = state.reads;
    await confirm(page).click();
    await expect(dialog(page)).toContainText('recorded only once');
    await expect.poll(() => state.reads).toBeGreaterThan(reads);
    await confirm(page).click();
    await expect(dialog(page)).toHaveCount(0);

    expect(writes).toHaveLength(2);
    expect(writes[1]).toEqual(writes[0]);
    await expect(step(page, /Start cooking/)).toBeEnabled();
  });

  test('a refusal is explained and the execution is read again', async ({
    page,
  }) => {
    const { state } = await mockBackend(page, OPERATOR);
    await open(page);
    await operational(page).check();
    await expect(step(page, /Finish assembly/)).toBeEnabled();
    await step(page, /Finish assembly/).click();

    state.refusal = 'EXECUTION_CHANGED';
    const reads = state.reads;
    await confirm(page).click();
    await expect(dialog(page).getByRole('alert')).toContainText('Someone else');
    await expect.poll(() => state.reads).toBeGreaterThan(reads);
  });

  test('without the permission or without an Active plan there is no operational mode', async ({
    page,
  }) => {
    await mockBackend(page, staff(['plans:read']));
    await open(page);
    await expect(page.getByTestId('kitchen-mode')).toHaveCount(0);

    await page.unrouteAll();
    await mockBackend(page, OPERATOR, { plans: [] });
    await open(page);
    await expect(operational(page)).toBeDisabled();
    await expect(page.getByTestId('kitchen-mode')).toContainText(
      'There is no active plan'
    );
  });
});
