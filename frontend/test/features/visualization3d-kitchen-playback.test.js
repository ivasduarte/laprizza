import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Tween } from '@tweenjs/tween.js';
import {
  ViewerEventType as E,
  ViewerMode,
  ViewerStatus,
  isKitchenViewer,
} from '../../src/features/visualization3d/playback/kitchen-viewer-api.js';
import { createKitchenPlayback } from '../../src/features/visualization3d/playback/kitchen-playback.js';
import { toViewerInput } from '../../src/features/visualization3d/plan/plan-model.js';
import { sharedExample, waitingExample } from '../support/schedule-example.js';

const readJson = (path) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url)));
const example = waitingExample();
const line = {
  content: readJson(
    '../../../backend/test/domain/fixtures/assembly-line-configurations/valid-vis03-line.json'
  ),
};
const ELEMENT_OF = {
  'emp-1': 'counter-01',
  'emp-2': 'platform-01',
  'oven-1': 'oven-01',
  'oven-2': 'oven-02',
};
const kitchen = (change = () => {}) => {
  const config = {
    id: 'kc-demo',
    content: {
      resourceConfigVersion: 3,
      elements: [{ id: 'oven-02', type: 'equipment' }],
      operationalResources:
        example.snapshot.kitchenConfiguration.operationalResources.map((r) => ({
          ...r,
          elementId: ELEMENT_OF[r.id],
        })),
    },
  };
  change(config);
  return config;
};
const feed = () => structuredClone(example.snapshot.queue.pizzas);
const aiPlan = (change = () => {}) => {
  const copy = structuredClone(example.result);
  change(copy);
  return copy;
};

/** Viewer with the example kitchen, recording every event. */
const setup = (config = kitchen()) => {
  const viewer = createKitchenPlayback({
    kitchen: config,
    assemblyLine: line,
    now: () => '2026-12-21T12:00:00.000Z',
  });
  const events = [];
  viewer.onEvent((event) => events.push(event));
  return { viewer, events };
};
/** Plays until the viewer stops asking for frames (real 0.1 s frames). */
const playToEnd = (viewer, limit = 100000) => {
  let frames = 0;
  while (viewer.frame(0.1)) {
    frames += 1;
    if (frames > limit) throw new Error('playback did not finish');
  }
};
const ready = (events) =>
  events
    .filter((e) => e.type === E.PIZZA_READY)
    .map((e) => [e.simTime, e.pizzaId]);
const statuses = (events) =>
  events.filter((e) => e.type === E.STATUS_CHANGED).map((e) => e.status);

describe('kitchen playback: AI plan (VIS08)', () => {
  it('implements the KitchenViewer interface', () => {
    assert.equal(isKitchenViewer(setup().viewer), true);
  });

  it('plays the AI plan with its sequence and oven durations until no work remains', () => {
    const { viewer, events } = setup();
    viewer.upsertPizzas(feed());
    assert.deepEqual(viewer.loadPlan(aiPlan()), { ok: true, problems: [] });
    viewer.setSpeed(20);
    playToEnd(viewer);
    assert.deepEqual(ready(events), [
      [153, 'ord-0001-0-0'],
      [153, 'ord-0001-1-0'],
      [156, 'ord-0002-0-0'],
    ]);
    assert.deepEqual(statuses(events), [
      ViewerStatus.RUNNING,
      ViewerStatus.FINISHED,
    ]);
    assert.equal(viewer.getState().mode, ViewerMode.AI_PLAN);
  });

  it('plays a stored plan with components without stock control, whose units are null', () => {
    const { snapshot, result } = waitingExample();
    for (const { components } of snapshot.queue.pizzas)
      for (const component of components)
        if (component.role !== 'DOUGH') component.stockUnits = null;
    const input = toViewerInput({ input: { snapshot }, result });
    const { viewer, events } = setup();
    assert.deepEqual(viewer.upsertPizzas(input.pizzas).rejected, []);
    assert.deepEqual(viewer.loadPlan(input.result), { ok: true, problems: [] });
    assert.equal(viewer.getState().status, ViewerStatus.RUNNING);
    viewer.setSpeed(20);
    playToEnd(viewer);
    assert.deepEqual(ready(events), [
      [153, 'ord-0001-0-0'],
      [153, 'ord-0001-1-0'],
      [156, 'ord-0002-0-0'],
    ]);
  });

  it('blocks a plan with a rejected pizza and says why it was rejected', () => {
    const pizzas = feed();
    pizzas[0].components[1].stockUnits = 0;
    const { viewer } = setup();
    viewer.upsertPizzas(pizzas);
    assert.equal(viewer.loadPlan(aiPlan()).ok, false);
    const { status, problems } = viewer.getState();
    assert.equal(status, ViewerStatus.BLOCKED);
    assert.deepEqual(
      problems.map(({ code, pizzaId, reason }) => [code, pizzaId, reason]),
      [['REJECTED_PIZZA', 'ord-0001-0-0', 'INVALID_COMPONENTS']]
    );
  });

  it('plays the complete example: the started order is joined, not replayed (WEB11)', () => {
    const { result, snapshot } = sharedExample();
    const { viewer, events } = setup();
    viewer.upsertPizzas(snapshot.queue.pizzas);
    assert.equal(viewer.loadPlan(result).ok, true);
    assert.equal(viewer.getState().simTime, 0);
    viewer.setSpeed(20);
    playToEnd(viewer);
    assert.deepEqual(ready(events), [
      [20, 'ord-0000-1-0'], // in the oven since -60
      [153, 'ord-0001-0-0'],
      [153, 'ord-0001-1-0'],
      [156, 'ord-0002-0-0'],
    ]);
    assert.ok(!events.some((e) => e.pizzaId === 'ord-0000-0-0')); // ready before the origin
  });

  it('announces the plan again to animations attached after it was loaded (WEB11)', () => {
    const { viewer } = setup();
    viewer.upsertPizzas(feed());
    viewer.loadPlan(aiPlan());
    viewer.frame(0.1);
    const late = [];
    viewer.onEvent((event) => late.push([event.type, event.simTime]));
    viewer.attachScene();
    assert.deepEqual(late, [[E.PLAN_LOADED, viewer.getState().simTime]]);
  });

  it('tells once when the scene can show a plan (WEB11)', () => {
    const { viewer } = setup();
    let calls = 0;
    const count = () => (calls += 1);
    viewer.whenSceneReady(count);
    viewer.whenSceneReady(() => assert.fail('unsubscribed'))();
    assert.equal(calls, 0);
    viewer.attachScene();
    viewer.attachScene();
    assert.equal(calls, 1);
    viewer.whenSceneReady(count); // already attached
    assert.equal(calls, 2);
  });

  it('does not wait for a scene that cannot be mapped: the plan is blocked at once (WEB11)', () => {
    const { viewer } = setup(
      kitchen((c) => (c.content.operationalResources[3].elementId = 'missing'))
    );
    viewer.whenSceneReady(() => viewer.loadPlan(aiPlan()));
    assert.equal(viewer.getState().status, ViewerStatus.BLOCKED);
    assert.equal(viewer.getState().problems[0].code, 'UNMAPPED_RESOURCE');
  });

  it('joins work started before the plan origin at the origin (WEB11)', () => {
    const { viewer, events } = setup();
    viewer.upsertPizzas(feed());
    const outcome = viewer.loadPlan(
      aiPlan((p) => {
        const [first] = p.activities;
        first.releaseOffset = -40;
        Object.assign(first.assembly, {
          startOffset: -30,
          endOffset: 25,
          state: 'in_progress',
        });
      })
    );
    assert.deepEqual(outcome, { ok: true, problems: [] });
    assert.equal(viewer.getState().simTime, 0);
    viewer.setSpeed(20);
    playToEnd(viewer);
    // Its start is already past; its end and its cooking are played as planned.
    const ofFirst = events
      .filter((e) => e.pizzaId === 'ord-0001-0-0')
      .map((e) => [e.type, e.simTime]);
    assert.deepEqual(ofFirst, [
      [E.ASSEMBLY_FINISHED, 25],
      [E.COOKING_STARTED, 73],
      [E.PIZZA_READY, 153],
    ]);
  });

  it('blocks an invalid plan and never falls back to standalone mode', () => {
    const { viewer, events } = setup();
    viewer.upsertPizzas(feed());
    const outcome = viewer.loadPlan(
      aiPlan((p) => (p.activities[0].cooking.duration = 0))
    );
    assert.equal(outcome.ok, false);
    assert.deepEqual(viewer.getState().mode, ViewerMode.AI_PLAN);
    assert.equal(viewer.getState().status, ViewerStatus.BLOCKED);
    assert.match(viewer.getState().reason, /invalid cooking interval/);
    assert.equal(viewer.frame(0.1), false);
    assert.ok(!events.some((e) => e.type === E.PLAN_LOADED));
  });

  it('blocks a plan with pizzas the viewer has not received', () => {
    const { viewer } = setup();
    viewer.upsertPizzas(feed().slice(0, 2));
    assert.equal(viewer.loadPlan(aiPlan()).ok, false);
    assert.equal(viewer.getState().status, ViewerStatus.BLOCKED);
  });

  it('blocks a plan bound to another resource configuration version', () => {
    const { viewer } = setup(
      kitchen((c) => (c.content.resourceConfigVersion = 4))
    );
    viewer.upsertPizzas(feed());
    assert.equal(viewer.loadPlan(aiPlan()).ok, false);
    assert.match(viewer.getState().reason, /replanning is required/);
  });

  it('blocks playback when a resource has no 3D element', () => {
    const { viewer } = setup(
      kitchen((c) => (c.content.operationalResources[3].elementId = 'missing'))
    );
    viewer.upsertPizzas(feed());
    assert.equal(viewer.loadPlan(aiPlan()).ok, false);
    assert.match(viewer.getState().reason, /oven-2/);
  });

  it('keeps the current instant when the AI plan is replaced', () => {
    const { viewer, events } = setup();
    viewer.upsertPizzas(feed());
    viewer.loadPlan(aiPlan());
    viewer.setSpeed(20);
    for (let i = 0; i < 30; i += 1) viewer.frame(0.1); // 60 simulated seconds
    viewer.loadPlan(aiPlan());
    const loads = events.filter((e) => e.type === E.PLAN_LOADED);
    assert.equal(loads.length, 2);
    assert.ok(Math.abs(loads[1].simTime - 60) < 1e-6);
    // Work started before the replacement is not emitted again.
    playToEnd(viewer);
    const starts = events
      .filter((e) => e.type === E.ASSEMBLY_STARTED)
      .map((e) => e.pizzaId);
    assert.deepEqual(starts, ['ord-0001-0-0', 'ord-0001-1-0', 'ord-0002-0-0']);
  });

  it('does not replay completed work of a fresh plan', () => {
    const { viewer, events } = setup();
    viewer.upsertPizzas(feed());
    viewer.loadPlan(
      aiPlan((p) => {
        p.activities[0].assembly.state = 'completed';
        p.activities[1].assembly.state = 'completed';
      })
    );
    // The first unfinished activity is P3's assembly at 55 (P1 cooks from 55 too).
    assert.equal(viewer.simTime, 55);
    viewer.setSpeed(20);
    playToEnd(viewer);
    assert.ok(
      !events.some((e) => e.type === E.ASSEMBLY_STARTED && e.simTime < 55)
    );
  });

  it('stops playback when the data becomes unavailable', () => {
    const { viewer } = setup();
    viewer.upsertPizzas(feed());
    viewer.loadPlan(aiPlan());
    viewer.setUnavailable('Pending-order feed is stale');
    assert.equal(viewer.getState().status, ViewerStatus.UNAVAILABLE);
    assert.equal(viewer.frame(0.1), false);
  });
});

describe('kitchen playback: standalone simulation (VIS08)', () => {
  it('plays local pizzas in FIFO order with fixed durations, marked as simulation', () => {
    const { viewer, events } = setup();
    viewer.upsertPizzas(feed());
    viewer.startStandalone();
    assert.deepEqual(viewer.getState().mode, ViewerMode.STANDALONE);
    assert.equal(viewer.getState().simulation, true);
    viewer.setSpeed(10);
    playToEnd(viewer);
    assert.deepEqual(ready(events), [
      [15, 'ord-0001-0-0'],
      [17.5, 'ord-0001-1-0'], // one dispenser interval after the first
      [25, 'ord-0002-0-0'],
    ]);
  });

  it('adds a new pizza to the running simulation from the current instant', () => {
    const { viewer, events } = setup();
    viewer.upsertPizzas(feed());
    viewer.startStandalone();
    for (let i = 0; i < 120; i += 1) viewer.frame(0.1); // 12 simulated seconds
    viewer.upsertPizzas([
      {
        id: 'sp-1',
        groupId: 'sim',
        sizeId: 'size-m',
        special: true,
        components: [{ id: 'c-dough', role: 'DOUGH', stockUnits: 1 }],
      },
    ]);
    viewer.setSpeed(10);
    playToEnd(viewer);
    const special = events.find(
      (e) => e.type === E.PIZZA_READY && e.pizzaId === 'sp-1'
    );
    assert.ok(Math.abs(special.simTime - 27.5) < 1e-6);
    assert.equal(special.special, true);
    assert.equal(
      events.filter(
        (e) => e.type === E.ASSEMBLY_STARTED && e.pizzaId === 'ord-0001-0-0'
      ).length,
      1
    );
  });

  it('restarts a finished simulation when a new pizza arrives', () => {
    const { viewer } = setup();
    viewer.upsertPizzas(feed());
    viewer.startStandalone();
    viewer.setSpeed(20);
    playToEnd(viewer);
    viewer.upsertPizzas([{ ...feed()[0], id: 'late-1', acceptanceSeq: 9 }]);
    assert.equal(viewer.getState().status, ViewerStatus.RUNNING);
  });
});

describe('kitchen playback: clock, tweens and disposal (VIS08)', () => {
  it('pauses and resumes at the same simulated instant', () => {
    const { viewer, events } = setup();
    viewer.upsertPizzas(feed());
    viewer.loadPlan(aiPlan());
    viewer.frame(0.1);
    viewer.pause();
    const at = viewer.simTime;
    assert.equal(viewer.frame(0.1), false);
    viewer.resume();
    assert.equal(viewer.simTime, at);
    assert.deepEqual(statuses(events), [
      ViewerStatus.RUNNING,
      ViewerStatus.PAUSED,
      ViewerStatus.RUNNING,
    ]);
  });

  it('drives the tweens with simulated time, so speed changes need no rebuilding', () => {
    const { viewer } = setup();
    viewer.upsertPizzas(feed());
    viewer.loadPlan(aiPlan());
    const target = { x: 0 };
    // A tween over P1's assembly (0-55 s), started at its planned instant.
    new Tween(target, viewer.tweens).to({ x: 55 }, 55000).start(0);
    viewer.frame(0.1); // 0.1 s
    viewer.setSpeed(10);
    viewer.frame(0.1); // + 1 s
    assert.ok(Math.abs(target.x - 1.1) < 1e-6);
  });

  it('drops the tweens of a replaced plan', () => {
    const { viewer } = setup();
    viewer.upsertPizzas(feed());
    viewer.loadPlan(aiPlan());
    new Tween({ x: 0 }, viewer.tweens).to({ x: 1 }, 1000).start(0);
    viewer.loadPlan(aiPlan());
    assert.equal(viewer.tweens.getAll().length, 0);
  });

  it('releases everything on dispose and refuses later calls', () => {
    const { viewer } = setup();
    viewer.upsertPizzas(feed());
    viewer.loadPlan(aiPlan());
    new Tween({ x: 0 }, viewer.tweens).to({ x: 1 }, 1000).start(0);
    viewer.dispose();
    viewer.dispose(); // idempotent
    assert.equal(viewer.tweens.getAll().length, 0);
    assert.equal(viewer.pizzas.size, 0);
    assert.equal(viewer.frame(0.1), false);
    assert.throws(() => viewer.resume(), /after dispose/);
  });

  it('accepts subscriptions after dispose without emitting (StrictMode remount)', () => {
    const { viewer } = setup();
    viewer.dispose();
    assert.equal(viewer.disposed, true);
    const received = [];
    const off = viewer.onEvent((event) => received.push(event));
    assert.equal(typeof off, 'function');
    off();
    assert.equal(viewer.getState().status, ViewerStatus.IDLE);
    assert.deepEqual(received, []);
  });
});

describe('kitchen playback never starts a real preparation (BCK16)', () => {
  it('plays and replays a plan, or simulates pizzas, without any request', (t) => {
    const fetchMock = t.mock.method(globalThis, 'fetch', () => {
      throw new Error('The playback must not call the API');
    });
    const { viewer, events } = setup();
    const started = () =>
      events.filter((e) => e.type === E.ASSEMBLY_STARTED).length;
    viewer.upsertPizzas(feed());
    viewer.setSpeed(20);
    viewer.loadPlan(aiPlan());
    playToEnd(viewer);
    assert.equal(started(), 3);
    viewer.dispose();

    const replay = setup();
    replay.viewer.upsertPizzas(feed());
    replay.viewer.setSpeed(20);
    replay.viewer.loadPlan(aiPlan());
    playToEnd(replay.viewer);
    assert.equal(
      replay.events.filter((e) => e.type === E.ASSEMBLY_STARTED).length,
      3
    );

    replay.viewer.startStandalone();
    playToEnd(replay.viewer);
    assert.equal(fetchMock.mock.callCount(), 0);
  });

  it('no module of the 3D page can call the start operation', () => {
    const START_CALL =
      /PizzaQueueWorkItemIdStart|\/pizza-queue\/[^'"`]*\/start/;
    const seen = new Set();
    const visit = (url) => {
      if (seen.has(url.href)) return;
      seen.add(url.href);
      const source = readFileSync(url, 'utf8');
      assert.doesNotMatch(source, START_CALL, url.pathname);
      const imports = source.matchAll(
        /(?:from|import)\s*\(?\s*['"](\.[^'"]+\.jsx?)['"]/g
      );
      for (const [, path] of imports) visit(new URL(path, url));
    };
    visit(
      new URL(
        '../../src/features/visualization3d/visualization3d-page.jsx',
        import.meta.url
      )
    );
    assert.ok(
      [...seen].some((href) => href.endsWith('/kitchen-playback.js')),
      'the playback is part of the page'
    );
  });
});
