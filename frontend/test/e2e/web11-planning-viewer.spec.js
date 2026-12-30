import { readFileSync } from 'node:fs';
import { test, expect as baseExpect } from './support/test.js';
import { SESSIONS } from './support/sessions.js';
import {
  assembledExample,
  sharedExample,
} from '../support/schedule-example.js';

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

const PLANNED_VERSION = planned.resourceConfigVersion;
const plannedResources = planned.operationalResources.map((resource) => ({
  ...resource,
  elementId: ELEMENT_OF[resource.id],
}));
/** `content` replaces parts of the kitchen the plan was calculated with. */
const kitchen = (content) => ({
  id: planned.id,
  name: 'Demo kitchen',
  isActive: true,
  content: {
    ...layout,
    elements: [
      oven,
      { ...oven, id: 'oven-02', position: { ...oven.position, x: -2 } },
    ],
    resourceConfigVersion: PLANNED_VERSION,
    preparationRuleVersions: [{ version: result.versions.ruleVersion }],
    resourceAvailabilityOverrides: planned.resourceAvailabilityOverrides,
    operationalResources: plannedResources,
    assemblyLine: { configurationId: 'line-1' },
    ...content,
  },
});
/** The kitchen after oven 2 was removed; the history has the given versions. */
const changedKitchen = (...versions) => ({
  resourceConfigVersion: PLANNED_VERSION + 1,
  operationalResources: plannedResources.filter(({ id }) => id !== 'oven-2'),
  resourceConfigHistory: versions.map((version) => ({
    version,
    operationalResources: plannedResources,
    preparationDefinitions: [],
  })),
});
const plan = {
  id: PLAN_ID,
  status: 'PROPOSED',
  active: false,
  expired: false,
  feasible: true,
  createdAt: '2026-12-10T10:00:00Z',
  algorithm: result.algorithm,
  inputVersions: {
    ...result.versions,
    layoutVersion: 1,
    assemblyLineVersion: 1,
  },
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

/** Menu with one dough, which every special pizza needs. */
const MENU = {
  pizzas: [
    {
      productId: 'p1',
      name: 'Demo pizza',
      defaultComponentIds: ['c1'],
      sizes: [{ sizeId: 's1', name: 'M' }],
    },
  ],
  componentTypes: [{ id: 't1', name: 'Base Dough', preparationRole: 'DOUGH' }],
  components: [
    {
      id: 'c1',
      name: 'Demo dough',
      typeId: 't1',
      allergens: [],
      prices: [{ sizeId: 's1', price: 1 }],
    },
  ],
};

/** Logs in as a Manager and opens the plan; returns the writes sent to the API afterwards. */
async function openPlan(
  page,
  { kitchenContent, lineContent, plans = [plan], permissions = [] } = {}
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
  await json(`/kitchen-configurations/${planned.id}`, kitchen(kitchenContent));
  await json('/kitchen-configurations/active', kitchen(kitchenContent));
  await json('/assembly-line-configurations/line-1', {
    id: 'line-1',
    name: 'Demo line',
    content: {
      ...fixture('assembly-line-configurations/valid-vis03-line.json'),
      ...lineContent,
    },
  });
  await json('/orders/menu', MENU);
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
    '34 s'
  );
  expect(operational(writes)).toEqual([]);
});

test('AI12: a plan of a heuristic is chosen and played like any other', async ({
  page,
}) => {
  const algorithm = {
    name: 'insertion-local-search',
    parameters: { maxEvaluations: 20000, timeLimitSeconds: 10 },
    restriction: 'shared best-fit decoder',
    runtimeMs: 7,
    search: { status: 'local_optimum', evaluated: 40, improvements: 1 },
  };
  await openPlan(page, {
    plans: [{ ...plan, algorithm, result: { ...result, algorithm } }],
  });
  await expect(status(page)).toHaveText('Running');
  await expect(page.locator('option:checked').first()).toContainText(
    'Insertion with local search'
  );
  await page.getByText('Plan details and metrics').click();
  await expect(page.getByTestId('plan-runtime')).toHaveText('7 ms');
  await expect(page.getByTestId('plan-details')).toContainText(
    'No single change improves this order.'
  );
});

/** The plan with these stock units in every topping of its pizzas. */
const planWithToppingUnits = (stockUnits) => {
  const queue = structuredClone(snapshot.queue);
  for (const { components } of queue.pizzas)
    for (const component of components)
      if (component.role === 'TOPPING') component.stockUnits = stockUnits;
  return { ...plan, input: { request, snapshot: { ...snapshot, queue } } };
};

test('component without stock control: the plan opens and plays', async ({
  page,
}) => {
  // The back end stores no stock units (null) for a component without stock control.
  await openPlan(page, { plans: [planWithToppingUnits(null)] });
  await expect(status(page)).toHaveText('Running');
  await expect(page.getByText(/The data of pizza .* is missing/)).toHaveCount(
    0
  );
  // Every pizza is drawn, except the one that was ready before the plan origin.
  await expect(page.locator('.viewer-timeline-oven')).toHaveCount(
    result.activities.filter(({ cooking }) => cooking.endOffset > 0).length
  );
});

test('pizzas assembled before the plan: the panel says they wait for an oven', async ({
  page,
}) => {
  const assembled = assembledExample(2);
  await openPlan(page, {
    plans: [
      {
        ...plan,
        input: {
          request,
          snapshot: { ...snapshot, queue: assembled.snapshot.queue },
        },
        result: assembled.result,
      },
    ],
  });
  await expect(status(page)).toHaveText('Running');
  const notice = page.getByTestId('playback-waiting-oven');
  await expect(notice).toHaveText('2 assembled pizzas waiting for an oven');

  await page.getByRole('radio', { name: '20×', exact: true }).click();
  await expect(status(page)).toHaveText('Finished');
  await expect(notice).toHaveCount(0);
});

/** Requests that only the viewer sends, when it loads its kitchen. */
const kitchenLoads = (page) => {
  const loads = [];
  page.on('request', (sent) => {
    if (/configurations\/(active|line-1)$/.test(sent.url()))
      loads.push(sent.url());
  });
  return loads;
};
/** The radio button is visually hidden, so the page is used through its label. */
const chooseLanguage = async (page, title) => {
  await page.getByTitle(title, { exact: true }).click();
  await expect(page.getByRole('radio', { name: title })).toBeChecked();
};

test('another language: a paused plan stays at its instant, only the texts change', async ({
  page,
}) => {
  await openPlan(page);
  await expect(status(page)).toHaveText('Running');
  const time = page.getByTestId('playback-time');
  await expect(time).toHaveText('t = 00:03');
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(status(page)).toHaveText('Paused');
  const paused = await time.textContent();
  const loads = kitchenLoads(page);

  await chooseLanguage(page, 'Português');
  await expect(status(page)).toHaveText('Em pausa');
  await expect(
    page.getByRole('button', { name: 'Retomar', exact: true })
  ).toBeVisible();
  // A kitchen loaded again would start the plan from the beginning within this time.
  await page.waitForTimeout(3000);
  await expect(status(page)).toHaveText('Em pausa');
  await expect(time).toHaveText(paused);
  expect(loads).toEqual([]);
});

test('another language: the reason a line is not shown is translated, without loading it again', async ({
  page,
}) => {
  await openPlan(page);
  await page.route(`${API}/assembly-line-configurations/line-1`, (route) =>
    route.fulfill({
      status: 404,
      json: { error: { status: 404, code: 'NOT_FOUND' } },
    })
  );
  await page.goto('/visualization3d');
  await expect(
    page.getByText('The assembly line was not found.')
  ).toBeVisible();
  const loads = kitchenLoads(page);

  await chooseLanguage(page, 'Português');
  await expect(
    page.getByText('A linha de montagem não foi encontrada.')
  ).toBeVisible();
  await page.waitForTimeout(1000);
  expect(loads).toEqual([]);
});

test('pizza with invalid data: the plan is blocked and the reason is explained', async ({
  page,
}) => {
  await openPlan(page, { plans: [planWithToppingUnits(0)] });
  await expect(status(page)).toHaveText('Blocked');
  await expect(page.getByTestId('viewer-playback')).toContainText(
    /Pizza ord-\S+ cannot be shown: its ingredients are not valid\./
  );
});

test('old plan: plays with the resources it was calculated with', async ({
  page,
}) => {
  await openPlan(page, { kitchenContent: changedKitchen(PLANNED_VERSION) });
  await expect(status(page)).toHaveText('Running');
  await expect(page.getByTestId('plan-notes')).toContainText(
    'The kitchen resources changed. The plan is shown with the resources it was calculated with.'
  );
});

test('old plan: is not shown when its version of the kitchen is not available', async ({
  page,
}) => {
  await openPlan(page, {
    kitchenContent: changedKitchen(PLANNED_VERSION + 1),
  });
  await expect(page.getByTestId('viewer-version-unavailable')).toContainText(
    `version ${PLANNED_VERSION} of the resources of "Demo kitchen", which is not available`
  );
  await expect(
    page.getByRole('link', { name: 'Generate a new plan' })
  ).toHaveAttribute('href', '/ai?tab=preparation');
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.getByTestId('viewer-playback')).toHaveCount(0);
});

for (const [part, contents, reason] of [
  [
    'layout',
    { kitchenContent: { layoutVersion: 3, layoutHistory: [{ version: 2 }] } },
    'version 1 of the layout',
  ],
  [
    'assembly line',
    { lineContent: { layoutVersion: 2, layoutHistory: [] } },
    'version 1 of the assembly line',
  ],
]) {
  test(`old plan: is not shown when its version of the ${part} is not available`, async ({
    page,
  }) => {
    await openPlan(page, contents);
    await expect(page.getByTestId('viewer-version-unavailable')).toContainText(
      reason
    );
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect(page.getByTestId('viewer-playback')).toHaveCount(0);
  });
}

test('old plan: is never the plan of the operational mode', async ({
  page,
}) => {
  await openPlan(page, {
    kitchenContent: changedKitchen(PLANNED_VERSION),
    plans: [{ ...plan, status: 'ACTIVE', active: true }],
    permissions: ['preparations:progress'],
  });
  await expect(status(page)).toHaveText('Running');
  await expect(page.getByRole('radio', { name: 'Operational' })).toBeDisabled();
  await expect(page.getByTestId('kitchen-mode')).toContainText(
    'The kitchen resources changed after the active plan was calculated'
  );
});

test('old plan: plays in its own layout, with the line the kitchen had', async ({
  page,
}) => {
  const { elements, assemblyLine, dimensions, walls } = kitchen().content;
  // Now the kitchen is empty and has another line.
  await page.route(`${API}/assembly-line-configurations/line-2`, (route) =>
    route.fulfill({
      json: {
        id: 'line-2',
        name: 'New line',
        content: { dimensions, elements: [] },
      },
    })
  );
  await openPlan(page, {
    kitchenContent: {
      elements: [],
      assemblyLine: { ...assemblyLine, configurationId: 'line-2' },
      layoutVersion: 2,
      layoutHistory: [
        { version: 1, elements, assemblyLine, dimensions, walls },
      ],
    },
  });
  await expect(status(page)).toHaveText('Running');
  await expect(page.getByTestId('viewer-assembly-line')).toHaveText(
    'Demo line'
  );
  await expect(page.getByTestId('plan-notes')).toContainText(
    'The kitchen layout or its assembly line changed'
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

test('special pizza options: loading, failure without invented options, and retry (VIS09)', async ({
  page,
}) => {
  await openPlan(page);
  let answer;
  const held = new Promise((resolve) => {
    answer = resolve;
  });
  let isDown = true;
  await page.route(`${API}/orders/menu`, async (route) => {
    await held;
    await route.fulfill(isDown ? { status: 503, json: {} } : { json: MENU });
  });
  await page.reload();
  const special = page
    .locator('details')
    .filter({ hasText: 'Special pizza (simulation)' });
  await special.locator('summary').click();
  await expect(special.locator('.loading-placeholder')).toBeVisible();

  answer();
  const failure = special.getByTestId('special-options-error');
  await expect(failure).toContainText(
    'The sizes and ingredients could not be loaded.',
    { timeout: 15_000 }
  );
  await expect(special.getByRole('combobox')).toHaveCount(0);

  isDown = false;
  await failure.getByRole('button', { name: 'Try again' }).click();
  await expect(special.getByRole('option', { name: 'Demo pizza' })).toHaveCount(
    1
  );
  await expect(failure).toHaveCount(0);
});

test('special pizza options: empty when no supported dough is active (VIS09)', async ({
  page,
}) => {
  await openPlan(page);
  await page.route(`${API}/orders/menu`, (route) =>
    route.fulfill({
      json: {
        ...MENU,
        componentTypes: [{ ...MENU.componentTypes[0], preparationRole: null }],
      },
    })
  );
  await page.reload();
  await page.getByText('Special pizza (simulation)').click();
  await expect(
    page.getByText('There is nothing to make a special pizza with')
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Simulate special pizza' })
  ).toHaveCount(0);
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
