import { test, expect as baseExpect } from './support/test.js';
import { mockBackend, staff } from './support/pizza-progress-backend.js';

/**
 * VIS09 - size and ingredients of a special pizza, chosen on top of the 3D canvas (mocked API, real
 * scene).
 */
const expect = baseExpect.configure({ timeout: 30_000 });

const GLUTEN = { id: 'a1', name: 'Gluten' };
const LACTOSE = { id: 'a2', name: 'Lactose' };
/** `units`: stock units of each configured size. */
const component = (id, typeId, allergens = [], units = { s1: 1, s2: 2 }) => ({
  id,
  name: id,
  typeId,
  allergens,
  prices: Object.entries(units).map(([sizeId, stockUnits]) => ({
    sizeId,
    price: 1,
    stockUnits,
  })),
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
      defaultComponentIds: ['Thin', 'Thick', 'c-old'],
      unavailableComponents: [{ id: 'c-old', name: 'Old sauce' }],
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
    component('Thick', 't1', [GLUTEN], { s1: 1, s2: null }),
    component('Passata', 't2'),
    component('Provolone', 't3', [LACTOSE]),
    component('Rucola', 't4'),
    component('Salame', 't4', [], { s1: 1 }),
  ],
};

const sizeRule = (pizzaSizeId) => ({
  pizzaSizeId,
  assemblyRule: {
    doughBaseSeconds: 20,
    doughPerUnitSeconds: 5,
    sauceBaseSeconds: 10,
    saucePerDoughUnitSeconds: 3,
    perToppingOrCheeseEntrySeconds: 3,
  },
  cookingRule: {
    baseDurationSeconds: 60,
    perDoughUnitSeconds: 10,
    perToppingEntrySeconds: 5,
  },
});
const withRules = (kitchen, sizeRules) => ({
  ...kitchen,
  content: {
    ...kitchen.content,
    preparationRuleVersions: [{ version: 1, sizeRules }],
  },
});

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
  const { writes, state } = await mockBackend(page, staff(permissions));
  state.kitchen = withRules(state.kitchen, [sizeRule('s1'), sizeRule('s2')]);
  await page.route('**/api/v2/orders/menu', (route) =>
    route.fulfill({ json: MENU })
  );
  await page.goto('/visualization3d');
  await expect(page.locator('.viewer canvas')).toBeVisible();
  // The canvas exists before its camera controls, and a key pressed in between is lost. The camera
  // is on the mini-map once the controls have drawn their first frame.
  await expect(page.locator('.viewer-minimap-camera')).toBeVisible();
  return { writes, state };
}
const toggle = (page) =>
  page
    .getByRole('toolbar')
    .getByRole('button', { name: 'Special pizza', exact: true });

/** WCAG contrast between the text of an element and its own opaque background. */
const contrast = (locator) =>
  locator.evaluate((element) => {
    const { color, backgroundColor } = getComputedStyle(element);
    const luminance = (rgb) => {
      const [r, g, b] = rgb
        .match(/[\d.]+/g)
        .slice(0, 3)
        .map((value) => value / 255)
        .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const [dark, light] = [color, backgroundColor]
      .map(luminance)
      .sort((x, y) => x - y);
    return (light + 0.05) / (dark + 0.05);
  });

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
    const { writes } = await openViewer(page);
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
    await expect(refused).toContainText(
      'Dough type: 1 at most, not Thin, Thick'
    );
    await expect(refused).toContainText('Old sauce is not available');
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

  test('resolves the recipe for the size, and names what is missing', async ({
    page,
  }) => {
    const { writes } = await openViewer(page);
    await toggle(page).click();
    const size = overlay(page).getByLabel('Size');
    const bom = page.getByTestId('special-bom');
    const problems = page.getByTestId('special-problems').getByRole('listitem');
    await expect(problems).toHaveCount(0);

    await button(page, 'Salame').click();
    await expect(problems).toHaveText([
      'Choose a size',
      'Dough type is missing',
    ]);
    await button(page, 'Thin').click();
    await size.selectOption('s1');
    await expect(bom).toHaveText(
      'Valid recipe. Dough units: 1. Ingredients: 2.'
    );

    await size.selectOption('s2');
    await expect(problems).toHaveText([
      'Salame is not configured for size Size B',
    ]);
    await expect(bom).toHaveCount(0);
    await button(page, 'Thick').click();
    await expect(problems).toHaveText([
      'Thick has no dough units defined for size Size B',
      'Salame is not configured for size Size B',
    ]);

    // A pizza of the menu goes through the same validation.
    await overlay(page)
      .getByLabel('Start from a pizza of the menu')
      .selectOption('p1');
    await button(page, 'Use recipe').click();
    await expect(bom).toHaveText(
      'Valid recipe. Dough units: 2. Ingredients: 4.'
    );
    expect(writes).toEqual([]);
  });

  test('names the preparation times that the kitchen does not have', async ({
    page,
  }) => {
    const { state } = await openViewer(page);
    const broken = sizeRule('s2');
    delete broken.cookingRule.perToppingEntrySeconds;
    state.kitchen = withRules(state.kitchen, [broken]);
    let isDown = true;
    await page.route('**/api/v2/kitchen-configurations/active', (route) =>
      isDown ? route.fulfill({ status: 500, json: {} }) : route.fallback()
    );
    await toggle(page).click();
    const failure = page.getByTestId('special-timing-error');
    await expect(failure).toContainText('could not be read');
    await button(page, 'Thin').click();
    await overlay(page).getByLabel('Size').selectOption('s1');
    const problems = page.getByTestId('special-problems').getByRole('listitem');
    await expect(problems).toHaveText([
      'The preparation times of the kitchen were not read yet',
    ]);

    isDown = false;
    await failure.getByRole('button', { name: 'Try again' }).click();
    await expect(problems).toHaveText([
      'The active kitchen has no preparation times for size Size A',
    ]);
    await expect(failure).toHaveCount(0);
    await overlay(page).getByLabel('Size').selectOption('s2');
    await expect(problems).toHaveText([
      'Size Size B has no valid preparation time: cooking, time per topping',
    ]);
  });

  test('creates the request of a valid selection, and sends nothing', async ({
    page,
  }) => {
    const { writes } = await openViewer(page);
    await toggle(page).click();
    const order = button(page, 'Special Order!');
    const request = page.getByTestId('special-order');
    const size = overlay(page).getByLabel('Size');
    await expect(order).toBeDisabled();
    await expect(order).toHaveAccessibleDescription(
      'Choose a size and at least a dough first.'
    );

    await button(page, 'Thin').click();
    await expect(order).toBeDisabled();
    await expect(order).toHaveAccessibleDescription(/Choose a size/);
    await size.selectOption('s1');
    await expect(order).toBeEnabled();
    await expect(request).toHaveCount(0);
    await order.click();
    await expect(request).toContainText(
      'Special pizza request created (simulation). It is not a customer order and has not been sent.'
    );
    const id = request.locator('small');
    await expect(id).toHaveText(/^special-[0-9a-f-]{36}$/);
    const first = await id.textContent();

    // The same selection is the same pizza, also after closing the panel.
    await order.click();
    await expect(id).toHaveText(first);
    await button(page, 'Close').click();
    await toggle(page).click();
    await expect(id).toHaveText(first);

    // Another selection is another pizza.
    await button(page, 'Rucola').click();
    await expect(request).toHaveCount(0);
    await order.press('Enter');
    await expect(id).toHaveText(/^special-/);
    await expect(id).not.toHaveText(first);

    await size.selectOption('');
    await expect(order).toBeDisabled();
    await expect(request).toHaveCount(0);
    expect(writes).toEqual([]);
  });

  test('changes nothing in the restaurant: the whole journey only reads', async ({
    page,
  }) => {
    // Every request of the browser, whatever its method: the mocked API only records the POST ones.
    const requests = [];
    page.on('request', (request) => {
      const { pathname } = new URL(request.url());
      if (pathname.startsWith('/api/'))
        requests.push({
          method: request.method(),
          path: pathname.replace(/^\/api\/v\d+/, ''),
        });
    });
    await openViewer(page);
    await toggle(page).click();
    const order = button(page, 'Special Order!');
    const request = page.getByTestId('special-order');
    await overlay(page)
      .getByLabel('Start from a pizza of the menu')
      .selectOption('p1');
    await button(page, 'Use recipe').click();
    await overlay(page).getByLabel('Size').selectOption('s1');
    await order.click();
    await order.click();
    await expect(request).toHaveCount(1);
    const id = await request.locator('small').textContent();

    // Neither the queue nor the plan of the viewer has it.
    await expect(page.getByText(id)).toHaveCount(1);
    await expect(page.locator('.viewer-timeline-bar.special')).toHaveCount(0);
    await expect(page.getByTestId('playback-simulation')).toHaveCount(0);

    await button(page, 'Salame').click();
    await order.click();
    await button(page, 'Clear selection').click();
    await button(page, 'Close').click();
    const menu = page.getByRole('navigation', { name: 'Primary navigation' });
    await menu.getByRole('link', { name: 'Home' }).click();
    await expect(page.locator('.viewer')).toHaveCount(0);

    const paths = requests.map(({ path }) => path);
    expect(paths).toContain('/orders/menu');
    expect(paths).toContain('/kitchen-configurations/active');
    expect(
      requests.filter(
        ({ method, path }) => method !== 'GET' && !path.startsWith('/auth/')
      )
    ).toEqual([]);
  });

  test('without the menu service it offers nothing, until it is read again', async ({
    page,
  }) => {
    const { writes } = await openViewer(page);
    let isDown = true;
    await page.route('**/api/v2/orders/menu', (route) =>
      isDown ? route.fulfill({ status: 503, json: {} }) : route.fallback()
    );
    await page.reload();
    await toggle(page).click();
    const failure = overlay(page).getByTestId('special-options-error');
    await expect(failure).toContainText(
      'The sizes and ingredients could not be loaded.'
    );
    expect(await contrast(failure)).toBeGreaterThan(4.5);
    await expect(overlay(page).getByRole('combobox')).toHaveCount(0);
    await expect(button(page, 'Special Order!')).toHaveCount(0);

    isDown = false;
    await failure.getByRole('button', { name: 'Try again' }).click();
    await expect(failure).toHaveCount(0);
    await button(page, 'Thin').click();
    await overlay(page).getByLabel('Size').selectOption('s1');
    await button(page, 'Special Order!').click();
    await expect(page.getByTestId('special-order')).toBeVisible();

    // Down again: what was read stays, with a warning, and so does the selection.
    isDown = true;
    await button(page, 'Close').click();
    await toggle(page).click();
    await expect(failure).toContainText('may have changed');
    expect(await contrast(failure)).toBeGreaterThan(4.5);
    expect(await pressed(page)).toEqual(['Thin']);
    await expect(page.getByTestId('special-order')).toBeVisible();
    expect(writes).toEqual([]);
  });

  test('starts again when the page is entered again', async ({ page }) => {
    await openViewer(page);
    const request = page.getByTestId('special-order');
    const choose = async () => {
      await button(page, 'Thin').click();
      await overlay(page).getByLabel('Size').selectOption('s1');
      await button(page, 'Special Order!').click();
      return request.locator('small').textContent();
    };
    await toggle(page).click();
    const first = await choose();

    const menu = page.getByRole('navigation', { name: 'Primary navigation' });
    await menu.getByRole('link', { name: 'Home' }).click();
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect(overlay(page)).toHaveCount(0);
    await page.goBack();
    await expect(page.locator('.viewer canvas')).toHaveCount(1);
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
    await expect(overlay(page)).toHaveCount(0);

    await toggle(page).click();
    await expect(summary(page)).toContainText('nothing chosen yet');
    await expect(overlay(page).getByLabel('Size')).toHaveValue('');
    await expect(request).toHaveCount(0);
    // The same choices are now another pizza.
    expect(await choose()).not.toBe(first);
  });

  test('a menu pizza replaces the choices, can be changed and cleared, with its allergens', async ({
    page,
  }) => {
    await openViewer(page);
    await toggle(page).click();
    const size = overlay(page).getByLabel('Size');
    const from = overlay(page).getByLabel('Start from a pizza of the menu');
    const allergens = page
      .getByTestId('special-allergens')
      .getByRole('listitem');
    const order = button(page, 'Special Order!');
    const request = page.getByTestId('special-order');

    await size.selectOption('s1');
    await button(page, 'Thick').click();
    await button(page, 'Salame').click();
    await expect(allergens).toHaveText([/Gluten$/]);

    // The recipe replaces the ingredients and keeps the size.
    await from.selectOption('p1');
    await button(page, 'Use recipe').click();
    await expect
      .poll(() => pressed(page))
      .toEqual(['Thin', 'Passata', 'Provolone', 'Rucola']);
    await expect(size).toHaveValue('s1');
    await expect(allergens).toHaveText([/Gluten$/, /Lactose$/]);
    await order.click();
    await expect(request).toBeVisible();

    // Changing it is another request, with the allergens of what is left.
    await button(page, 'Provolone').click();
    await expect(allergens).toHaveText([/Gluten$/]);
    await expect(request).toHaveCount(0);
    await button(page, 'Thin').click();
    await expect(allergens).toHaveCount(0);
    await expect(order).toBeDisabled();

    await button(page, 'Provolone').click();
    await expect(allergens).toHaveText([/Lactose$/]);
    await button(page, 'Clear selection').click();
    expect(await pressed(page)).toEqual([]);
    await expect(size).toHaveValue('');
    await expect(allergens).toHaveCount(0);
    await expect(order).toBeDisabled();

    // After clearing, the recipe can be used again.
    await button(page, 'Use recipe').click();
    await expect(allergens).toHaveText([/Gluten$/, /Lactose$/]);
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
