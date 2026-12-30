import { test, expect } from './support/test.js';
import { SESSIONS } from './support/sessions.js';
import { sharedExample } from '../support/schedule-example.js';

/**
 * AI12.5 choice of the planning method in the "Preparation plan" tab (mocked API): the method and
 * its budget reach the back end, and the page shows what the back end answered.
 */
const API = '**/api/v2';
const PLAN_ID = '6b0000000000000000000012';
const { request, snapshot, result } = sharedExample();

const SEARCH = {
  constructive: { status: 'complete', evaluated: 1 },
  'insertion-local-search': {
    status: 'budget_exhausted',
    evaluated: 500,
    improvements: 3,
  },
  'best-of-both': {
    status: 'complete',
    evaluated: 41,
    improvements: 1,
    winner: 'constructive',
    tie: false,
    candidates: [
      {
        name: 'constructive',
        totalWaitingSeconds: 439,
        totalReadinessGapSeconds: 34,
        status: 'complete',
        evaluated: 1,
      },
      {
        name: 'insertion-local-search',
        totalWaitingSeconds: 445,
        totalReadinessGapSeconds: 30,
        status: 'local_optimum',
        evaluated: 40,
      },
    ],
  },
};

/** The plan the back end stores for a request; `changes` replaces parts of the result. */
const planFor = ({ algorithm }, changes = {}) => ({
  id: PLAN_ID,
  status: 'PROPOSED',
  feasible: changes.diagnostics?.feasible ?? true,
  algorithm,
  inputVersions: result.versions,
  input: { request, snapshot },
  result: {
    ...result,
    ...changes,
    algorithm: {
      ...algorithm,
      restriction: 'shared best-fit decoder',
      runtimeMs: algorithm.name === 'constructive' ? 0 : 42,
      search: SEARCH[algorithm.name],
    },
  },
});

/** Opens the tab as a Manager; `changesFor` gives the result of each request. */
async function openTab(page, changesFor = () => ({})) {
  const session = {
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
  };
  const json = (path, body) =>
    page.route(`${API}${path}`, (route) => route.fulfill({ json: body }));
  await json('/auth/refresh', session);
  await json('/pizza-queue?*', []);
  await json('/preparation-plans/missing-work', { items: [] });
  await json('/ai-data/snapshot', {
    kitchenConfiguration: {
      ...snapshot.kitchenConfiguration,
      name: 'Demo kitchen',
    },
  });
  const sent = [];
  await page.route(`${API}/preparation-plans`, (route) => {
    const body = route.request().postDataJSON();
    sent.push(body);
    return route.fulfill({
      status: 201,
      json: planFor(body, changesFor(body)),
    });
  });
  await page.goto('/ai?tab=preparation');
  await expect(page.getByLabel('Method', { exact: true })).toBeVisible();
  return sent;
}
const generate = (page) =>
  page.getByRole('button', { name: 'Generate plan' }).click();

test('AI12: insertion with a budget shows objectives, tables, feasibility and runtime', async ({
  page,
}) => {
  const sent = await openTab(page, () => ({
    diagnostics: {
      feasible: true,
      errors: [],
      warnings: [{ code: 'search_budget_exhausted', evaluated: 500 }],
    },
  }));

  await page
    .getByLabel('Method', { exact: true })
    .selectOption('insertion-local-search');
  const evaluations = page.getByLabel('Evaluation limit');
  await expect(evaluations).toHaveValue('20000');
  await expect(page.getByLabel('Time limit (seconds)')).toHaveValue('10');

  // An invalid budget never leaves the page.
  await evaluations.fill('0');
  await generate(page);
  await expect(evaluations).toBeFocused();
  await expect(evaluations).toHaveAttribute('aria-invalid', 'true');
  expect(sent).toHaveLength(0);

  await evaluations.fill('500');
  await generate(page);
  await expect(
    page.getByRole('heading', { name: 'Generated plan' })
  ).toBeVisible();
  expect(sent.map(({ algorithm }) => algorithm)).toEqual([
    {
      name: 'insertion-local-search',
      parameters: { timeLimitSeconds: 10, maxEvaluations: 500 },
    },
  ]);

  const details = page.getByTestId('plan-details');
  await expect(details).toContainText('Insertion with local search');
  await expect(details).toContainText('Evaluations: 500');
  await expect(details).toContainText(
    'this is the best plan found in 500 evaluations'
  );
  await expect(page.getByTestId('plan-runtime')).toHaveText('42 ms');
  await expect(page.getByTestId('plan-totalWaitingSeconds')).toContainText(
    `${result.objective.totalWaitingSeconds} s`
  );
  await expect(page.getByTestId('plan-totalReadinessGapSeconds')).toContainText(
    `${result.objective.totalReadinessGapSeconds} s`
  );
  for (const { deliveryMarker } of result.tables)
    await expect(
      details.getByRole('rowheader', { name: deliveryMarker }).first()
    ).toBeVisible();
  await expect(page.getByText('Feasible', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'View this plan in the 3D kitchen' })
  ).toHaveAttribute('href', `/visualization3d?plan=${PLAN_ID}`);
});

test('AI12: the constructive method has no budget and an infeasible plan is marked', async ({
  page,
}) => {
  const [activity] = result.activities;
  const sent = await openTab(page, () => ({
    objective: {
      ...result.objective,
      totalWaitingSeconds: null,
      totalReadinessGapSeconds: null,
      planFinishSeconds: null,
    },
    diagnostics: {
      feasible: false,
      errors: [],
      warnings: [],
      blocked: [
        {
          pizzaId: activity.pizzaId,
          groupId: activity.groupId,
          activity: 'cooking',
          reason: 'no_oven_available',
        },
      ],
    },
  }));

  await page.getByLabel('Method', { exact: true }).selectOption('constructive');
  await expect(page.getByLabel('Evaluation limit')).toHaveCount(0);
  await expect(page.getByLabel('Time limit (seconds)')).toHaveCount(0);
  await generate(page);

  await expect(page.getByTestId('plan-runtime')).toHaveText('< 1 ms');
  expect(sent[0].algorithm).toEqual({ name: 'constructive', parameters: {} });
  await expect(page.getByText('The plan is not feasible:')).toBeVisible();
  await expect(page.getByText('Not feasible', { exact: true })).toBeVisible();
  await expect(page.getByTestId('plan-totalWaitingSeconds')).toContainText('—');
});

test('AI12: best of both shows which heuristic won and the values of each one', async ({
  page,
}) => {
  const sent = await openTab(page);
  await page.getByLabel('Method', { exact: true }).selectOption('best-of-both');
  await expect(
    page.getByText('keeps the better plan and says which one won')
  ).toBeVisible();
  await page.getByLabel('Evaluation limit').fill('500');
  await generate(page);

  await expect(page.getByTestId('plan-candidate-constructive')).toHaveText(
    'Chosen: Shortest tables first (waiting 439 s, gap 34 s)'
  );
  await expect(
    page.getByTestId('plan-candidate-insertion-local-search')
  ).toHaveText(
    'Not chosen: Insertion with local search (waiting 445 s, gap 30 s)'
  );
  await expect(page.getByTestId('plan-details')).toContainText(
    'Best of both heuristics'
  );
  expect(sent.map(({ algorithm }) => algorithm)).toEqual([
    {
      name: 'best-of-both',
      parameters: { timeLimitSeconds: 10, maxEvaluations: 500 },
    },
  ]);
});
