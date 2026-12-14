import { randomUUID } from 'node:crypto';
import {
  DEFAULT_PLAN_INTERVAL_SECONDS,
  GenerationStatus,
  changeOption,
  initialOption,
  nextSlotAt,
} from '../../domain/preparation-plan/automatic-generation.domain.js';
import * as defaultGenerationRepository from '../../infrastructure/preparation-plan/plan-generation.repository.js';

/** Error code of a generation without its own code. */
export const GENERATION_FAILED = 'GENERATION_FAILED';

/** What happened at the start of a slot. */
export const SlotOutcome = Object.freeze({
  DISABLED: 'DISABLED',
  BUSY: 'BUSY',
  NO_WAITING_ORDERS: 'NO_WAITING_ORDERS',
  ALREADY_RESERVED: 'ALREADY_RESERVED',
  CREATED: 'CREATED',
  FAILED: 'FAILED',
  DISCARDED: 'DISCARDED',
});

/**
 * Automatic generation of preparation plans, for the whole kitchen.
 *
 * - The option is kept in memory and is always off when the backend starts.
 * - While it is on, at the start of each slot: if orders are waiting and no
 *   generation of this process is running, the slot is reserved and a PROPOSED
 *   plan is generated. Missed or failed slots are not repeated.
 * - Turning it off stops the next slots and discards the result of a generation still running.
 */
export function createAutomaticGenerationService({
  generatePlan,
  hasWaitingOrders,
  generationRepository = defaultGenerationRepository,
  intervalSeconds = DEFAULT_PLAN_INTERVAL_SECONDS,
  clock = { now: () => new Date() },
  timers = { setTimeout, clearTimeout },
  newCorrelationId = randomUUID,
  logger = console,
}) {
  if (typeof generatePlan !== 'function' || typeof hasWaitingOrders !== 'function') {
    throw new Error('Automatic generation needs generatePlan and hasWaitingOrders.');
  }

  let option = initialOption();
  let timer = null;
  // The generation of the process that is running: {generationSlot, controller}.
  let running = null;

  function cancelTimer() {
    if (timer) timers.clearTimeout(timer);
    timer = null;
  }

  function scheduleNextSlot() {
    cancelTimer();
    if (!option.enabled) return;

    const now = clock.now();
    const slot = nextSlotAt(now, intervalSeconds);
    timer = timers.setTimeout(() => {
      ((timer = null),
        scheduleNextSlot(),
        runSlot(slot).catch((err) => logger.error('Automatic plan generation failed.', err)));
    }, slot.getTime() - now.getTime());
    timer?.unref?.();
  }

  async function finish(generationSlot, status, details = {}) {
    try {
      return await generationRepository.finishGeneration({
        generationSlot,
        status,
        at: clock.now(),
        ...details,
      });
    } catch (err) {
      logger.error(`Automatic plan generation: could not record the slot as ${status}.`, err);
      return null;
    }
  }

  async function runSlot(generationSlot) {
    if (!option.enabled) return SlotOutcome.DISABLED;
    if (running) return SlotOutcome.BUSY;
    if (!(await hasWaitingOrders())) return SlotOutcome.NO_WAITING_ORDERS;

    const correlationId = newCorrelationId();
    const controller = new AbortController();
    running = { generationSlot, controller };

    try {
      const record = await generationRepository.reserveSlot({
        generationSlot,
        intervalSeconds,
        at: clock.now(),
        correlationId,
      });
      if (!record) return SlotOutcome.ALREADY_RESERVED;

      let plan;
      try {
        plan = await generatePlan({ generationSlot, correlationId, signal: controller.signal });
      } catch (err) {
        if (controller.signal.aborted) return SlotOutcome.DISCARDED;
        await finish(generationSlot, GenerationStatus.FAILED, {
          errorCode: err?.code ?? GENERATION_FAILED,
        });
        logger.warn(
          `Automatic plan generation failed for the slot ${generationSlot.toISOString()}.`,
        );
        return SlotOutcome.FAILED;
      }

      if (controller.signal.aborted) {
        if (plan?.id) {
          logger.warn(
            `Automatic plan generation: plan ${plan.id} was stored after it was discarded.`,
          );
        }
        return SlotOutcome.DISCARDED;
      }
      await finish(generationSlot, GenerationStatus.CREATED, { planId: plan.id });
      return SlotOutcome.CREATED;
    } finally {
      if (running?.controller === controller) running = null;
    }
  }

  async function setEnabled({ enabled, userId }) {
    const change = changeOption(option, { enabled, by: userId, at: clock.now() });
    if (change.changed) {
      option = change.option;
      if (option.enabled) {
        scheduleNextSlot();
      } else {
        cancelTimer();
        if (running) {
          running.controller.abort();
          await finish(running.generationSlot, GenerationStatus.DISCARDED);
        }
      }
      logger.info(
        `Automatic plan generation turned ${option.enabled ? 'on' : 'off'} by ${userId}.`,
      );
    }
    return { changed: change.changed, previous: change.previous, status: await getStatus() };
  }

  /** The option and the last generation, as shown to the Manager. */
  async function getStatus() {
    const last = await generationRepository.findLastGeneration();
    return {
      enabled: option.enabled,
      changedAt: option.changedAt,
      changedBy: option.changedBy,
      nextSlotAt: option.enabled ? nextSlotAt(clock.now(), intervalSeconds) : null,
      lastSlot: last?.generationSlot ?? null,
      lastStatus: last?.status ?? null,
      lastErrorCode: last?.errorCode ?? null,
    };
  }

  /**
   * At start-up: the option is off,
   * and generations interrupted by previous process become FAILED.
   */
  async function start() {
    const interrupted = await generationRepository.failInterruptedGenerations({ at: clock.now() });
    if (interrupted > 0) {
      logger.warn(
        `Automatic plan generation: ${interrupted} interrupted generation(s) marked FAILED.`,
      );
    }
    return interrupted;
  }

  /** Stops the timer. */
  function stop() {
    cancelTimer();
  }

  return { getStatus, setEnabled, runSlot, start, stop };
}
