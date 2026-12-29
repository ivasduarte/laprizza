import { test, expect } from './support/test.js';
import {
  KITCHEN,
  OPERATOR,
  PLAN,
  mockBackend,
} from './support/pizza-progress-backend.js';

/**
 * WEB10 - leaving the 3D page releases what it created, entering it again does not multiply it,
 * and the viewer survives the loss of its WebGL context.
 */

const session = () => structuredClone(OPERATOR);
const withSpecialPizza = () => {
  const operator = session();
  operator.user.permissions.push('plans:generate');
  return operator;
};
const MENU = {
  pizzas: [{ productId: 'p1', sizes: [{ sizeId: 's1', name: 'M' }] }],
  componentTypes: [{ id: 't1', name: 'Dough', preparationRole: 'DOUGH' }],
  components: [
    {
      id: 'c1',
      name: 'Demo dough',
      typeId: 't1',
      prices: [{ sizeId: 's1', price: 1 }],
    },
  ],
};
const menu = (page, name) =>
  page
    .getByRole('navigation', { name: 'Primary navigation' })
    .getByRole('link', { name });
const playback = (page) => page.getByTestId('viewer-playback');
const lostMessage = (page) => page.getByTestId('viewer-context-lost');

/** Counts what the page has alive: listeners of window and document, intervals, WebGL contexts. */
function countResources() {
  const listeners = new Map();
  const intervals = new Set();
  const contexts = new Set();
  let frames = 0;
  for (const [name, target] of Object.entries({ window, document })) {
    const add = target.addEventListener.bind(target);
    const remove = target.removeEventListener.bind(target);
    const of = (type) => {
      const key = `${name}:${type}`;
      if (!listeners.has(key)) listeners.set(key, new Set());
      return listeners.get(key);
    };
    target.addEventListener = (type, listener, options) => {
      of(type).add(listener);
      add(type, listener, options);
    };
    target.removeEventListener = (type, listener, options) => {
      of(type).delete(listener);
      remove(type, listener, options);
    };
  }
  const { setInterval: start, clearInterval: stop } = window;
  window.setInterval = (...args) => {
    const id = start(...args);
    intervals.add(id);
    return id;
  };
  window.clearInterval = (id) => {
    intervals.delete(id);
    stop(id);
  };
  const request = window.requestAnimationFrame;
  window.requestAnimationFrame = (callback) => {
    frames += 1;
    return request(callback);
  };
  const { getContext } = HTMLCanvasElement.prototype;
  HTMLCanvasElement.prototype.getContext = function (type, ...args) {
    const context = getContext.call(this, type, ...args);
    if (context && type.startsWith('webgl')) contexts.add(context);
    return context;
  };
  window.resources = () => ({
    listeners: Object.fromEntries(
      [...listeners]
        .map(([key, set]) => [key, set.size])
        .filter(([, size]) => size > 0)
    ),
    intervals: intervals.size,
    contexts: [...contexts].filter((one) => !one.isContextLost()).length,
  });
  window.drawnFrames = () => frames;
}
const resources = (page) => page.evaluate(() => window.resources());

const context = (page, action) =>
  page.locator('.viewer canvas').evaluate((canvas, name) => {
    // The extension is not available again from a lost context.
    window.loseContext ??= canvas
      .getContext('webgl2')
      .getExtension('WEBGL_lose_context');
    window.loseContext[name]();
  }, action);
const simulatedTime = async (page) => {
  const [, minutes, seconds] = (await playback(page).textContent()).match(
    /t = (\d+):(\d+)/
  );
  return Number(minutes) * 60 + Number(seconds);
};

test.describe('WEB10 viewer lifecycle', () => {
  // The 3D scene is slow to load without a GPU.
  test.describe.configure({ mode: 'parallel', timeout: 90_000 });

  test('entering and leaving three times multiplies nothing', async ({
    page,
  }) => {
    await page.addInitScript(countResources);
    await mockBackend(page, withSpecialPizza());
    await page.route('**/api/v2/orders/menu', (route) =>
      route.fulfill({ json: MENU })
    );
    await page.goto('/pizza-queue');
    await expect(page.locator('tbody tr')).toHaveCount(1);
    await expect.poll(async () => (await resources(page)).intervals).toBe(4);
    const outside = await resources(page);

    let inside;
    for (let visit = 0; visit < 3; visit += 1) {
      await menu(page, '3D Visualization').click();
      await page.locator('select').first().selectOption(PLAN.id);
      await expect(playback(page)).toContainText('Running');
      await expect(page.locator('.viewer canvas')).toHaveCount(1);
      await expect.poll(async () => (await resources(page)).contexts).toBe(1);
      // With the special pizza panel open (VIS09), which must leave nothing behind either.
      await page
        .getByRole('toolbar')
        .getByRole('button', { name: 'Special pizza' })
        .click();
      await page.getByRole('button', { name: 'Demo dough' }).click();
      inside ??= (await resources(page)).listeners;
      await expect
        .poll(async () => (await resources(page)).listeners)
        .toEqual(inside);

      await menu(page, 'Pizza queue').click();
      await expect(page.locator('canvas')).toHaveCount(0);
      await expect.poll(() => resources(page)).toEqual(outside);
    }
    // No animation loop is left running.
    const frames = await page.evaluate(() => window.drawnFrames());
    await page.waitForTimeout(1_000);
    expect(await page.evaluate(() => window.drawnFrames())).toBe(frames);
  });

  test('leaving cancels the requests that were not answered', async ({
    page,
  }) => {
    await mockBackend(page, session());
    const isViewerData = (url) =>
      url.includes(`/kitchen-configurations/${KITCHEN.id}`);
    // Never answered.
    await page.route(
      (url) => isViewerData(url.pathname),
      () => {}
    );
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const pending = new Set();
    page.on('request', (one) => isViewerData(one.url()) && pending.add(one));
    page.on('requestfailed', (one) => pending.delete(one));

    await page.goto(`/visualization3d?plan=${PLAN.id}`);
    await expect.poll(() => pending.size).toBeGreaterThan(0);
    await menu(page, 'Pizza queue').click();
    await expect(page.locator('tbody tr')).toHaveCount(1);
    await expect.poll(() => pending.size).toBe(0);
    await expect(page.getByText('server took too long')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('a lost WebGL context pauses the playback, which continues when it is restored', async ({
    page,
  }) => {
    await page.addInitScript(countResources);
    await mockBackend(page, session());
    await page.goto(`/visualization3d?plan=${PLAN.id}`);
    await expect(playback(page)).toContainText('Running');
    await expect.poll(() => simulatedTime(page)).toBeGreaterThan(0);
    let listeners;

    for (let time = 0; time < 2; time += 1) {
      await context(page, 'loseContext');
      await expect(lostMessage(page)).toContainText('stopped the 3D view');
      await expect(playback(page)).toContainText('Paused');
      const paused = await simulatedTime(page);
      await page.waitForTimeout(2_000);
      expect(await simulatedTime(page)).toBe(paused);

      await context(page, 'restoreContext');
      await expect(lostMessage(page)).toHaveCount(0);
      await expect(playback(page)).toContainText('Running');
      await expect.poll(() => simulatedTime(page)).toBeGreaterThan(paused);
      // From the first time on: Playwright adds its own listeners when it uses the canvas.
      listeners ??= (await resources(page)).listeners;
    }
    // One clock: the time does not run faster after two restorations.
    const from = await simulatedTime(page);
    await page.waitForTimeout(3_000);
    expect((await simulatedTime(page)) - from).toBeLessThanOrEqual(4);
    await expect
      .poll(async () => (await resources(page)).listeners)
      .toEqual(listeners);
    expect((await resources(page)).contexts).toBe(1);
  });

  test('a context that does not come back is replaced with a button', async ({
    page,
  }) => {
    await page.addInitScript(countResources);
    await mockBackend(page, session());
    await page.goto(`/visualization3d?plan=${PLAN.id}`);
    await expect(playback(page)).toContainText('Running');
    await expect.poll(() => simulatedTime(page)).toBeGreaterThan(1);

    await context(page, 'loseContext');
    await expect(playback(page)).toContainText('Paused');
    const paused = await simulatedTime(page);
    await page.getByRole('button', { name: 'Reload the 3D view' }).click();
    await expect(lostMessage(page)).toHaveCount(0);
    await expect(page.locator('.viewer canvas')).toHaveCount(1);
    await expect.poll(async () => (await resources(page)).contexts).toBe(1);
    // The same plan goes on from the same instant.
    await expect(playback(page)).toContainText('Running');
    expect(await simulatedTime(page)).toBeGreaterThanOrEqual(paused);
  });
});
