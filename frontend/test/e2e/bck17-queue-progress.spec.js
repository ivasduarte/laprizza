import { test, expect } from './support/test.js';
import {
  EXECUTION_ID,
  OPERATOR,
  PLANNED_SLOT,
  mockBackend,
  staff,
} from './support/pizza-progress-backend.js';

/** BCK17 - progress recorded from the pizza queue, in a real browser. */

const row = (page) => page.locator('tbody tr');
const step = (page, name) => row(page).getByRole('button', { name });
const dialog = (page) => page.getByRole('dialog');
const confirm = (page) =>
  dialog(page).getByRole('button', { name: 'Confirm', exact: true });

test.describe('BCK17 progress from the pizza queue', () => {
  test('the keyboard takes a pizza to its completion, one step at a time', async ({
    page,
  }) => {
    const { writes } = await mockBackend(page, OPERATOR);
    await page.goto('/pizza-queue');

    for (const name of [
      /Finish assembly/,
      /Start cooking/,
      /Finish cooking/,
      /Complete pizza/,
    ]) {
      await expect(row(page).getByRole('button')).toHaveCount(1);
      await step(page, name).focus();
      await page.keyboard.press('Enter');
      await expect(confirm(page)).toBeEnabled();
      await confirm(page).focus();
      await page.keyboard.press('Enter');
      await expect(dialog(page)).toHaveCount(0);
      await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    }

    // BCK18: a completed pizza leaves the queue.
    await expect(row(page)).toHaveCount(0);
    expect(writes.map(({ event, body }) => [event, body])).toEqual([
      ['assembly/end', { executionId: EXECUTION_ID }],
      ['cooking/start', { executionId: EXECUTION_ID, ...PLANNED_SLOT }],
      ['cooking/end', { executionId: EXECUTION_ID }],
      ['complete', { executionId: EXECUTION_ID }],
    ]);
  });

  test('a cooked pizza waits for its completion, also after a refusal (BCK18)', async ({
    page,
  }) => {
    const { state, recordElsewhere } = await mockBackend(page, OPERATOR);
    recordElsewhere('assembly/end');
    recordElsewhere('cooking/start', PLANNED_SLOT);
    recordElsewhere('cooking/end');
    await page.goto('/pizza-queue');
    await expect(row(page)).toContainText('Cooked');
    await step(page, /Complete pizza/).click();

    state.refusal = 'ORDER_NOT_IN_PREPARATION';
    await confirm(page).click();
    await expect(dialog(page).getByRole('alert')).toContainText(
      'not in preparation'
    );
    await confirm(page).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.getByText('Pizza completed.')).toBeVisible();
    await expect(row(page)).toHaveCount(0);
  });

  test('a double click records one event', async ({ page }) => {
    const { writes } = await mockBackend(page, OPERATOR);
    await page.goto('/pizza-queue');
    await step(page, /Finish assembly/).click();
    await confirm(page).dblclick();
    await expect(step(page, /Start cooking/)).toBeEnabled();
    expect(writes).toHaveLength(1);
  });

  test('after a refusal, the row shows the current state', async ({ page }) => {
    const { state, recordElsewhere } = await mockBackend(page, OPERATOR);
    await page.goto('/pizza-queue');
    await expect(row(page)).toContainText('In assembly since');
    await step(page, /Finish assembly/).click();

    recordElsewhere('assembly/end');
    state.refusal = 'ASSEMBLY_ALREADY_ENDED';
    await confirm(page).click();
    await expect(dialog(page).getByRole('alert')).toContainText(
      'already ended'
    );
    await expect(row(page)).toContainText('Assembly finished');
    await page.keyboard.press('Escape');
    await expect(step(page, /Start cooking/)).toBeEnabled();
  });

  test('without the permission there is no progress and nothing is read', async ({
    page,
  }) => {
    const { state } = await mockBackend(
      page,
      staff(['orders:queue:read', 'plans:read', 'preparations:start'])
    );
    await page.goto('/pizza-queue');
    await expect(row(page)).toContainText('In preparation');
    await expect(row(page).getByRole('button')).toHaveCount(0);
    expect(state.reads).toBe(0);
  });
});
