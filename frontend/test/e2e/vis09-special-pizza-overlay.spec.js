import { test, expect as baseExpect } from './support/test.js';
import { mockBackend, staff } from './support/pizza-progress-backend.js';

/**
 * VIS09 - size and ingredients of a special pizza, chosen on top of the 3D canvas (mocked API, real
 * scene).
 */
const expect = baseExpect.configure({ timeout: 30_000 });

const GLUTEN = { id: 'a1', name: 'Gluten' };
const LACTOSE = { id: 'a2', name: 'Lactose' };
const component = (id, typeId, allergens = [], sizes = ['s1', 's2']) => ({
  id,
  name: id,
  typeId,
  allergens,
  prices: sizes.map((sizeId) => ({ sizeId, price: 1 })),
});
const sizes = [
  { sizeId: 's1', name: 'Size A' },
  { sizeId: 's2', name: 'Size B' },
];
const MENU = {
  pizzas: [
    {
      productId: 'p1',
      name: 'Demo pizza',
      defaultComponentIds: ['Thin', 'Passata', 'Provolone', 'Rucola'],
      sizes,
    },
    {
      productId: 'p2',
      name: 'Broken pizza',
      defaultComponentIds: ['Thin', 'Thick', 'Gone'],
      sizes,
    },
  ],
  componentTypes: [
    { id: 't1', name: 'Dough type', preparationRole: 'DOUGH' },
    { id: 't2', name: 'Sauce type', preparationRole: 'SAUCE' },
    { id: 't3', name: 'Cheese type', preparationRole: 'CHEESE' },
    { id: 't4', name: 'Topping type', preparationRole: 'TOPPING' },
  ],
  components: [
    component('Thin', 't1', [GLUTEN]),
    component('Thick', 't1', [GLUTEN]),
    component('Passata', 't2'),
    component('Provolone', 't3', [LACTOSE]),
    component('Rucola', 't4'),
    component('Salame', 't4', [], ['s1']),
  ],
};

const overlay = (page) => page.getByTestId('special-overlay');
const button = (page, name) =>
  overlay(page).getByRole('button', { name, exact: true });
const summary = (page) => page.getByTestId('special-summary');
const pressed = (page) =>
  overlay(page)
    .locator('[aria-pressed="true"]')
    .evaluateAll((all) => all.map((one) => one.textContent.slice(2)));
const camera = (page) =>
  page.evaluate(() => sessionStorage.getItem('laprizza.viewerCamera'));

async function openViewer(page, permissions = ['plans:generate']) {
  const { writes } = await mockBackend(page, staff(permissions));
  await page.route('**/api/v2/orders/menu', (route) =>
    route.fulfill({ json: MENU })
  );
  await page.goto('/visualization3d');
  await expect(page.locator('.viewer canvas')).toBeVisible();
  // The canvas exists before its camera controls, and a key pressed in between is lost. The camera
  // is on the mini-map once the controls have drawn their first frame.
  await expect(page.locator('.viewer-minimap-camera')).toBeVisible();
  return writes;
}
const toggle = (page) =>
  page
    .getByRole('toolbar')
    .getByRole('button', { name: 'Special pizza', exact: true });

/** The camera position, once it has stopped moving. */
async function settledCamera(page) {
  let last;
  await expect
    .poll(
      async () => {
        const before = last;
        last = await camera(page);
        return last !== null && last === before;
      },
      { intervals: [500] }
    )
    .toBe(true);
  return last;
}

test.describe('VIS09 special pizza overlay', () => {
  // The 3D scene is slow to load without a GPU.
  test.describe.configure({ mode: 'parallel', timeout: 120_000 });

  test('chooses with the mouse: replaces, adds up, removes and clears', async ({
    page,
  }) => {
    const writes = await openViewer(page);
    await toggle(page).click();
    await expect(summary(page)).toContainText('nothing chosen yet');
    await expect(button(page, 'Clear selection')).toBeDisabled();

    for (const name of ['Thin', 'Thick', 'Provolone', 'Rucola', 'Salame'])
      await button(page, name).click();
    expect(await pressed(page)).toEqual([
      'Thick',
      'Provolone',
      'Rucola',
      'Salame',
    ]);
    await overlay(page).getByLabel('Size').selectOption('s1');
    await expect(summary(page)).toContainText(
      'Size A · Thick · Provolone · Rucola · Salame'
    );
    const allergens = page.getByTestId('special-allergens');
    await expect(allergens.getByRole('listitem')).toHaveCount(2);

    await button(page, 'Provolone').click();
    await expect(button(page, 'Provolone')).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    await expect(allergens.getByRole('listitem')).toHaveCount(1);
    await expect(allergens).toContainText('Gluten');

    // No configuration for this size: it stays chosen, marked, until it is removed.
    await overlay(page).getByLabel('Size').selectOption('s2');
    const salame = overlay(page).getByRole('button', { name: 'Salame' });
    await expect(salame).toContainText('not available for this size');
    await salame.click();
    await expect(salame).toBeDisabled();

    await button(page, 'Clear selection').click();
    expect(await pressed(page)).toEqual([]);
    await expect(summary(page)).toContainText('nothing chosen yet');
    await expect(allergens).toHaveCount(0);
    expect(writes).toEqual([]);
  });

  test('starts from a menu pizza, and refuses a recipe that breaks the rules', async ({
    page,
  }) => {
    await openViewer(page);
    await toggle(page).click();
    const from = overlay(page).getByLabel('Start from a pizza of the menu');
    await from.selectOption('p1');
    await button(page, 'Use recipe').click();
    const recipe = ['Thin', 'Passata', 'Provolone', 'Rucola'];
    await expect.poll(() => pressed(page)).toEqual(recipe);
    await expect(summary(page)).toContainText('no size');

    await from.selectOption('p2');
    await button(page, 'Use recipe').click();
    const refused = overlay(page).getByRole('alert');
    await expect(refused).toContainText('Dough type: 2 in the recipe');
    await expect(refused).toContainText('ingredients that are not available');
    expect(await pressed(page)).toEqual(recipe);

    // Closing the panel keeps the selection; leaving the page does not.
    await button(page, 'Close').click();
    await expect(overlay(page)).toHaveCount(0);
    await toggle(page).click();
    await expect.poll(() => pressed(page)).toEqual(recipe);
    const menu = page.getByRole('navigation', { name: 'Primary navigation' });
    await menu.getByRole('link', { name: 'Home' }).click();
    await expect(page.locator('.viewer')).toHaveCount(0);
    await menu.getByRole('link', { name: '3D Visualization' }).click();
    await toggle(page).click();
    await expect(summary(page)).toContainText('nothing chosen yet');
  });

  test('works with the keyboard, and never moves the camera', async ({
    page,
  }) => {
    await openViewer(page);
    // The same gestures do move the camera on the view itself.
    await page.locator('.viewer').focus();
    await page.keyboard.press('ArrowLeft');
    const turned = await settledCamera(page);
    const canvas = await page.locator('.viewer canvas').boundingBox();
    await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + 200);
    await page.mouse.wheel(0, 200);
    await expect.poll(() => camera(page)).not.toBe(turned);
    const before = await settledCamera(page);

    await toggle(page).focus();
    await page.keyboard.press('Enter');
    await button(page, 'Thin').focus();
    await page.keyboard.press('Space');
    await expect(button(page, 'Thin')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Tab');
    await expect(button(page, 'Thick')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect.poll(() => pressed(page)).toEqual(['Thick']);
    for (const key of ['ArrowLeft', 'ArrowUp', '+', '-', '0', 'Home'])
      await page.keyboard.press(key);

    const box = await overlay(page).boundingBox();
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, 300);
    for (const which of ['left', 'right']) {
      await page.mouse.move(x, y);
      await page.mouse.down({ button: which });
      await page.mouse.move(x - 250, y - 60, { steps: 5 });
      await page.mouse.up({ button: which });
    }
    await page.waitForTimeout(1_000);
    expect(await camera(page)).toBe(before);
  });

  test('is only offered to who can simulate', async ({ page }) => {
    await openViewer(page, []);
    await expect(page.getByRole('toolbar')).toBeVisible();
    await expect(toggle(page)).toHaveCount(0);
  });
});
