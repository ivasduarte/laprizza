import { test, expect } from './support/test.js';
import { SESSIONS } from './support/sessions.js';

const CHEESE = {
  id: '6650f1c2a9b3e4d5f6a7b801',
  name: 'Cheese',
  assemblyOrder: 3,
  minQuantity: 0,
  maxQuantity: 1,
  isActive: true,
  isSystem: true,
};
const HERBS = {
  ...CHEESE,
  id: '6650f1c2a9b3e4d5f6a7b802',
  name: 'Herbs',
  assemblyOrder: 5,
  isSystem: false,
};

/** Simulates a Manager session and the component types. `conflictCode` is the code of every 409. */
async function openTypes(
  page,
  { types = [CHEESE, HERBS], conflictCode, path = '' } = {}
) {
  const writes = [];
  await page.route('**/api/v2/auth/refresh', (route) =>
    route.fulfill({ json: SESSIONS.MANAGER })
  );
  await page.route('**/api/v2/auth/me', (route) =>
    route.fulfill({ json: SESSIONS.MANAGER.user })
  );
  await page.route('**/api/v2/pizza-component-type**', (route) =>
    route.fulfill({ json: types })
  );
  await page.route('**/api/v2/pizza-component-type/*', (route) => {
    const request = route.request();
    if (request.method() !== 'GET') {
      writes.push(request.method());
      return route.fulfill({
        status: 409,
        json: {
          error: { status: 409, code: conflictCode, message: 'Conflict' },
        },
      });
    }
    const id = new URL(request.url()).pathname.split('/').pop();
    return route.fulfill({ json: types.find((type) => type.id === id) });
  });
  await page.goto(`/pizza-component-types${path}`);
  return writes;
}

const button = (scope, name) => scope.getByRole('button', { name });
const SYSTEM_ERROR = 'The base component types cannot be changed or removed.';

test('a base type is identified and has no edit or remove actions', async ({
  page,
}) => {
  await openTypes(page);

  const cheese = page.getByRole('row', { name: /Cheese/ });
  await expect(cheese.getByText('Base type')).toBeVisible();
  await expect(button(cheese, 'Edit: Cheese')).toHaveCount(0);

  await button(cheese, 'View: Cheese').click();
  await expect(
    page.getByText('It cannot be changed or removed.')
  ).toBeVisible();
  await expect(button(page, 'Edit')).toHaveCount(0);
  await expect(button(page, 'Remove')).toHaveCount(0);
});

test('the other types keep their actions', async ({ page }) => {
  await openTypes(page);

  const herbs = page.getByRole('row', { name: /Herbs/ });
  await expect(herbs.getByText('Base type')).toHaveCount(0);
  await expect(button(herbs, 'Edit: Herbs')).toBeVisible();

  await button(herbs, 'View: Herbs').click();
  await expect(button(page, 'Edit')).toBeVisible();
  await expect(button(page, 'Remove')).toBeVisible();
});

test('the edit URL of a base type shows its details instead of the form', async ({
  page,
}) => {
  await openTypes(page, { path: `?id=${CHEESE.id}&mode=edit` });

  await expect(
    page.getByText('It cannot be changed or removed.')
  ).toBeVisible();
  await expect(page.getByLabel(/Maximum quantity/)).toHaveCount(0);
});

// The page was loaded before the type became protected, so it still shows the actions.
test('a protected type shows the right error after a refused change', async ({
  page,
}) => {
  const writes = await openTypes(page, {
    types: [{ ...CHEESE, isSystem: false }],
    conflictCode: 'SYSTEM_COMPONENT_TYPE',
    path: `?id=${CHEESE.id}&mode=edit`,
  });

  await page.getByLabel(/Maximum quantity/).fill('2');
  await button(page, 'Save').click();

  await expect(page.getByText(SYSTEM_ERROR)).toBeVisible();
  await expect(page.getByText(/already has this name/)).toHaveCount(0);
  expect(writes).toEqual(['PUT']);
});

test('a protected type shows the right error after a refused removal', async ({
  page,
}) => {
  const writes = await openTypes(page, {
    types: [{ ...CHEESE, isSystem: false }],
    conflictCode: 'SYSTEM_COMPONENT_TYPE',
    path: `?id=${CHEESE.id}`,
  });

  await button(page, 'Remove').click();
  await button(page.getByRole('dialog'), 'Remove').click();

  await expect(page.getByText(SYSTEM_ERROR)).toBeVisible();
  await expect(page.getByText(/there are products of this type/)).toHaveCount(
    0
  );
  expect(writes).toEqual(['DELETE']);
});

test('the other conflicts keep their messages', async ({ page }) => {
  await openTypes(page, {
    types: [HERBS],
    conflictCode: 'CONFLICT',
    path: `?id=${HERBS.id}&mode=edit`,
  });
  await button(page, 'Save').click();
  await expect(page.getByText(/already has this name/).first()).toBeVisible();

  await page.goto(`/pizza-component-types?id=${HERBS.id}`);
  await button(page, 'Remove').click();
  await button(page.getByRole('dialog'), 'Remove').click();
  await expect(page.getByText(/there are products of this type/)).toBeVisible();
});
