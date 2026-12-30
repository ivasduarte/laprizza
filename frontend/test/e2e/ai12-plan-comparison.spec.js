import { test, expect } from './support/test.js';
import { SESSIONS } from './support/sessions.js';
import { sharedExample } from '../support/schedule-example.js';

/**
 * AI12.14 comparison of the plans of several methods in the "Preparation plan" tab (mocked API):
 * one request, the values of each method and the Gantt chart per employee and oven slot.
 */
const API = '**/api/v2';
const { snapshot, result } = sharedExample();

/** The example as the back end answers it for a method; `later` moves its planned work. */
const planOf = (algorithm, later, objective) => ({
  algorithm,
  error: null,
  result: {
    ...result,
    objective: { ...result.objective, ...objective },
    algorithm: { ...algorithm, runtimeMs: 3 },
    activities: result.activities.map((activity) => {
      const move = (part) =>
        part.state === 'planned'
          ? {
              ...part,
              startOffset: part.startOffset + later,
              endOffset: part.endOffset + later,
            }
          : part;
      return {
        ...activity,
        assembly: move(activity.assembly),
        cooking: move(activity.cooking),
      };
    }),
  },
});

const PLANS = {
  baseline: (algorithm) => planOf(algorithm, 0, {}),
  constructive: (algorithm) =>
    planOf(algorithm, 30, { totalWaitingSeconds: 499 }),
  exhaustive: (algorithm) => ({
    algorithm,
    result: null,
    error: { code: 'AI_SEARCH_BUDGET_EXHAUSTED' },
  }),
};

async function openTab(page, answer) {
  await page.route(`${API}/auth/refresh`, (route) =>
    route.fulfill({
      json: {
        ...SESSIONS.MANAGER,
        user: {
          ...SESSIONS.MANAGER.user,
          permissions: [
            ...SESSIONS.MANAGER.user.permissions,
            'planning:execute',
            'plans:generate',
            'plans:read',
          ],
        },
      },
    })
  );
  const json = (path, body) =>
    page.route(`${API}${path}`, (route) => route.fulfill({ json: body }));
  await json('/pizza-queue?*', []);
  await json('/preparation-plans/missing-work', { items: [] });
  await json('/ai-data/snapshot', {
    kitchenConfiguration: {
      ...snapshot.kitchenConfiguration,
      name: 'Demo kitchen',
    },
  });
  const sent = [];
  await page.route(`${API}/planning/schedule/comparison`, (route) => {
    const body = route.request().postDataJSON();
    sent.push(body);
    return route.fulfill(
      answer ?? {
        json: {
          snapshotId: 'snap-0001',
          planOrigin: result.planOrigin,
          best: ['baseline'],
          plans: body.algorithms.map((algorithm) =>
            PLANS[algorithm.name](algorithm)
          ),
        },
      }
    );
  });
  await page.goto('/ai?tab=preparation');
  await expect(page.getByLabel('Method', { exact: true })).toBeVisible();
  return sent;
}

const compare = (page) =>
  page.getByRole('button', { name: 'Compare plans' }).click();

test('AI12.14: shows the plans side by side per employee and oven slot', async ({
  page,
}) => {
  const sent = await openTab(page);
  const insertion = page.getByRole('checkbox', {
    name: 'Insertion with local search',
  });
  await expect(insertion).toBeChecked();
  await insertion.uncheck();
  // Without a search there is no limit to ask for.
  await expect(page.getByLabel('Seconds for each search')).toHaveCount(0);
  await compare(page);

  await expect(page.getByText('Best plan: Baseline')).toBeVisible();
  await expect(page.getByTestId('comparison-baseline')).toContainText('439 s');
  await expect(page.getByTestId('comparison-constructive')).toContainText(
    '499 s'
  );
  expect(sent).toEqual([
    {
      algorithms: [
        { name: 'baseline', parameters: {} },
        { name: 'constructive', parameters: {} },
      ],
    },
  ]);

  // Every employee and slot of the plan has a lane per method.
  for (const id of ['emp-1', 'emp-2', 'oven-1-1', 'oven-1-2']) {
    await expect(
      page.getByTestId(`gantt-${id}`).locator('[data-method]')
    ).toHaveCount(2);
  }
  // The same planned pizza is drawn later in the plan that starts it later.
  const waiting = result.activities.find((a) => a.cooking.state === 'planned');
  const bar = (method) =>
    page
      .getByTestId(`gantt-${waiting.cooking.ovenId}-${waiting.cooking.slot}`)
      .locator(`[data-method="${method}"] [data-pizza="${waiting.pizzaId}"]`);
  const [first, second] = [
    await bar('baseline').boundingBox(),
    await bar('constructive').boundingBox(),
  ];
  expect(second.x).toBeGreaterThan(first.x);
  expect(Math.abs(second.width - first.width)).toBeLessThan(1);

  // A table is marked in every lane, from the list or from one of its bars.
  const marked = page.locator('.gantt-bar.gantt-chosen');
  await page.getByLabel('Highlight').selectOption(waiting.groupId);
  const ofTable = result.activities.filter(
    (a) => a.groupId === waiting.groupId
  ).length;
  await expect(marked).toHaveCount(ofTable * 2 * 2);
  await bar('baseline').click();
  await expect(marked).toHaveCount(0);

  await bar('baseline').hover();
  await expect(page.locator('.gantt-tip')).toContainText(
    `${waiting.cooking.duration} s`
  );

  await page.getByText('Times of every pizza').click();
  await expect(
    page
      .getByRole('table', { name: 'Times of every pizza' })
      .locator('tbody tr')
  ).toHaveCount(result.activities.length);
});

test('AI12.14: a method without a plan does not hide the others', async ({
  page,
}) => {
  const sent = await openTab(page);
  for (const name of ['Shortest tables first', 'Insertion with local search'])
    await page.getByRole('checkbox', { name }).uncheck();

  await compare(page);
  await expect(page.getByText('Select at least 2 item(s).')).toBeVisible();
  expect(sent).toHaveLength(0);

  await page.getByRole('checkbox', { name: 'Exhaustive search' }).check();
  await page.getByLabel('Seconds for each search').fill('31');
  await compare(page);
  await expect(page.getByLabel('Seconds for each search')).toBeFocused();
  expect(sent).toHaveLength(0);

  await page.getByLabel('Seconds for each search').fill('1');
  await compare(page);
  await expect(page.getByTestId('comparison-exhaustive')).toContainText(
    'found no plan within the time limit'
  );
  await expect(
    page.getByTestId('gantt-emp-1').locator('[data-method]')
  ).toHaveCount(1);
});

test('AI12.14: explains why nothing can be compared', async ({ page }) => {
  await openTab(page, {
    status: 409,
    json: { error: { status: 409, code: 'NO_PENDING_PIZZAS' } },
  });
  await compare(page);
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByTestId('comparison-result')).toHaveCount(0);
});
