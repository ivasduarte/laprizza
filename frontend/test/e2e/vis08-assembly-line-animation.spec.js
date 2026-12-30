import { test, expect as baseExpect } from './support/test.js';
import {
  KITCHEN,
  OPERATOR,
  PLAN,
  mockBackend,
} from './support/pizza-progress-backend.js';

/**
 * VIS08 - playback of the assembly line in a real browser: the standalone simulation, its
 * controls and timeline, and an AI plan the viewer refuses (mocked API, real scene).
 */
// Without a graphics card the page stops answering for seconds while the 3D scene starts.
test.setTimeout(120_000);
const expect = baseExpect.configure({ timeout: 30_000 });

const STANDALONE = 'Standalone simulation · FIFO, 5 s baking';
const mode = (page) => page.getByTestId('playback-mode');
const status = (page) => page.getByTestId('playback-status');
const time = (page) => page.getByTestId('playback-time');
const reason = (page) => page.getByTestId('viewer-playback').getByRole('alert');
const timeline = (page) => page.getByTestId('playback-timeline');
const tool = (page, name) =>
  page.getByTestId('viewer-playback').getByRole('button', { name });
const speed = (page, factor) =>
  page.getByRole('radio', { name: `${factor}×`, exact: true });

/** "t = mm:ss" in simulated seconds. */
const toSeconds = (text) => {
  const [, minutes, seconds] = text.match(/t = (\d+):(\d+)/);
  return Number(minutes) * 60 + Number(seconds);
};
const seconds = async (page) => toSeconds(await time(page).textContent());
const expectAfter = (page, instant) =>
  expect.poll(() => seconds(page)).toBeGreaterThan(instant);

/** Every request to the API that is not a read, apart from the session. */
function recordWrites(page) {
  const writes = [];
  page.on('request', (sent) => {
    const { pathname } = new URL(sent.url());
    if (
      pathname.startsWith('/api/') &&
      !pathname.includes('/auth/') &&
      sent.method() !== 'GET'
    )
      writes.push(`${sent.method()} ${pathname}`);
  });
  return writes;
}

/** Opens the page without a plan; the controls appear with the scene. */
async function open(page) {
  await mockBackend(page, OPERATOR);
  await page.goto('/visualization3d');
  await expect(page.locator('.viewer canvas')).toBeVisible();
  await expect(status(page)).toHaveText('Idle');
}

/** Starts the standalone simulation with `count` pizzas. */
async function simulate(page, count) {
  await tool(page, 'Start simulation').click();
  for (let pizza = 0; pizza < count; pizza += 1)
    await tool(page, '+ Simulated pizza').click();
  await expect(status(page)).toHaveText('Running');
}

test.describe('VIS08 assembly line playback', () => {
  test('nothing plays until the standalone simulation is started, and it is labelled', async ({
    page,
  }) => {
    await open(page);
    await expect(mode(page)).toHaveText('No plan loaded');
    await expect(time(page)).toHaveText('t = 00:00');
    await expect(timeline(page)).toHaveCount(0);
    await expect(tool(page, '+ Simulated pizza')).toBeDisabled();
    await expect(tool(page, 'Pause')).toBeDisabled();

    await simulate(page, 1);
    await expect(mode(page)).toHaveText(STANDALONE);
    await expectAfter(page, 0);
  });

  test('two simulated pizzas are planned in arrival order and finish without any write', async ({
    page,
  }) => {
    const writes = recordWrites(page);
    await open(page);
    await simulate(page, 2);
    const bars = timeline(page).locator('.viewer-timeline-employee');
    await expect(bars).toHaveCount(2);
    const start = async (pizza) => {
      const title = await bars
        .and(page.locator(`[title^="${pizza}:"]`))
        .getAttribute('title');
      const [, minutes, rest] = title.match(/: (\d+):(\d+) - /);
      return Number(minutes) * 60 + Number(rest);
    };
    expect(await start('sim-1')).toBeLessThan(await start('sim-2'));

    await speed(page, 20).click();
    await expect(status(page)).toHaveText('Finished');
    await expect(mode(page)).toHaveText(STANDALONE);
    expect(writes).toEqual([]);
  });

  test('pause keeps the simulated instant and resume continues from it', async ({
    page,
  }) => {
    await open(page);
    await simulate(page, 6);
    await expectAfter(page, 1);
    await tool(page, 'Pause').click();
    await expect(status(page)).toHaveText('Paused');
    const paused = await seconds(page);

    // The text is refreshed 4 times per second: 8 refreshes of a stopped clock.
    const seen = await time(page).evaluate(
      (element) =>
        new Promise((resolve) => {
          const texts = [];
          const timer = setInterval(() => {
            texts.push(element.textContent);
            if (texts.length === 8) {
              clearInterval(timer);
              resolve(texts);
            }
          }, 250);
        })
    );
    expect(seen.map(toSeconds)).toEqual(Array(8).fill(paused));

    await tool(page, 'Resume').click();
    await expect(status(page)).toHaveText('Running');
    expect(await seconds(page)).toBeGreaterThanOrEqual(paused);
    await expectAfter(page, paused);
  });

  test('changing the speed keeps the simulated instant and shows the factor', async ({
    page,
  }) => {
    await open(page);
    await expect(speed(page, 1)).toBeChecked();
    await simulate(page, 6);
    await expectAfter(page, 1);
    await tool(page, 'Pause').click();
    await expect(status(page)).toHaveText('Paused');
    const instant = await time(page).textContent();

    for (const factor of [10, 2]) {
      await speed(page, factor).click();
      await expect(speed(page, factor)).toBeChecked();
      await expect(
        page
          .getByRole('radiogroup', { name: 'Speed' })
          .getByRole('radio', { checked: true })
      ).toHaveCount(1);
      await expect(time(page)).toHaveText(instant);
    }

    // The same while it runs: the time never goes back.
    await tool(page, 'Resume').click();
    await expect(status(page)).toHaveText('Running');
    const before = await seconds(page);
    expect(before).toBeGreaterThanOrEqual(toSeconds(instant));
    await speed(page, 5).click();
    await expect(speed(page, 5)).toBeChecked();
    expect(await seconds(page)).toBeGreaterThanOrEqual(before);
    await expectAfter(page, before);
  });

  test('the timeline has one row per employee and per oven slot', async ({
    page,
  }) => {
    const resources = KITCHEN.content.operationalResources;
    const employees = resources.filter(
      ({ type }) => type === 'ASSEMBLY_EMPLOYEE'
    );
    const slots = resources
      .filter(({ type }) => type === 'OVEN')
      .flatMap(({ id, capacity }) =>
        Array.from({ length: capacity }, (_, slot) => `${id} · ${slot + 1}`)
      );
    await open(page);
    await simulate(page, 1);
    await expect(timeline(page).getByRole('rowheader')).toHaveText([
      ...employees.map(({ id }) => id),
      ...slots,
    ]);
    // The pizza has its assembly in an employee row and its baking in a slot row.
    await expect(
      timeline(page).locator('.viewer-timeline-employee')
    ).toHaveCount(1);
    await expect(timeline(page).locator('.viewer-timeline-oven')).toHaveCount(
      1
    );

    await tool(page, 'Timeline').click();
    await expect(timeline(page)).toHaveCount(0);
  });

  const [first, ...others] = PLAN.result.activities;
  for (const [problem, change, text] of [
    [
      'another contract version',
      { contractVersion: '2.0' },
      'This version of the plan is not supported by the viewer.',
    ],
    [
      'an oven the kitchen does not have',
      {
        activities: [
          { ...first, cooking: { ...first.cooking, ovenId: 'oven-9' } },
          ...others,
        ],
      },
      'The plan uses a resource this kitchen does not have (oven-9).',
    ],
  ]) {
    test(`an AI plan with ${problem} is blocked with the reason, never simulated`, async ({
      page,
    }) => {
      const plan = { ...PLAN, result: { ...PLAN.result, ...change } };
      await mockBackend(page, OPERATOR, { plans: [plan] });
      await page.goto(`/visualization3d?plan=${plan.id}`);
      await expect(status(page)).toHaveText('Blocked');
      await expect(reason(page)).toContainText(text);
      await expect(mode(page)).toContainText('AI plan');
      await expect(time(page)).toHaveText('t = 00:00');
      await expect(timeline(page)).toHaveCount(0);
      await expect(tool(page, 'Pause')).toBeDisabled();
      await expect(tool(page, '+ Simulated pizza')).toBeDisabled();
    });
  }
});
