import { setTimeout as delay } from 'node:timers/promises';
import { AppError } from '../app-error.js';
import { hashCommand } from '../orders/order.service.js';
import { assertSameRequest } from '../preparation-plan/preparation-plan.service.js';
import { DomainError } from '../../domain/domain-error.js';
import {
  activitiesOf,
  endAssembly as decideAssemblyEnd,
  endCooking as decideCookingEnd,
  ProgressErrorCode as Code,
  startCooking as decideCookingStart,
} from '../../domain/preparation-execution/activity-progress.domain.js';
import { ExecutionErrorCode } from '../../domain/preparation-execution/preparation-execution.domain.js';
import * as defaultOrderRepository from '../../infrastructure/orders/order.repository.js';
import * as defaultControlRepository from '../../infrastructure/preparation-plan/active-plan-control.repository.js';
import * as defaultPlanRepository from '../../infrastructure/preparation-plan/preparation-plan.repository.js';
import { createAssemblyEmployeeService } from './assembly-employee.service.js';
import { createOvenSlotService, OVEN_SLOT_OCCUPIED } from './oven-slot.service.js';

export const ProgressApiErrorCode = Object.freeze({
  /** The request names an execution that is not the one of the pizza. */
  EXECUTION_MISMATCH: 'EXECUTION_MISMATCH',
  /** Another request changed the execution meanwhile. */
  EXECUTION_CHANGED: 'EXECUTION_CHANGED',
  /** Read of a pizza that has not started. */
  EXECUTION_NOT_FOUND: 'EXECUTION_NOT_FOUND',
});

/** HTTP status of each refusal of the domain. */
const DOMAIN_ERROR_STATUS = Object.freeze({
  [Code.PIZZA_NOT_STARTED]: 409,
  [Code.ASSEMBLY_ALREADY_ENDED]: 409,
  [Code.ASSEMBLY_NOT_ENDED]: 409,
  [Code.COOKING_ALREADY_STARTED]: 409,
  [Code.COOKING_NOT_STARTED]: 409,
  [Code.COOKING_ALREADY_ENDED]: 409,
  [Code.INVALID_CHRONOLOGY]: 409,
  [Code.COOKING_NOT_IN_ACTIVE_PLAN]: 409,
  [ExecutionErrorCode.KITCHEN_CONFIGURATION_MISMATCH]: 409,
  [Code.OVEN_UNAVAILABLE]: 409,
  [Code.OVEN_SLOT_UNAVAILABLE]: 409,
  [Code.OVEN_NOT_FOUND]: 422,
  [Code.OVEN_SLOT_NOT_FOUND]: 422,
});

/** A request of the same pizza that holds the slot is about to store its cooking. */
const CONCURRENT_START_CHECKS = 10;
const CONCURRENT_START_INTERVAL_MS = 50;

const workItemOf = (order, workItemId) => order?.workItems.find((item) => item.id === workItemId);

/** The execution as returned to the caller: both activities, without the Idempotency-Keys. */
const progressOf = (execution) => ({
  id: execution.id,
  workItemId: execution.workItemId,
  planVersion: execution.planVersion,
  activities: activitiesOf(execution),
  // BCK18: null while the pizza is not completed.
  completedAt: execution.completion?.completedAt ?? null,
});

/** The requests already stored in an execution, each with its user. */
export const requestsOf = ({
  request,
  startedBy,
  assembly,
  cooking,
  completion,
  corrections = [],
}) =>
  [
    { ...request, userId: startedBy },
    { ...assembly?.endRequest, userId: assembly?.endedBy },
    { ...cooking?.startRequest, userId: cooking?.startedBy },
    { ...cooking?.endRequest, userId: cooking?.endedBy },
    { ...completion?.request, userId: completion?.completedBy },
    ...corrections.map((correction) => ({
      ...correction.request,
      userId: correction.correctedBy,
    })),
  ].filter(({ key }) => key);

const sameTime = (a, b) => Boolean(a && b) && new Date(a).getTime() === new Date(b).getTime();

/**
 * BCK17 application service: records the progress of a started pizza. No transactions: each event
 * is one conditional write (ADR-0065). The oven slot is reserved before the cooking is stored and
 * freed after it ends (ADR-0066); the employee, reserved at the start of the pizza, is freed after
 * the assembly ends (ADR-0067).
 *
 * @param {{
 *   loadKitchenConfiguration: () => Promise<object|null>,
 *   orderRepository?: object, planRepository?: object, controlRepository?: object,
 *   ovenSlotService?: object, assemblyEmployeeService?: object, clock?: {now: () => Date},
 *   logger?: object,
 *   wait?: (ms: number) => Promise<void>,
 * }} deps
 */
export function createActivityProgressService({
  loadKitchenConfiguration,
  orderRepository = defaultOrderRepository,
  planRepository = defaultPlanRepository,
  controlRepository = defaultControlRepository,
  clock = { now: () => new Date() },
  logger = console,
  ovenSlotService = createOvenSlotService({ orderRepository, clock, logger }),
  assemblyEmployeeService = createAssemblyEmployeeService({ orderRepository, clock, logger }),
  wait = delay,
}) {
  /** The Active plan is the one of the control document, whatever the plan status says. */
  async function loadActivePlan() {
    const { activePlanId } = await controlRepository.findControl();
    return activePlanId ? planRepository.findPlanById(activePlanId) : null;
  }

  const refusal = (message, status, code, execution) =>
    new AppError(message, status, { execution: execution ? progressOf(execution) : null }, code);

  /** The execution named by the request, or null when the pizza has not started. */
  function executionOf(order, { workItemId, executionId }) {
    const stored = workItemOf(order, workItemId)?.execution;
    if (!stored) return null;
    const execution = { ...stored, workItemId };
    if (stored.id !== executionId) {
      throw refusal(
        'The execution is not the one of this pizza.',
        409,
        ProgressApiErrorCode.EXECUTION_MISMATCH,
        execution,
      );
    }
    return execution;
  }

  /** The result of an earlier request with the same key for this pizza, or null. */
  function replay(order, { workItemId, userId, request }) {
    const stored = workItemOf(order, workItemId)?.execution;
    const earlier =
      request && stored ? requestsOf(stored).find(({ key }) => key === request.key) : null;
    if (!earlier) return null;
    assertSameRequest(earlier, userId, request.requestHash);
    return { created: false, execution: progressOf({ ...stored, workItemId }) };
  }

  /** Applies the rules of the event; a refusal carries the current state of the execution. */
  async function decide(event, execution) {
    try {
      return await event.decide(execution);
    } catch (err) {
      if (!(err instanceof DomainError) || !DOMAIN_ERROR_STATUS[err.code]) throw err;
      throw refusal(err.message, DOMAIN_ERROR_STATUS[err.code], err.code, execution);
    }
  }

  /** Another request changed the execution first: its result when it is a retry, or a refusal. */
  async function resultOfConcurrentEvent(event, command) {
    const order = await orderRepository.findByWorkItemId(command.workItemId);
    const earlier = replay(order, command);
    if (earlier) return earlier;
    const execution = executionOf(order, command);
    await decide(event, execution);
    throw refusal(
      'The execution was changed by another request.',
      409,
      ProgressApiErrorCode.EXECUTION_CHANGED,
      execution,
    );
  }

  /**
   * The write failed without an answer, so it may have been applied.
   * @returns {Promise<{order?: object, unknown?: boolean}>} The order when it was applied;
   *   `unknown` when that cannot be checked.
   */
  async function orderIfStored(event, command, record) {
    try {
      const order = await orderRepository.findByWorkItemId(command.workItemId);
      const execution = workItemOf(order, command.workItemId)?.execution;
      return execution?.id === command.executionId && event.isStored(execution, record)
        ? { order }
        : {};
    } catch (err) {
      logger.error(
        `Progress of the pizza ${command.workItemId}: could not check whether the event was stored.`,
        err,
      );
      return { unknown: true };
    }
  }

  /**
   * Stores the event. `notStored` runs only when it is certain that nothing was written.
   * @returns {Promise<object|null>} The updated order, or null when the state had changed.
   */
  async function store(event, command, record, notStored = async () => {}) {
    const { workItemId, executionId, request } = command;
    let order;
    try {
      order = await event.store({ workItemId, executionId, record, request });
    } catch (err) {
      const check = await orderIfStored(event, command, record);
      if (check.order) return check.order;
      if (!check.unknown) await notStored();
      throw err;
    }
    if (!order) await notStored();
    return order;
  }

  /** Request with its hash; the operation is part of it, so a key serves one event only. */
  function commandOf(operation, { workItemId, executionId, userId, idempotencyKey }, target = {}) {
    const requestHash = hashCommand({ operation, workItemId, executionId, ...target });
    const request = idempotencyKey ? { key: idempotencyKey, requestHash } : null;
    return { workItemId, executionId, userId, request };
  }

  async function findOrder(workItemId) {
    const order = await orderRepository.findByWorkItemId(workItemId);
    if (!order) throw new AppError('Pizza not found.', 404, null, 'PIZZA_NOT_FOUND');
    return order;
  }

  /** The steps shared by every event. `write` stores the record and returns the order or null. */
  async function recordEvent(event, command, write = (record) => store(event, command, record)) {
    const order = await findOrder(command.workItemId);
    const earlier = replay(order, command);
    if (earlier) return earlier;

    const record = await decide(event, executionOf(order, command));
    const updated = await write(record);
    if (!updated) return resultOfConcurrentEvent(event, command);
    return { created: true, execution: progressOf(executionOf(updated, command)) };
  }

  /**
   * Ends the assembly and frees its employee. The end is compared with the plan under which the pizza started, even if
   * another plan is Active now. As in every event, the time comes from the server clock and
   * `userId` from the authenticated session.
   *
   * With an Idempotency-Key, a retry of the same request returns the current execution
   * (created: false) and records nothing. The key is scoped to the pizza.
   *
   * @param {{workItemId: string, executionId: string, userId: string,
   *   idempotencyKey?: string|null}} input
   * @returns {Promise<{created: boolean, execution: {id: string, workItemId: string,
   *   planVersion: number, activities: object[], completedAt: Date|null}}>}
   * @throws {AppError} 404, 409 or 422. The refusals of the domain carry the current state of the
   *   execution in `details.execution`.
   */
  async function endAssembly(input) {
    const command = commandOf('endAssembly', input);
    const event = {
      decide: async (execution) =>
        decideAssemblyEnd({
          execution,
          plan: execution && (await planRepository.findPlanByVersion(execution.planVersion)),
          endedAt: clock.now(),
          endedBy: input.userId,
        }),
      store: orderRepository.storeAssemblyEnd,
      isStored: ({ assembly }, { endedAt, endedBy }) =>
        sameTime(assembly?.endedAt, endedAt) && assembly.endedBy === endedBy,
    };
    return recordEvent(event, command, async (record) => {
      const order = await store(event, command, record);
      if (order) {
        const { employeeId } = executionOf(order, command);
        await assemblyEmployeeService.release(employeeId, command);
      }
      return order;
    });
  }

  /**
   * Starts the cooking in an oven slot, compared with the plan that is Active now.
   * @param {object} input - As in endAssembly, with the oven slot.
   * @param {string} input.ovenId
   * @param {number} input.slot - From 1.
   * @throws {AppError} Also 409 OVEN_SLOT_OCCUPIED.
   */
  async function startCooking(input) {
    const { ovenId, slot, userId } = input;
    const command = commandOf('startCooking', input, { ovenId, slot });
    const { workItemId, executionId } = command;
    let kitchenConfigurationId;
    const event = {
      decide: async (execution) => {
        const [activePlan, kitchen] = await Promise.all([
          loadActivePlan(),
          loadKitchenConfiguration(),
        ]);
        kitchenConfigurationId = kitchen?.id;
        const startedAt = clock.now();
        return decideCookingStart({
          execution,
          activePlan,
          kitchen,
          ovenId,
          slot,
          startedAt,
          startedBy: userId,
        });
      },
      store: orderRepository.storeCookingStart,
      isStored: ({ cooking }, record) =>
        sameTime(cooking?.startedAt, record.startedAt) &&
        cooking.startedBy === record.startedBy &&
        cooking.ovenId === record.ovenId &&
        cooking.slot === record.slot,
    };

    /** Waits for the request of the same pizza that holds the slot, then takes its result. */
    async function waitForSamePizza(occupied) {
      for (let check = 0; check < CONCURRENT_START_CHECKS; check += 1) {
        await wait(CONCURRENT_START_INTERVAL_MS);
        const order = await orderRepository.findByWorkItemId(workItemId);
        if (workItemOf(order, workItemId)?.execution?.cooking) return null;
      }
      throw occupied;
    }

    return recordEvent(event, command, async (record) => {
      const ovenSlot = { kitchenConfigurationId, ovenId, slot };
      let reservation;
      try {
        reservation = await ovenSlotService.reserve(ovenSlot, { executionId, workItemId });
      } catch (err) {
        const samePizza = err.code === OVEN_SLOT_OCCUPIED && err.details?.workItemId === workItemId;
        if (!samePizza) throw err;
        return waitForSamePizza(err);
      }
      return store(event, command, record, () => ovenSlotService.cancel(ovenSlot, reservation));
    });
  }

  /**
   * Ends the cooking and frees its oven slot. The pizza stays IN_PROGRESS until it is
   * completed (BCK18). The kitchen
   * is not checked: an activity that is open can always end.
   * @param {object} input - As in endAssembly.
   */
  async function endCooking(input) {
    const command = commandOf('endCooking', input);
    let ovenSlot;
    const event = {
      decide: async (execution) => {
        const cooking = execution?.cooking;
        const plan = cooking && (await planRepository.findPlanByVersion(cooking.planVersion));
        const record = decideCookingEnd({
          execution,
          plan,
          endedAt: clock.now(),
          endedBy: input.userId,
        });
        // The cooking started in the kitchen of its plan, which may no longer be the active one.
        ovenSlot = {
          kitchenConfigurationId: plan.input.snapshot.kitchenConfiguration.id,
          ovenId: cooking.ovenId,
          slot: cooking.slot,
        };
        return record;
      },
      store: orderRepository.storeCookingEnd,
      isStored: ({ cooking }, { endedAt, endedBy }) =>
        sameTime(cooking?.endedAt, endedAt) && cooking.endedBy === endedBy,
    };
    return recordEvent(event, command, async (record) => {
      const order = await store(event, command, record);
      if (order) await ovenSlotService.release(ovenSlot, command);
      return order;
    });
  }

  /**
   * The current execution of one pizza, so that a client can resume after a refresh. Read only.
   * @param {string} workItemId
   * @throws {AppError} 404 PIZZA_NOT_FOUND, or EXECUTION_NOT_FOUND before the start.
   */
  async function findExecution(workItemId) {
    const execution = workItemOf(await findOrder(workItemId), workItemId)?.execution;
    if (!execution) {
      throw new AppError(
        'The pizza has not been started.',
        404,
        null,
        ProgressApiErrorCode.EXECUTION_NOT_FOUND,
      );
    }
    return progressOf({ ...execution, workItemId });
  }

  return { endAssembly, startCooking, endCooking, findExecution };
}
