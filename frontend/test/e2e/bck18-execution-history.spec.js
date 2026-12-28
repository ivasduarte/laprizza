import { test, expect } from './support/test.js';
import { GUEST_PERMISSIONS, SESSIONS } from './support/sessions.js';

/** BCK18 - preparation history and corrections of the Manager, in a real browser. */

const EXECUTION_ID = '507f1f77bcf86cd799439012';
const ORDER = '507f1f77bcf86cd799439011';
const PIZZA = `${ORDER}-1-1`;
const at = (seconds) =>
  new Date(Date.UTC(2026, 11, 10, 10, 0, seconds)).toISOString();
const differences = (endDelaySeconds, planned, actual) => ({
  startDelaySeconds: 0,
  endDelaySeconds,
  plannedDurationSeconds: planned,
  actualDurationSeconds: actual,
  resources: [],
});
const entry = () => ({
  id: EXECUTION_ID,
  workItemId: PIZZA,
  status: 'COMPLETED',
  planVersion: 1,
  departures: [],
  departureReason: null,
  activities: [
    {
      stage: 'ASSEMBLY',
      status: 'COMPLETED',
      startedAt: at(0),
      endedAt: at(55),
      resource: { employeeId: 'emp-1' },
      differences: differences(0, 55, 55),
    },
    {
      stage: 'COOKING',
      status: 'COMPLETED',
      startedAt: at(55),
      endedAt: at(255),
      resource: { ovenId: 'oven-1', slot: 1 },
      differences: differences(120, 80, 200),
    },
  ],
  queuedSeconds: 60,
  waitingSeconds: 315,
  completedAt: at(260),
  completedBy: 'user-1',
  readiness: { pizzaReady: true, orderReady: true, orderServed: false },
  item: {
    index: 0,
    unitIndex: 1,
    status: 'READY',
    pizza: 'Margherita',
    size: 'M',
  },
  order: {
    id: ORDER,
    status: 'READY',
    confirmedAt: at(-60),
    readyAt: at(260),
    waitingSeconds: 315,
    deliveryType: 'TABLE',
    markerAssignment: { code: 'M07', assignedAt: at(-60), releasedAt: at(260) },
  },
  revision: 0,
  corrections: [],
});

const session = (...removed) => ({
  ...SESSIONS.MANAGER,
  user: {
    ...SESSIONS.MANAGER.user,
    permissions: SESSIONS.MANAGER.user.permissions.filter(
      (permission) => !removed.includes(permission)
    ),
  },
});

async function mockBackend(page, user = session()) {
  const searches = [];
  const writes = [];
  const state = { execution: entry(), refusal: null, loseAnswer: false };
  await page.route('**/api/v2/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace('/api/v2', '');
    const json = (body, status = 200) => route.fulfill({ status, json: body });
    switch (path) {
      case '/health':
        return json({ status: 'ok' });
      case '/auth/guest-permissions':
        return json({ permissions: GUEST_PERMISSIONS });
      case '/auth/refresh':
        return json(user);
      case '/auth/me':
        return json(user.user);
      case '/kitchen-configurations/active':
        return json({
          id: 'k1',
          content: {
            operationalResources: [
              { id: 'emp-1', type: 'ASSEMBLY_EMPLOYEE', capacity: 1 },
              { id: 'emp-2', type: 'ASSEMBLY_EMPLOYEE', capacity: 1 },
              { id: 'oven-1', type: 'OVEN', capacity: 2 },
            ],
          },
        });
      case '/preparation-executions': {
        const query = Object.fromEntries(url.searchParams);
        searches.push(query);
        const items = query.status === 'IN_PROGRESS' ? [] : [state.execution];
        const total = items.length && 26;
        return json({ items, page: Number(query.page), pageSize: 25, total });
      }
      case `/preparation-executions/${EXECUTION_ID}`:
        return json(state.execution);
      case `/preparation-executions/${EXECUTION_ID}/corrections`: {
        const body = request.postDataJSON();
        writes.push({ key: request.headers()['idempotency-key'], body });
        if (state.refusal) {
          const code = state.refusal;
          state.refusal = null;
          return json({ error: { status: 409, code } }, 409);
        }
        const { reason, assembly } = body;
        if (state.execution.revision === 0) {
          const next = entry();
          next.activities[0].resource = assembly;
          next.revision = 1;
          next.corrections = [
            {
              correctedAt: at(300),
              correctedBy: 'manager-1',
              reason,
              changes: [
                {
                  field: 'assembly.employeeId',
                  from: 'emp-1',
                  to: assembly.employeeId,
                },
              ],
            },
          ];
          state.execution = next;
        }
        if (state.loseAnswer) {
          state.loseAnswer = false;
          return route.abort('connectionreset');
        }
        return json(state.execution);
      }
      default:
        return json({ error: { status: 404, code: 'NOT_FOUND' } }, 404);
    }
  });
  return { searches, writes, state };
}

const row = (page) => page.locator('tbody tr');
const save = (page) => page.getByRole('button', { name: 'Save correction' });

test.describe('BCK18 preparation history', () => {
  test('shows waiting time, durations and delays, and searches with every filter', async ({
    page,
  }) => {
    const { searches } = await mockBackend(page);
    await page.goto('/execution-history');
    await expect(row(page)).toHaveCount(1);
    await expect(row(page)).toContainText('Margherita');
    await expect(row(page)).toContainText('5 min 15 s'); // waiting time
    await expect(row(page)).toContainText('3 min 20 s'); // cooking
    await expect(row(page)).toContainText('Finished 2 min late');
    await expect(row(page)).toContainText('M07');

    await page.getByRole('button', { name: 'Page 2', exact: true }).click();
    await expect.poll(() => searches.at(-1).page).toBe('2');

    await page.getByLabel('Started from').fill('2026-12-10T08:00');
    await page.getByLabel('Started before').fill('2026-12-10T07:00');
    const before = searches.length;
    await page.getByRole('button', { name: 'Filter' }).click();
    await expect(page.getByText('must be later than the start')).toBeVisible();
    expect(searches).toHaveLength(before);

    await page.getByLabel('Started before').fill('2026-12-11T07:00');
    await page.getByLabel('Order', { exact: true }).fill(ORDER);
    await page.getByLabel('Employee or oven').fill('oven-1');
    await page.getByLabel('Status').selectOption('IN_PROGRESS');
    await page.getByRole('button', { name: 'Filter' }).click();
    await expect(page.getByText('No preparations match')).toBeVisible();
    expect(searches.at(-1)).toMatchObject({
      page: '1',
      orderId: ORDER,
      resourceId: 'oven-1',
      status: 'IN_PROGRESS',
    });
    expect(searches.at(-1).from).toMatch(/Z$/);
  });

  test('corrects a completed preparation with a reason and shows the old value', async ({
    page,
  }) => {
    const { writes } = await mockBackend(page);
    await page.goto('/execution-history');
    await row(page).getByRole('button', { name: /View/ }).click();
    await expect(page.getByText('There are no corrections.')).toBeVisible();
    await expect(page.getByText(/M07 \(released/)).toBeVisible();

    await expect(save(page)).toBeDisabled();
    await page.getByLabel('Reason', { exact: true }).fill('Wrong employee');
    await expect(save(page)).toBeDisabled(); // nothing changed yet
    await page.getByLabel('Assembly: employee').selectOption('emp-2');
    await save(page).click();

    await expect(page.getByText('Correction saved.')).toBeVisible();
    const change = page.locator('li', { hasText: 'Wrong employee' });
    await expect(change).toContainText('emp-1');
    await expect(change).toContainText('emp-2');
    await expect(page.getByLabel('Reason', { exact: true })).toHaveValue('');
    expect(writes.map(({ body }) => body)).toEqual([
      {
        revision: 0,
        reason: 'Wrong employee',
        assembly: { employeeId: 'emp-2' },
      },
    ]);
  });

  test('explains a refusal, and repeats a lost answer with the same key', async ({
    page,
  }) => {
    const { state, writes } = await mockBackend(page);
    await page.goto(`/execution-history?id=${EXECUTION_ID}`);
    await page.getByLabel('Assembly: employee').selectOption('emp-2');
    await page.getByLabel('Reason', { exact: true }).fill('Wrong employee');

    state.refusal = 'INVALID_CHRONOLOGY';
    await save(page).click();
    await expect(page.getByRole('alert')).toContainText('must be in order');
    await expect(page.getByLabel('Reason', { exact: true })).toHaveValue(
      'Wrong employee'
    );

    await save(page).click();
    await expect(page.getByText('Correction saved.')).toBeVisible();
    expect(writes).toHaveLength(2);
    expect(writes[1]).toEqual(writes[0]);
  });

  test('without the permission to correct there is no form; without the one to read, no page', async ({
    page,
  }) => {
    await mockBackend(page, session('executions:correct'));
    await page.goto(`/execution-history?id=${EXECUTION_ID}`);
    await expect(page.getByText('There are no corrections.')).toBeVisible();
    await expect(save(page)).toHaveCount(0);

    await page.unrouteAll();
    const { searches } = await mockBackend(page, session('executions:read'));
    await page.goto('/execution-history');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      /access denied/i
    );
    expect(searches).toEqual([]);
  });
});
