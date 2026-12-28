import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  Transition,
  createTransitionKeys,
  nextTransition,
  ovenSlots,
  planDelay,
  plannedCooking,
  requestTransition,
  transitionErrorKey,
} from '../../src/features/orders/progress/pizza-progress.js';
import { ApiError } from '../../src/shared/api/http-client.js';
import { messages } from '../../src/shared/i18n/message.js';

const example = JSON.parse(
  readFileSync(
    new URL(
      '../../../ai-scheduling/fixtures/schedule-example.json',
      import.meta.url
    )
  )
);
const plan = { result: example.result };
const kitchen = { content: example.snapshot.kitchenConfiguration };

const execution = (assembly, cooking) => ({
  id: 'execution-1',
  activities: [
    { stage: 'ASSEMBLY', status: assembly },
    { stage: 'COOKING', status: cooking },
  ],
});
const cooked = execution('COMPLETED', 'COMPLETED');
const completed = { ...cooked, completedAt: '2026-12-10T10:05:00.000Z' };

describe('Progress of a pizza: next step (BCK17)', () => {
  it('offers one transition at a time, in order', () => {
    assert.equal(
      nextTransition(execution('IN_PROGRESS', 'PLANNED')),
      Transition.END_ASSEMBLY
    );
    assert.equal(
      nextTransition(execution('COMPLETED', 'PLANNED')),
      Transition.START_COOKING
    );
    assert.equal(
      nextTransition(execution('COMPLETED', 'IN_PROGRESS')),
      Transition.END_COOKING
    );
    assert.equal(nextTransition(cooked), Transition.COMPLETE);
    assert.equal(nextTransition(completed), null);
    assert.equal(nextTransition(undefined), null);
  });

  it('proposes the planned oven slot among the ones of the kitchen', () => {
    const [{ pizzaId, cooking }] = example.result.activities;
    const { ovenId, slot } = cooking;
    assert.deepEqual(plannedCooking(plan, pizzaId), { ovenId, slot });
    assert.equal(plannedCooking(plan, 'unknown'), null);
    assert.deepEqual(ovenSlots(kitchen), [
      { ovenId: 'oven-1', slot: 1 },
      { ovenId: 'oven-1', slot: 2 },
      { ovenId: 'oven-2', slot: 1 },
    ]);
  });
});

describe('Progress of a pizza: delay against the plan (BCK17)', () => {
  const at = '2026-12-10T10:00:00.000Z';
  const activity = (stage, started, ended) => ({
    stage,
    startedAt: started === undefined ? null : at,
    endedAt: ended === undefined ? null : at,
    differences:
      started === undefined
        ? null
        : { startDelaySeconds: started, endDelaySeconds: ended ?? null },
  });
  const delayOf = (assembly, cooking = []) =>
    planDelay({
      activities: [
        activity('ASSEMBLY', ...assembly),
        activity('COOKING', ...cooking),
      ],
    });

  it('is the one of the last recorded event', () => {
    const late = (event, minutes) => ({ event, kind: 'late', minutes });
    assert.deepEqual(delayOf([60]), late('started', 1));
    assert.deepEqual(delayOf([60, 120]), late('ended', 2));
    assert.deepEqual(delayOf([60, 120], [180]), late('started', 3));
    assert.deepEqual(delayOf([60, 120], [180, 240]), late('ended', 4));
  });

  it('counts whole minutes, before or after the plan', () => {
    const cases = [
      [0, 'onTime', 0],
      [59, 'onTime', 0],
      [-59, 'onTime', 0],
      [119, 'late', 1],
      [-300, 'early', 5],
    ];
    for (const [seconds, kind, minutes] of cases) {
      assert.deepEqual(delayOf([seconds]), { event: 'started', kind, minutes });
    }
  });

  it('compares an open assembly with the same version of the Active plan', () => {
    const origin = Date.parse(at);
    const activePlan = {
      planVersion: 4,
      planOrigin: at,
      result: {
        activities: [{ pizzaId: 'p1', assembly: { startOffset: 60 } }],
      },
    };
    const open = (planVersion, workItemId = 'p1') => ({
      workItemId,
      activities: [
        {
          stage: 'ASSEMBLY',
          startedAt: new Date(origin + 180_000).toISOString(),
          planVersion,
          differences: null,
        },
      ],
    });
    assert.deepEqual(planDelay(open(4), activePlan), {
      event: 'started',
      kind: 'late',
      minutes: 2,
    });
    assert.equal(planDelay(open(3), activePlan), null);
    assert.equal(planDelay(open(4, 'p2'), activePlan), null);
    assert.equal(planDelay(open(4), null), null);
  });

  it('is unknown without an execution or without planned times', () => {
    assert.equal(planDelay(undefined), null);
    assert.equal(
      planDelay({
        activities: [{ stage: 'ASSEMBLY', startedAt: at, differences: null }],
      }),
      null
    );
  });
});

describe('Progress of a pizza: sending a confirmed transition (BCK17)', () => {
  const input = {
    workItemId: '507f1f77bcf86cd799439011-1-1',
    executionId: '507f1f77bcf86cd799439012',
    idempotencyKey: '7b0c5b0e-6a0e-4d53-9d6b-2f0d4b1f5a10',
  };
  const apiMock = () => ({
    endAssembly: mock.fn(async () => cooked),
    startCooking: mock.fn(async () => cooked),
    endCooking: mock.fn(async () => cooked),
    complete: mock.fn(async () => cooked),
  });

  it('calls only the operation of the transition, with its key', async () => {
    for (const transition of Object.values(Transition)) {
      const api = apiMock();
      const slot =
        transition === Transition.START_COOKING
          ? { ovenId: 'oven-1', slot: 2 }
          : {};

      assert.equal(
        await requestTransition(api, { ...input, transition, ...slot }),
        cooked
      );
      assert.deepEqual(api[transition].mock.calls[0].arguments, [
        input.workItemId,
        { executionId: input.executionId, ...slot },
        { headers: { 'Idempotency-Key': input.idempotencyKey } },
      ]);
      const calls = Object.values(api).map((fn) => fn.mock.callCount());
      assert.equal(
        calls.reduce((sum, count) => sum + count, 0),
        1
      );
    }
  });

  it('repeats a confirmation with the same key, and uses another for another target', () => {
    let next = 0;
    const keyOf = createTransitionKeys(() => `key-${(next += 1)}`);
    const start = {
      executionId: 'e1',
      transition: Transition.START_COOKING,
      ovenId: 'oven-1',
      slot: 1,
    };
    assert.equal(keyOf(start), keyOf({ ...start }));
    const others = [
      { ...start, slot: 2 },
      { ...start, executionId: 'e2' },
      { executionId: 'e1', transition: Transition.END_COOKING },
    ].map(keyOf);
    assert.equal(new Set([keyOf(start), ...others]).size, 4);
  });
});

describe('Progress of a pizza: texts (BCK17)', () => {
  const progress = (language) => messages[language].orders.progress;

  it('has a text for every refusal, step and delay in both languages', () => {
    const refusals = [
      'EXECUTION_CHANGED',
      'ASSEMBLY_ALREADY_ENDED',
      'OVEN_SLOT_OCCUPIED',
      'COOKING_NOT_IN_ACTIVE_PLAN',
      'IDEMPOTENCY_KEY_REUSED',
      'PIZZA_ALREADY_COMPLETED',
      'ACTIVITIES_NOT_FINISHED',
      'ORDER_NOT_IN_PREPARATION',
      'EXECUTION_NOT_RECORDED',
    ].map((code) => transitionErrorKey(new ApiError('x', { code })));
    assert.equal(transitionErrorKey(new ApiError('x', { code: 'X' })), null);
    assert.equal(transitionErrorKey(null), null);
    for (const language of ['en', 'pt']) {
      const texts = progress(language);
      for (const key of refusals) {
        assert.equal(typeof texts.errors[key.split('.').at(-1)], 'string', key);
      }
      for (const transition of Object.values(Transition)) {
        for (const group of ['action', 'state', 'recorded']) {
          assert.equal(typeof texts[group][transition], 'string');
        }
      }
      assert.equal(typeof texts.state.completed, 'string');
      for (const event of ['started', 'ended']) {
        for (const kind of ['late', 'early', 'onTime']) {
          assert.equal(typeof texts.delay[event][kind], 'string');
        }
      }
    }
    assert.deepEqual(
      Object.keys(progress('en').errors).sort(),
      Object.keys(progress('pt').errors).sort()
    );
  });
});
