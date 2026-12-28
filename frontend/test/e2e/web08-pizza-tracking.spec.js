import { test, expect } from './support/test.js';
import {
  EXECUTION_ID,
  OPERATOR,
  mockBackend,
  staff,
} from './support/pizza-progress-backend.js';

/** WEB08 - from the queue to the order, the execution of the pizza and the 3D viewer. */

const ORDER = '507f1f77bcf86cd799439011';
const PIZZA = 'ord-0001-0-0'; // started, in the plan
const QUEUED = 'ord-0001-1-0'; // in the plan, not started
const UNPLANNED = 'ord-0009-0-0';

const READER = staff(['orders:read', 'orders:queue:read', 'plans:read']);
const STAFF = {
  ...OPERATOR,
  user: {
    ...OPERATOR.user,
    permissions: [...OPERATOR.user.permissions, 'orders:read'],
  },
};
const tracking = (page) => page.getByTestId('pizza-tracking');
const choose = (page, id) =>
  tracking(page).getByRole('link', { name: new RegExp(id) });

async function mockOrder(page, session) {
  const backend = await mockBackend(page, session);
  await page.route(`**/api/v2/orders/${ORDER}`, (route) =>
    route.fulfill({
      json: {
        id: ORDER,
        status: 'IN_PREPARATION',
        submission: {
          status: 'ACCEPTED',
          submittedAt: '2026-12-10T09:58:00.000Z',
        },
        deliveryMarker: 'M07',
        items: [
          {
            index: 0,
            kind: 'PREDEFINED',
            pizza: { name: 'Margherita' },
            size: { name: 'M' },
            quantity: 3,
            unitPrice: 9,
            lineTotal: 27,
            components: [],
            allergens: [],
          },
        ],
        total: 27,
        pizzas: [
          { id: PIZZA, itemIndex: 0, status: 'IN_PROGRESS' },
          { id: QUEUED, itemIndex: 0, status: 'QUEUED' },
          { id: UNPLANNED, itemIndex: 0, status: 'QUEUED' },
        ],
      },
    })
  );
  return backend;
}

test.describe('WEB08 plan, execution and viewer of a pizza', () => {
  test.describe.configure({ timeout: 90000 }); // the 3D scene is slow without a GPU

  test('shows the plan and the execution of the chosen pizza', async ({
    page,
  }) => {
    const { writes } = await mockOrder(page, STAFF);
    await page.goto(`/orders?id=${ORDER}`);
    await expect(tracking(page)).toContainText('Choose a pizza');

    await choose(page, PIZZA).click();
    await expect(tracking(page)).toContainText(EXECUTION_ID);
    await expect(tracking(page)).toContainText('In progress');
    await expect(tracking(page)).toContainText('Started on time');

    await choose(page, QUEUED).click();
    await expect(tracking(page)).toContainText('Not started');
    await expect(tracking(page)).toContainText('emp-2');
    await expect(tracking(page)).not.toContainText(EXECUTION_ID);

    await choose(page, UNPLANNED).click();
    await expect(tracking(page)).toContainText('not in the active plan');
    await expect(
      tracking(page).getByRole('link', { name: /3D kitchen/ })
    ).toHaveCount(0);
    expect(writes).toEqual([]);
  });

  test('replays the plan with the pizza highlighted, without entering the operational mode', async ({
    page,
  }) => {
    const { writes } = await mockOrder(page, STAFF);
    await page.goto(`/orders?id=${ORDER}&pizza=${PIZZA}`);
    await tracking(page)
      .getByRole('link', { name: /3D kitchen/ })
      .click();

    const note = page.getByTestId('selected-pizza');
    const bar = page.locator('.viewer-timeline-bar.selected').first();
    await expect(note).toContainText(PIZZA);
    await expect(note).toContainText('highlighted');
    await expect(bar).toHaveAttribute('title', new RegExp(PIZZA));
    await expect(page.getByTestId('viewer-kitchen-mode')).toHaveText(
      'Demonstration'
    );

    await page.getByRole('radio', { name: 'Operational' }).check();
    await expect(page.locator('tr.is-selected')).toContainText(PIZZA);
    await expect(note).toContainText('highlighted');
    await expect(bar).toHaveAttribute('title', new RegExp(PIZZA));
    expect(writes).toEqual([]);
  });

  test('works without the permission to record progress', async ({ page }) => {
    await mockOrder(page, READER);
    await page.goto(`/visualization3d?plan=plan-1&pizza=${PIZZA}`);
    await expect(page.getByTestId('kitchen-mode')).toHaveCount(0);
    await expect(page.getByTestId('selected-pizza')).toContainText(
      'highlighted'
    );

    await page.goto(`/visualization3d?plan=plan-1&pizza=${UNPLANNED}`);
    await expect(page.getByTestId('selected-pizza')).toContainText(
      'not in the plan on screen'
    );

    await page.goto(`/visualization3d?pizza=${PIZZA}`);
    await expect(page.getByTestId('selected-pizza')).toContainText(
      'Choose its plan'
    );
  });
});
