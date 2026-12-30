import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInstance } from 'i18next';
import { ViewerEventType as E } from '../../src/features/visualization3d/playback/kitchen-viewer-api.js';
import {
  PizzaPhase,
  activityProgress,
  createPlaybackScheduler,
  planEvents,
  pizzaPhase,
  waitingForOven,
} from '../../src/features/visualization3d/playback/playback-scheduler.js';
import { createSimulationClock } from '../../src/features/visualization3d/playback/simulation-clock.js';
import { i18nOptions } from '../../src/shared/i18n/i18n-options.js';
import {
  assembledExample,
  waitingExample,
} from '../support/schedule-example.js';

// Shared example: emp-1 assembles P1 0-55 then P3 55-96; emp-2 assembles P2 0-63;
// oven-1 cooks P1 (slot 1) 55-135 and P2 (slot 2) 63-153; oven-2 cooks P3 96-156.
const example = waitingExample();
const P1 = 'ord-0001-0-0';
const P2 = 'ord-0001-1-0';
const P3 = 'ord-0002-0-0';
const plan = (change = () => {}) => {
  const copy = structuredClone(example.result);
  change(copy);
  return copy;
};
const recorder = () => {
  const events = [];
  return { events, emit: (event) => events.push(event) };
};
const summary = (events) =>
  events.map((e) => `${e.simTime} ${e.type} ${e.pizzaId}`);

describe('playback scheduler (VIS08)', () => {
  it('starts parallel assemblies at the same instant, without FIFO waiting', () => {
    const { events, emit } = recorder();
    createPlaybackScheduler(plan(), { emit }).advanceTo(0);
    assert.deepEqual(summary(events), [
      `0 ${E.ASSEMBLY_STARTED} ${P1}`,
      `0 ${E.ASSEMBLY_STARTED} ${P2}`,
    ]);
  });

  it('emits the complete plan in time order with the AI resources', () => {
    const { events, emit } = recorder();
    const scheduler = createPlaybackScheduler(plan(), { emit });
    scheduler.advanceTo(1000);
    assert.deepEqual(summary(events), [
      `0 ${E.ASSEMBLY_STARTED} ${P1}`,
      `0 ${E.ASSEMBLY_STARTED} ${P2}`,
      `55 ${E.ASSEMBLY_FINISHED} ${P1}`,
      `55 ${E.ASSEMBLY_STARTED} ${P3}`,
      `63 ${E.ASSEMBLY_FINISHED} ${P2}`,
      `63 ${E.COOKING_STARTED} ${P2}`,
      `73 ${E.COOKING_STARTED} ${P1}`, // waits, to be ready with P2
      `96 ${E.ASSEMBLY_FINISHED} ${P3}`,
      `96 ${E.COOKING_STARTED} ${P3}`,
      `153 ${E.PIZZA_READY} ${P1}`,
      `153 ${E.PIZZA_READY} ${P2}`,
      `156 ${E.PIZZA_READY} ${P3}`,
    ]);
    assert.deepEqual(
      events
        .filter((e) => e.type === E.COOKING_STARTED)
        .map((e) => [e.resourceId, e.slot]),
      [
        ['oven-1', 2],
        ['oven-1', 1],
        ['oven-2', 1],
      ]
    );
  });

  it('follows the AI dispatch sequence to break ties, not the activity order', () => {
    const { events, emit } = recorder();
    const reversed = plan((p) => (p.dispatchSequence = [P2, P1, P3]));
    createPlaybackScheduler(reversed, { emit }).advanceTo(0);
    assert.deepEqual(
      events.map((e) => e.pizzaId),
      [P2, P1]
    );
  });

  it('frees a resource before reusing it at the same instant', () => {
    const events = planEvents(plan());
    const at55 = events.filter((e) => e.simTime === 55).map((e) => e.type);
    assert.equal(at55[0], E.ASSEMBLY_FINISHED); // emp-1 releases P1 before taking P3
  });

  it('emits each event exactly once across ticks and repeated calls', () => {
    const { events, emit } = recorder();
    const scheduler = createPlaybackScheduler(plan(), { emit });
    const clock = createSimulationClock({ speed: 20 });
    while (!scheduler.finished) {
      scheduler.advanceTo(clock.tick(0.1));
      scheduler.advanceTo(clock.simTime);
    }
    assert.equal(events.length, 12);
    assert.equal(new Set(events.map((e) => `${e.type}:${e.pizzaId}`)).size, 12);
  });

  it('reports the planned instant of each event, at any playback speed', () => {
    const { events, emit } = recorder();
    createPlaybackScheduler(plan(), { emit }).advanceTo(60); // a coarse tick
    assert.equal(events.find((e) => e.pizzaId === P3).simTime, 55);
  });

  it('finishes only when no pending or in-flight work remains', () => {
    const scheduler = createPlaybackScheduler(plan(), { emit: () => {} });
    scheduler.advanceTo(153);
    assert.equal(scheduler.finished, false); // P3 is still in the oven
    assert.equal(scheduler.nextEventTime, 156);
    scheduler.advanceTo(156);
    assert.equal(scheduler.finished, true);
    assert.equal(scheduler.nextEventTime, null);
    assert.equal(scheduler.endTime, 156);
  });

  it('does not replay past events when starting in the middle of a plan', () => {
    const { events, emit } = recorder();
    createPlaybackScheduler(plan(), { from: 100, emit }).advanceTo(153);
    assert.deepEqual(summary(events), [
      `153 ${E.PIZZA_READY} ${P1}`,
      `153 ${E.PIZZA_READY} ${P2}`,
    ]);
  });

  it('finishes at once for an empty plan', () => {
    const empty = plan((p) => {
      p.activities = [];
      p.dispatchSequence = [];
    });
    const scheduler = createPlaybackScheduler(empty, { emit: () => {} });
    assert.equal(scheduler.finished, true);
    assert.equal(scheduler.endTime, 0);
  });

  it('requires an emit function', () => {
    assert.throws(() => createPlaybackScheduler(plan(), {}), TypeError);
  });
});

describe('pizza phase and activity progress (VIS08)', () => {
  const [p1] = example.result.activities;

  it('follows the two planned activities of a pizza', () => {
    const p3 = example.result.activities[2]; // released at 10, assembled at 55
    assert.equal(pizzaPhase(p3, 20), PizzaPhase.WAITING);
    assert.equal(pizzaPhase(p1, 0), PizzaPhase.ASSEMBLING);
    assert.equal(pizzaPhase(p1, 55), PizzaPhase.WAITING_OVEN);
    assert.equal(pizzaPhase(p1, 73), PizzaPhase.COOKING);
    assert.equal(pizzaPhase(p1, 153), PizzaPhase.READY);
  });

  it('shows a pizza waiting for the oven between its two activities', () => {
    const gap = plan((p) => {
      Object.assign(p.activities[0].cooking, {
        startOffset: 60,
        endOffset: 140,
      });
    }).activities[0];
    assert.equal(pizzaPhase(gap, 57), PizzaPhase.WAITING_OVEN);
  });

  it('measures progress within the planned duration, clamped to 0..1', () => {
    assert.equal(activityProgress(p1.cooking, 0), 0);
    assert.equal(activityProgress(p1.cooking, 113), 0.5);
    assert.equal(activityProgress(p1.cooking, 500), 1);
  });

  it('gives the scheduler phase of a known pizza and null for an unknown one', () => {
    const scheduler = createPlaybackScheduler(plan(), { emit: () => {} });
    assert.equal(scheduler.phaseOf(P2, 100), PizzaPhase.COOKING);
    assert.equal(scheduler.phaseOf('nope', 100), null);
  });
});

describe('pizzas waiting for an oven (VIS08)', () => {
  it('is zero without a plan or while nothing is assembled', () => {
    assert.equal(waitingForOven(null, 0), 0);
    assert.equal(waitingForOven(plan(), 0), 0);
  });

  it('counts the pizzas assembled before the plan until each one cooks', () => {
    const { result } = assembledExample(3); // cooking from 156, 216 and 276
    const at = (simTime) => waitingForOven(result, simTime);
    assert.equal(at(0), 3);
    assert.equal(at(155.9), 3);
    assert.equal(at(156), 2);
    assert.equal(at(216), 1);
    assert.equal(at(276), 0);
  });

  it('counts a pizza assembled during the plan from its end to its cooking', () => {
    const late = plan(({ activities }) => {
      const { cooking } = activities.find(({ pizzaId }) => pizzaId === P3);
      cooking.startOffset += 10;
      cooking.endOffset += 10;
    });
    assert.deepEqual(
      [95.9, 96, 105.9, 106].map((simTime) => waitingForOven(late, simTime)),
      [0, 1, 1, 0]
    );
  });

  it('does not count a pizza in the oven or ready', () => {
    assert.equal(waitingForOven(plan(), 100), 0); // three cooking
    assert.equal(waitingForOven(plan(), 1000), 0); // all ready
  });

  it('is told in English and Portuguese, in the singular and the plural', async () => {
    const texts = {
      en: [
        '1 assembled pizza waiting for an oven',
        '13 assembled pizzas waiting for an oven',
      ],
      pt: [
        '1 pizza já montada à espera de forno',
        '13 pizzas já montadas à espera de forno',
      ],
    };
    for (const [lng, expected] of Object.entries(texts)) {
      const i18n = createInstance();
      await i18n.init({ ...i18nOptions, lng });
      assert.deepEqual(
        [1, 13].map((count) =>
          i18n.t('kitchenConfig.viewer.playback.waitingOven', { count })
        ),
        expected
      );
    }
  });
});
