import { test, expect } from './support/test.js';
import {
  KITCHEN,
  OPERATOR,
  PLAN,
  mockBackend,
} from './support/pizza-progress-backend.js';
import { SESSIONS } from './support/sessions.js';

/**
 * WEB10 - a plan that does not fit the active configuration is not executed, one whose
 * configuration is gone is not played, and both say why and how to plan again.
 */

const MANAGER = {
  ...SESSIONS.MANAGER,
  user: {
    ...SESSIONS.MANAGER.user,
    permissions: [
      ...new Set([
        ...SESSIONS.MANAGER.user.permissions,
        ...OPERATOR.user.permissions,
        'plans:generate',
      ]),
    ],
  },
};
const VERSION = KITCHEN.content.resourceConfigVersion;
const newerKitchen = {
  ...KITCHEN,
  content: { ...KITCHEN.content, resourceConfigVersion: VERSION + 1 },
};
const otherKitchen = { ...KITCHEN, id: 'kc-other', name: 'Other kitchen' };
/** The plan made again for the active configuration. */
const planFor = ({ id, content }) => {
  const versions = {
    ...PLAN.result.versions,
    snapshotId: 'snap-replanned',
    kitchenConfigurationId: id,
    resourceConfigVersion: content.resourceConfigVersion,
  };
  return {
    ...PLAN,
    id: 'plan-2',
    planVersion: 2,
    inputVersions: versions,
    result: { ...PLAN.result, versions },
  };
};

const operational = (page) => page.getByRole('radio', { name: 'Operational' });
const mode = (page) => page.getByTestId('kitchen-mode');
const finishAssembly = (page) =>
  page
    .getByTestId('operational-panel')
    .getByRole('button', { name: /Finish assembly/ });
const replan = (page) =>
  page.getByRole('link', { name: 'Generate a new plan' });
/** The page reads the active plan and kitchen every 10 s. */
const nextRead = { timeout: 30_000 };

test.describe('WEB10 incompatible plans', () => {
  // The 3D scene is slow to load without a GPU.
  test.describe.configure({ timeout: 120_000 });

  for (const [change, kitchen, reason] of [
    ['its resources change', newerKitchen, 'The kitchen resources changed'],
    ['another kitchen is activated', otherKitchen, 'Another kitchen was'],
  ]) {
    test(`the execution stops when ${change}, until there is a new active plan`, async ({
      page,
    }) => {
      const { state, writes } = await mockBackend(page, MANAGER);
      await page.goto('/visualization3d');
      await operational(page).check();
      await expect(finishAssembly(page)).toBeEnabled();
      await expect(replan(page)).toHaveCount(0);

      state.kitchen = kitchen;
      await expect(page.getByTestId('reporting-blocked')).toContainText(
        reason,
        nextRead
      );
      await expect(finishAssembly(page)).toBeDisabled();
      await expect(replan(page)).toHaveAttribute('href', '/ai?tab=preparation');

      state.plans = [planFor(kitchen)];
      await expect(finishAssembly(page)).toBeEnabled(nextRead);
      await expect(replan(page)).toHaveCount(0);
      await expect(page.getByTestId('playback-mode')).toContainText(
        'snap-replanned'
      );
      expect(writes).toEqual([]);
    });
  }

  test('an open confirmation is blocked too', async ({ page }) => {
    const { state, writes } = await mockBackend(page, MANAGER);
    await page.goto('/visualization3d');
    await operational(page).check();
    await finishAssembly(page).click();
    const dialog = page.getByRole('dialog');
    const confirm = dialog.getByRole('button', {
      name: 'Confirm',
      exact: true,
    });
    await expect(confirm).toBeEnabled();

    state.kitchen = newerKitchen;
    await expect(confirm).toBeDisabled(nextRead);
    await expect(dialog).toContainText('The kitchen resources changed');
    expect(writes).toEqual([]);
  });

  test('who cannot generate plans is told to ask a manager', async ({
    page,
  }) => {
    await mockBackend(page, OPERATOR, { kitchen: newerKitchen });
    await page.goto('/visualization3d');
    await expect(mode(page)).toContainText('The kitchen resources changed');
    await expect(mode(page)).toContainText('Ask a manager to generate');
    await expect(operational(page)).toBeDisabled();
    await expect(replan(page)).toHaveCount(0);
  });

  test('a plan whose kitchen no longer exists is not played', async ({
    page,
  }) => {
    await mockBackend(page, MANAGER, { kitchen: otherKitchen });
    await page.goto(`/visualization3d?plan=${PLAN.id}`);
    await expect(
      page.getByText('The kitchen configuration of this plan no longer exists')
    ).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(0);

    await replan(page).click();
    await expect(page).toHaveURL(/\/ai\?tab=preparation$/);
    await expect(
      page.getByRole('tab', { name: 'Preparation plan', selected: true })
    ).toBeVisible();
  });
});
