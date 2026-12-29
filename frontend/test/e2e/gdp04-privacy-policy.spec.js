import { test, expect } from './support/test.js';
import { SESSIONS } from './support/sessions.js';

/** GDP04 - public Privacy Policy, version history and publication by the Manager. */
const policy = (version) => ({
  version,
  publishedAt: `2026-12-${10 + version}T10:00:00.000Z`,
  content: {
    en: `# LaPrizza policy v${version}\n\n| Data | Retention |\n| --- | --- |\n| Email | Account |\n\n<script>window.hacked = true</script>`,
    pt: `# Política LaPrizza v${version}`,
  },
});

async function mockPolicies(page, versions, persona) {
  const published = [];
  if (persona) {
    await page.route('**/api/v2/auth/refresh', (route) =>
      route.fulfill({ json: SESSIONS[persona] })
    );
  }
  await page.route('**/api/v2/privacy-policy**', (route) =>
    versions.length
      ? route.fulfill({ json: versions.at(-1) })
      : route.fulfill({
          status: 404,
          json: { error: { status: 404, code: 'PRIVACY_POLICY_NOT_FOUND' } },
        })
  );
  await page.route('**/api/v2/privacy-policy/versions', (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON();
      published.push(body);
      const next = { ...policy(versions.length + 1), content: body.content };
      versions.push(next);
      return route.fulfill({ status: 201, json: next });
    }
    return route.fulfill({
      json: [...versions]
        .reverse()
        .map(({ version, publishedAt }) => ({ version, publishedAt })),
    });
  });
  await page.route('**/api/v2/privacy-policy/versions/*', (route) => {
    const version = Number(route.request().url().split('/').pop());
    return route.fulfill({ json: versions[version - 1] });
  });
  return published;
}

for (const persona of [null, 'CUSTOMER']) {
  test(`${persona ?? 'Guest'} opens the policy from the footer and reads a previous version`, async ({
    page,
  }) => {
    await mockPolicies(page, [policy(1), policy(2)], persona);
    await page.goto('/');
    await page
      .getByRole('contentinfo')
      .getByRole('link', { name: 'Privacy Policy' })
      .click();

    await expect(
      page.getByRole('heading', { name: 'LaPrizza policy v2' })
    ).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Email' })).toBeVisible();
    expect(await page.evaluate(() => window.hacked)).toBeUndefined();
    await expect(page.getByRole('button', { name: 'New version' })).toHaveCount(
      0
    );

    await page.getByRole('link', { name: /^Version 1,/ }).click();
    await expect(
      page.getByRole('heading', { name: 'LaPrizza policy v1' })
    ).toBeVisible();
    await expect(page.getByText('This is a previous version')).toBeVisible();
    await page.getByRole('link', { name: 'See the current version' }).click();
    await expect(
      page.getByRole('heading', { name: 'LaPrizza policy v2' })
    ).toBeVisible();
  });
}

test('the Manager publishes the first version and then edits the current text', async ({
  page,
}) => {
  const published = await mockPolicies(page, [], 'MANAGER');
  await page.goto('/privacy-policy');
  await expect(
    page.getByText('No Privacy Policy has been published yet.').first()
  ).toBeVisible();

  await page.getByRole('button', { name: 'New version' }).click();
  await page.getByRole('button', { name: 'Publish' }).click();
  expect(published).toHaveLength(0); // both texts are mandatory

  await page.getByLabel('English text').fill('# First policy');
  await page.getByLabel('Portuguese text').fill('# Primeira política');
  await page.getByRole('button', { name: 'Publish' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Publish' })
    .click();

  await expect(
    page.getByRole('heading', { name: 'First policy' })
  ).toBeVisible();
  expect(published[0]).toEqual({
    basedOnVersion: 0,
    content: { en: '# First policy', pt: '# Primeira política' },
  });

  await page.getByRole('button', { name: 'New version' }).click();
  await expect(page.getByLabel('English text')).toHaveValue('# First policy');
});

test('a user without the permission does not get the form by typing the address', async ({
  page,
}) => {
  await mockPolicies(page, [policy(1)], 'EMPLOYEE');
  await page.goto('/privacy-policy?mode=new');
  await expect(
    page.getByRole('heading', { name: 'LaPrizza policy v1' })
  ).toBeVisible();
  await expect(page.getByLabel('English text')).toHaveCount(0);
});
