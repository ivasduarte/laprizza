import { readFileSync } from 'node:fs';
import { test, expect as baseExpect } from './support/test.js';
import { SESSIONS } from './support/sessions.js';
import { sharedExample } from '../support/schedule-example.js';

/**
 * WEB11 plan playback in the 3D viewer (mocked API, real scene): the demonstration scenarios of
 * docs/flows/planning-viewer-integration/demo-scenarios.md with the shared planning example.
 */
// Without a graphics card the page stops answering for seconds while the 3D scene starts.
test.setTimeout(180_000);
const expect = baseExpect.configure({ timeout: 60_000 });

const API = '**/api/v2';
const fixture = (path) =>
  JSON.parse(
    readFileSync(
      new URL(`../../../backend/test/domain/fixtures/${path}`, import.meta.url)
    )
  );
const PLAN_ID = '6b0000000000000000000001';
const ELEMENT_OF = {
  'emp-1': 'counter-01',
  'emp-2': 'platform-01',
  'oven-1': 'oven-01',
  'oven-2': 'oven-02',
};

const { request, snapshot, result } = sharedExample();
const planned = snapshot.kitchenConfiguration;
const layout = fixture('kitchen-configurations/valid-standard-layout.json');
const [oven] = layout.elements;

const kitchen = (resourceConfigVersion = planned.resourceConfigVersion) => ({
  id: planned.id,
  name: 'Demo kitchen',
  isActive: true,
  content: {
    ...layout,
    elements: [
      oven,
      { ...oven, id: 'oven-02', position: { ...oven.position, x: -2 } },
    ],
    resourceConfigVersion,
    preparationRuleVersions: [{ version: result.versions.ruleVersion }],
    resourceAvailabilityOverrides: planned.resourceAvailabilityOverrides,
    operationalResources: planned.operationalResources.map((resource) => ({
      ...resource,
      elementId: ELEMENT_OF[resource.id],
    })),
    assemblyLine: { configurationId: 'line-1' },
  },
});
const plan = {
  id: PLAN_ID,
  status: 'PROPOSED',
  active: false,
  expired: false,
  feasible: true,
  createdAt: '2026-12-10T10:00:00Z',
  algorithm: result.algorithm,
  inputVersions: result.versions,
  input: { request, snapshot },
  result,
};
/** The same plan as if its last pizza were the simulated special one. */
const simulated = () => {
  const { queue, plan: specialResult } = JSON.parse(
    JSON.stringify({ queue: snapshot.queue, plan: result })
      .replaceAll('ord-0002-0-0', 'special-1')
      .replaceAll('grp-t02', 'special-group-1')
      .replaceAll('"M12"', 'null')
  );
  return {
    simulated: true,
    feasible: true,
    algorithm: result.algorithm,
    inputVersions: result.versions,
    specialPizza: { pizzaId: 'special-1', groupId: 'special-group-1' },
    queue,
    result: specialResult,
  };
};

/** Logs in as a Manager and opens the plan; returns the writes sent to the API afterwards. */
async function openPlan(
  page,
  { resources, plans = [plan], permissions = [] } = {}
) {
  const session = {
    ...SESSIONS.MANAGER,
    user: {
      ...SESSIONS.MANAGER.user,
      permissions: [
        ...SESSIONS.MANAGER.user.permissions,
        'plans:read',
        'plans:generate',
        ...permissions,
      ],
    },
  };
  const json = (path, body) =>
    page.route(`${API}${path}`, (route) => route.fulfill({ json: body }));
  await json('/auth/refresh', session);
  await json('/preparation-plans', plans);
  await json('/preparation-plans?*', plans);
  for (const one of plans) await json(`/preparation-plans/${one.id}`, one);
  await json(`/kitchen-configurations/${planned.id}`, kitchen(resources));
  await json('/assembly-line-configurations/line-1', {
    id: 'line-1',
    name: 'Demo line',
    content: fixture('assembly-line-configurations/valid-vis03-line.json'),
  });
  await json('/orders/menu', {
    pizzas: [
      {
        productId: 'p1',
        name: 'Demo pizza',
        sizes: [{ sizeId: 's1', name: 'M' }],
      },
    ],
  });
  const writes = [];
  page.on('request', (sent) => {
    const { pathname } = new URL(sent.url());
    if (pathname.includes('/api/') && sent.method() !== 'GET')
      writes.push(pathname.replace(/^.*\/api\/v2/, ''));
  });
  await page.goto(`/visualization3d?plan=${PLAN_ID}`);
  return writes;
}
const status = (page) => page.getByTestId('playback-status');
const operational = (writes) =>
  writes.filter((path) => !path.startsWith('/auth/'));

test('multi-table plan: plays it with parallel ovens and shows its metrics', async ({
  page,
}) => {
  const writes = await openPlan(page);
  await expect(status(page)).toHaveText('Running');
  await expect(page.locator('canvas')).toHaveCount(1);

  // Three oven slots cook at the same time: their bars overlap on the timeline.
  const bars = await page
    .locator('.viewer-timeline-oven')
    .evaluateAll((all) =>
      all.map((bar) => [
        parseFloat(bar.style.left),
        parseFloat(bar.style.left) + parseFloat(bar.style.width),
      ])
    );
  const together = bars.map(
    ([start]) => bars.filter(([from, to]) => from <= start && start < to).length
  );
  expect(Math.max(...together)).toBe(3);

  await page.getByText('Plan details and metrics').click();
  const details = page.getByTestId('plan-details');
  for (const marker of ['M03', 'M07', 'M12'])
    await expect(
      details.getByRole('rowheader', { name: marker }).first()
    ).toBeVisible();
  await expect(page.getByTestId('plan-totalWaitingSeconds')).toContainText(
    '439 s'
  );
  await expect(page.getByTestId('plan-totalReadinessGapSeconds')).toContainText(
    '52 s'
  );
  expect(operational(writes)).toEqual([]);
});

test('stale plan: is blocked when the kitchen resources changed', async ({
  page,
}) => {
  await openPlan(page, { resources: planned.resourceConfigVersion + 1 });
  await expect(status(page)).toHaveText('Blocked');
  await expect(page.locator('.viewer-playback-reason')).toContainText(
    'The kitchen resources changed since this plan was calculated'
  );
});

test('special pizza: is played as a marked simulation and left again', async ({
  page,
}) => {
  const writes = await openPlan(page);
  await page.route(
    `${API}/preparation-plans/special-pizza-simulations`,
    (route) => route.fulfill({ json: simulated() })
  );
  await expect(status(page)).toHaveText('Running');
  await page.getByText('Special pizza (simulation)').click();
  await page.getByLabel('Pizza', { exact: true }).selectOption('p1');
  await page.getByLabel('Size', { exact: true }).selectOption('s1');
  await page.getByRole('button', { name: 'Simulate special pizza' }).click();

  await expect(
    page.getByText('the special pizza is number 5 of 5')
  ).toBeVisible();
  await expect(page.locator('.viewer-timeline-bar.special')).toHaveCount(2);
  await expect(page.getByTestId('playback-simulation')).toBeVisible();

  await page.getByRole('button', { name: 'Leave the simulation' }).click();
  await expect(page.locator('.viewer-timeline-bar.special')).toHaveCount(0);
  await expect(status(page)).toHaveText('Running');
  expect(operational(writes)).toEqual([
    '/preparation-plans/special-pizza-simulations',
  ]);
});

test('operational mode: shows only the Active plan, never the chosen one', async ({
  page,
}) => {
  const active = {
    ...plan,
    id: '6b0000000000000000000002',
    status: 'ACTIVE',
    active: true,
    result: {
      ...result,
      versions: { ...result.versions, snapshotId: 'snap-active' },
    },
  };
  const writes = await openPlan(page, {
    plans: [plan, active],
    permissions: ['preparations:progress'],
  });
  const mode = page.getByTestId('playback-mode');
  const details = page.getByText('Plan details and metrics');
  await expect(mode).toContainText(result.versions.snapshotId);
  await expect(details).toBeVisible();

  await page.getByRole('radio', { name: 'Operational' }).check();
  await expect(mode).toContainText('snap-active');
  await expect(status(page)).toHaveText('Running');
  await expect(details).toHaveCount(0);

  await page.getByRole('radio', { name: 'Demonstration' }).check();
  await expect(mode).toContainText(result.versions.snapshotId);
  await expect(status(page)).toHaveText('Running');
  await expect(details).toBeVisible();
  expect(operational(writes)).toEqual([]);
});

test('leaving and returning: the plan starts again, without a second playback', async ({
  page,
}) => {
  await openPlan(page);
  await expect(status(page)).toHaveText('Running');
  await page.getByRole('link', { name: 'Home' }).first().click();
  await expect(page.locator('canvas')).toHaveCount(0);
  await page.goBack();
  await expect(status(page)).toHaveText('Running');
  await expect(page.locator('canvas')).toHaveCount(1);
  await expect(page.getByTestId('viewer-playback')).toHaveCount(1);
});
