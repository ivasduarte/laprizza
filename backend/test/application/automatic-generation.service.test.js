import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  GENERATION_FAILED,
  SlotOutcome,
  createAutomaticGenerationService,
} from '../../src/application/preparation-plan/automatic-generation.service.js';

const MANAGER = '6750a1b2c3d4e5f6a7b8c9ff';
const PLAN = '6750a1b2c3d4e5f6a7b8c901';
const NOW = new Date('2026-12-09T12:00:20Z');
const SLOT = new Date('2026-12-09T12:01:00Z');

/** In-memory generation records, with the same conditional behaviour as the MongoDB ones. */
function fakeRepository() {
  const records = new Map();
  return {
    records,
    reserveSlot: mock.fn(async ({ generationSlot, correlationId }) => {
      const key = generationSlot.toISOString();
      if (records.has(key)) return null;
      const record = { generationSlot, status: 'RUNNING', correlationId, errorCode: null };
      records.set(key, record);
      return { ...record };
    }),
    finishGeneration: mock.fn(
      async ({ generationSlot, status, planId = null, errorCode = null }) => {
        const record = records.get(generationSlot.toISOString());
        if (!record || record.status !== 'RUNNING') return null;
        Object.assign(record, { status, planId, errorCode });
        return { ...record };
      },
    ),
    findLastGeneration: mock.fn(async () => {
      const all = [...records.values()].sort((a, b) => b.generationSlot - a.generationSlot);
      return all[0] ? { ...all[0] } : null;
    }),
    failInterruptedGenerations: mock.fn(async () => 0),
  };
}

/** Timers that only run when the test says so. */
function fakeTimers() {
  const pending = [];
  return {
    pending,
    setTimeout: mock.fn((callback, delay) => {
      const handle = { callback, delay, cancelled: false, unref: mock.fn() };
      pending.push(handle);
      return handle;
    }),
    clearTimeout: mock.fn((handle) => {
      handle.cancelled = true;
    }),
    active: () => pending.filter((handle) => !handle.cancelled),
  };
}

/** A promise that the test resolves or rejects later. */
function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function setup({ waiting = true, generatePlan } = {}) {
  const generationRepository = fakeRepository();
  const timers = fakeTimers();
  const logger = { info: mock.fn(), warn: mock.fn(), error: mock.fn() };
  const clock = { now: mock.fn(() => NOW) };
  const hasWaitingOrders = mock.fn(async () => waiting);
  const generate = mock.fn(generatePlan ?? (async () => ({ id: PLAN })));
  const service = createAutomaticGenerationService({
    generatePlan: generate,
    hasWaitingOrders,
    generationRepository,
    clock,
    timers,
    newCorrelationId: () => 'correlation-1',
    logger,
  });
  return { service, generationRepository, timers, logger, clock, hasWaitingOrders, generate };
}

const turnOn = (service) => service.setEnabled({ enabled: true, userId: MANAGER });
const turnOff = (service) => service.setEnabled({ enabled: false, userId: MANAGER });

test('BCK14 (D10): the service needs a plan generator and a way to know if orders are waiting', () => {
  assert.throws(
    () => createAutomaticGenerationService({}),
    /needs generatePlan and hasWaitingOrders/,
  );
});

test('BCK14 (D10): the option starts off, with no next slot and no generation', async () => {
  const { service, timers } = setup();

  assert.deepEqual(await service.getStatus(), {
    enabled: false,
    changedAt: null,
    changedBy: null,
    nextSlotAt: null,
    lastSlot: null,
    lastStatus: null,
    lastErrorCode: null,
  });
  assert.equal(await service.runSlot(SLOT), SlotOutcome.DISABLED);
  assert.equal(timers.setTimeout.mock.callCount(), 0);
});

test('BCK14 (D10): turning it on schedules the next full minute and records the author', async () => {
  const { service, timers, logger } = setup();

  const result = await turnOn(service);

  assert.equal(result.changed, true);
  assert.equal(result.previous.enabled, false);
  assert.equal(result.status.enabled, true);
  assert.equal(result.status.changedBy, MANAGER);
  assert.deepEqual(result.status.nextSlotAt, SLOT);
  assert.equal(timers.active().length, 1);
  assert.equal(timers.active()[0].delay, 40_000); // 12:00:20 -> 12:01:00
  assert.equal(timers.active()[0].unref.mock.callCount(), 1);
  assert.match(logger.info.mock.calls[0].arguments[0], /turned on by/);
});

test('BCK14 (D10): repeating the current value changes nothing', async () => {
  const { service, timers } = setup();
  await turnOn(service);

  const again = await turnOn(service);

  assert.equal(again.changed, false);
  assert.equal(timers.setTimeout.mock.callCount(), 1);
});

test('BCK14 (D10): at the start of a slot with waiting orders, a plan is generated', async () => {
  const { service, generationRepository, generate } = setup();
  await turnOn(service);

  assert.equal(await service.runSlot(SLOT), SlotOutcome.CREATED);

  const [request] = generate.mock.calls[0].arguments;
  assert.deepEqual(request.generationSlot, SLOT);
  assert.equal(request.correlationId, 'correlation-1');
  assert.equal(request.signal.aborted, false);
  const status = await service.getStatus();
  assert.deepEqual(status.lastSlot, SLOT);
  assert.equal(status.lastStatus, 'CREATED');
  assert.equal(generationRepository.records.get(SLOT.toISOString()).planId, PLAN);
});

test('BCK14 (D10): no plan is generated when no order is waiting', async () => {
  const { service, generationRepository, generate } = setup({ waiting: false });
  await turnOn(service);

  assert.equal(await service.runSlot(SLOT), SlotOutcome.NO_WAITING_ORDERS);
  assert.equal(generationRepository.reserveSlot.mock.callCount(), 0);
  assert.equal(generate.mock.callCount(), 0);
});

test('BCK14 (D10): a slot reserved by another process is not generated again', async () => {
  const { service, generationRepository, generate } = setup();
  await turnOn(service);
  generationRepository.records.set(SLOT.toISOString(), { generationSlot: SLOT, status: 'RUNNING' });

  assert.equal(await service.runSlot(SLOT), SlotOutcome.ALREADY_RESERVED);
  assert.equal(generate.mock.callCount(), 0);
});

test('BCK14 (D10): a new slot never starts while the previous generation is running', async () => {
  const calculation = deferred();
  const { service, generate } = setup({ generatePlan: () => calculation.promise });
  await turnOn(service);

  const first = service.runSlot(SLOT);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(await service.runSlot(new Date('2026-12-09T12:02:00Z')), SlotOutcome.BUSY);

  calculation.resolve({ id: PLAN });
  assert.equal(await first, SlotOutcome.CREATED);
  assert.equal(generate.mock.callCount(), 1);
  // After it ends, the next slot can run.
  assert.equal(await service.runSlot(new Date('2026-12-09T12:03:00Z')), SlotOutcome.CREATED);
});

test('BCK14 (D10): a failure is recorded with its code and is not repeated', async () => {
  const { service, generationRepository, generate, logger } = setup({
    generatePlan: async () => {
      throw Object.assign(new Error('AI service down'), { code: 'SERVICE_UNAVAILABLE' });
    },
  });
  await turnOn(service);

  assert.equal(await service.runSlot(SLOT), SlotOutcome.FAILED);
  assert.equal(
    generationRepository.records.get(SLOT.toISOString()).errorCode,
    'SERVICE_UNAVAILABLE',
  );
  assert.equal((await service.getStatus()).lastErrorCode, 'SERVICE_UNAVAILABLE');
  assert.equal(await service.runSlot(SLOT), SlotOutcome.ALREADY_RESERVED);
  assert.equal(generate.mock.callCount(), 1);
  assert.equal(logger.warn.mock.callCount(), 1);
});

test('BCK14 (D10): a failure without its own code is GENERATION_FAILED', async () => {
  const { service, generationRepository } = setup({
    generatePlan: async () => {
      throw new Error('Unexpected');
    },
  });
  await turnOn(service);

  await service.runSlot(SLOT);

  assert.equal(generationRepository.records.get(SLOT.toISOString()).errorCode, GENERATION_FAILED);
});

test('BCK14 (D10): turning it off discards the running calculation and stops the next slots', async () => {
  const calculation = deferred();
  const { service, generationRepository, timers, generate } = setup({
    generatePlan: () => calculation.promise,
  });
  await turnOn(service);
  const run = service.runSlot(SLOT);
  await new Promise((resolve) => setImmediate(resolve));

  const off = await turnOff(service);

  assert.equal(off.changed, true);
  assert.equal(off.status.enabled, false);
  assert.equal(off.status.nextSlotAt, null);
  assert.equal(generate.mock.calls[0].arguments[0].signal.aborted, true);
  assert.equal(generationRepository.records.get(SLOT.toISOString()).status, 'DISCARDED');
  assert.equal(timers.active().length, 0);

  // The calculation ends later: its result is not recorded as CREATED.
  calculation.resolve(undefined);
  assert.equal(await run, SlotOutcome.DISCARDED);
  assert.equal(generationRepository.records.get(SLOT.toISOString()).status, 'DISCARDED');
});

test('BCK14 (D10): a plan stored after it was discarded is reported, never recorded', async () => {
  const calculation = deferred();
  const { service, generationRepository, logger } = setup({
    generatePlan: () => calculation.promise,
  });
  await turnOn(service);
  const run = service.runSlot(SLOT);
  await new Promise((resolve) => setImmediate(resolve));
  await turnOff(service);

  calculation.resolve({ id: PLAN });

  assert.equal(await run, SlotOutcome.DISCARDED);
  assert.equal(generationRepository.records.get(SLOT.toISOString()).planId, null);
  assert.match(logger.warn.mock.calls[0].arguments[0], /stored after it was discarded/);
});

test('BCK14 (D10): a calculation aborted by turning it off ends as DISCARDED, not FAILED', async () => {
  const calculation = deferred();
  const { service, generationRepository } = setup({ generatePlan: () => calculation.promise });
  await turnOn(service);
  const run = service.runSlot(SLOT);
  await new Promise((resolve) => setImmediate(resolve));
  await turnOff(service);

  calculation.reject(Object.assign(new Error('Aborted'), { code: 'ABORT_ERR' }));

  assert.equal(await run, SlotOutcome.DISCARDED);
  assert.equal(generationRepository.records.get(SLOT.toISOString()).status, 'DISCARDED');
});

test('BCK14 (D10): the timer runs the slot and schedules the following one', async () => {
  const { service, timers, generate, clock } = setup();
  await turnOn(service);

  clock.now.mock.mockImplementation(() => SLOT);
  timers.active()[0].callback();
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(generate.mock.calls[0].arguments[0].generationSlot, SLOT);
  assert.equal(timers.active().length, 2);
  assert.equal(timers.active()[1].delay, 60_000); // 12:01:00 -> 12:02:00
});

test('BCK14 (D10): a slot that fails unexpectedly is logged and the timer goes on', async () => {
  const { service, timers, generationRepository, logger, clock } = setup();
  generationRepository.reserveSlot.mock.mockImplementation(async () => {
    throw new Error('Database offline');
  });
  await turnOn(service);

  clock.now.mock.mockImplementation(() => SLOT);
  timers.active()[0].callback();
  await new Promise((resolve) => setImmediate(resolve));

  assert.match(logger.error.mock.calls[0].arguments[0], /Automatic plan generation failed/);
  assert.equal(timers.active().length, 2);
  // The slot was not left marked as running in this process.
  generationRepository.reserveSlot.mock.restore();
  assert.equal(await service.runSlot(new Date('2026-12-09T12:02:00Z')), SlotOutcome.CREATED);
});

test('BCK14 (D10): a failure to record the end of a generation is only logged', async () => {
  const { service, generationRepository, logger } = setup();
  generationRepository.finishGeneration.mock.mockImplementation(async () => {
    throw new Error('Database offline');
  });
  await turnOn(service);

  assert.equal(await service.runSlot(SLOT), SlotOutcome.CREATED);
  assert.match(logger.error.mock.calls[0].arguments[0], /could not record the slot as CREATED/);
});

test('BCK14 (D10): start-up marks interrupted generations and leaves the option off', async () => {
  const { service, generationRepository, logger, timers } = setup();
  generationRepository.failInterruptedGenerations.mock.mockImplementation(async () => 2);

  assert.equal(await service.start(), 2);
  assert.deepEqual(generationRepository.failInterruptedGenerations.mock.calls[0].arguments, [
    { at: NOW },
  ]);
  assert.match(logger.warn.mock.calls[0].arguments[0], /2 interrupted generation/);
  assert.equal((await service.getStatus()).enabled, false);
  assert.equal(timers.setTimeout.mock.callCount(), 0);

  generationRepository.failInterruptedGenerations.mock.mockImplementation(async () => 0);
  await service.start();
  assert.equal(logger.warn.mock.callCount(), 1);
});

test('BCK14 (D10): stop cancels the timer', async () => {
  const { service, timers } = setup();
  await turnOn(service);

  service.stop();
  service.stop();

  assert.equal(timers.active().length, 0);
  assert.equal(timers.clearTimeout.mock.callCount(), 1);
});
