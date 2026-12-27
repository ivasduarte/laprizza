import { AppError } from '../app-error.js';
import { hashCommand } from '../orders/order.service.js';
import { assertSameRequest } from '../preparation-plan/preparation-plan.service.js';
import {
  deductPizzaStock as defaultDeductPizzaStock,
  restorePizzaStock as defaultRestorePizzaStock,
} from '../stock/stock.service.js';
import { DomainError } from '../../domain/domain-error.js';
import { WorkItemStatus } from '../../domain/orders/order.domain.js';
import {
  createExecution,
  ExecutionErrorCode as Code,
} from '../../domain/preparation-execution/preparation-execution.domain.js';
import * as defaultOrderRepository from '../../infrastructure/orders/order.repository.js';
import * as defaultControlRepository from '../../infrastructure/preparation-plan/active-plan-control.repository.js';
import * as defaultPlanRepository from '../../infrastructure/preparation-plan/preparation-plan.repository.js';

/** HTTP status of each refusal of the domain. */
const DOMAIN_ERROR_STATUS = Object.freeze({
  [Code.PIZZA_NOT_FOUND]: 404,
  [Code.ORDER_NOT_STARTABLE]: 409,
  [Code.PIZZA_NOT_QUEUED]: 409,
  [Code.NO_ACTIVE_PLAN]: 409,
  [Code.PIZZA_NOT_IN_ACTIVE_PLAN]: 409,
  [Code.KITCHEN_CONFIGURATION_MISMATCH]: 409,
  [Code.EMPLOYEE_UNAVAILABLE]: 409,
  [Code.EMPLOYEE_NOT_FOUND]: 422,
  [Code.DEPARTURE_REASON_REQUIRED]: 422,
  [Code.DEPARTURE_REASON_TOO_LONG]: 422,
});

function toAppError(err) {
  if (!(err instanceof DomainError) || !DOMAIN_ERROR_STATUS[err.code]) return err;
  const details = err.departures ? { departures: err.departures } : null;
  return new AppError(err.message, DOMAIN_ERROR_STATUS[err.code], details, err.code);
}

const pizzaNotFound = () => new AppError('Pizza not found.', 404, null, Code.PIZZA_NOT_FOUND);

const noLongerWaiting = () =>
  new AppError('The pizza can no longer be started.', 409, null, Code.PIZZA_NOT_QUEUED);

const workItemOf = (order, workItemId) => order?.workItems.find((item) => item.id === workItemId);

const withoutRequest = ({ request: _request, ...record }) => record;

/** The stored execution as returned to the caller, without its Idempotency-Key. */
const executionOf = (order, workItemId) => ({
  ...withoutRequest(workItemOf(order, workItemId).execution),
  workItemId,
});

/**
 * BCK16 application service: starts the preparation of one pizza. No transactions: the stock is
 * deducted first and the start is one conditional write (ADR-0064), so a start that is not
 * stored gives the stock back.
 *
 * @param {{
 *   loadKitchenConfiguration: () => Promise<object|null>,
 *   startToleranceSeconds: number,
 *   orderRepository?: object, planRepository?: object, controlRepository?: object,
 *   deductPizzaStock?: Function, restorePizzaStock?: Function,
 *   clock?: {now: () => Date}, logger?: object,
 * }} deps
 */
export function createPreparationExecutionService({
  loadKitchenConfiguration,
  startToleranceSeconds,
  orderRepository = defaultOrderRepository,
  planRepository = defaultPlanRepository,
  controlRepository = defaultControlRepository,
  deductPizzaStock = defaultDeductPizzaStock,
  restorePizzaStock = defaultRestorePizzaStock,
  clock = { now: () => new Date() },
  logger = console,
}) {
  /** The Active plan is the one of the control document, whatever the plan status says. */
  async function loadActivePlan() {
    const { activePlanId } = await controlRepository.findControl();
    return activePlanId ? planRepository.findPlanById(activePlanId) : null;
  }

  async function loadQueuedPizzaIds() {
    const orders = await orderRepository.listOrdersWithQueuedPizzas();
    const queued = orders
      .flatMap((order) => order.pizzas)
      .filter(({ status }) => status === WorkItemStatus.QUEUED);
    return new Set(queued.map(({ id }) => id));
  }

  /** The result of an earlier request with the same key for this pizza, or null. */
  function replay(order, { workItemId, userId, request }) {
    const execution = workItemOf(order, workItemId)?.execution;
    if (!request || execution?.request?.key !== request.key) return null;
    const { requestHash } = execution.request;
    assertSameRequest({ userId: execution.startedBy, requestHash }, userId, request.requestHash);
    return { created: false, execution: executionOf(order, workItemId) };
  }

  /** Another request may have started the pizza meanwhile: its result, or the refusal. */
  async function resultOfConcurrentStart(command, refusal) {
    const order = await orderRepository.findByWorkItemId(command.workItemId);
    const earlier = replay(order, command);
    if (earlier) return earlier;
    const waiting = workItemOf(order, command.workItemId)?.status === WorkItemStatus.QUEUED;
    throw waiting ? refusal : noLongerWaiting();
  }

  async function newExecution(order, { workItemId, employeeId, reason, userId }) {
    const [activePlan, kitchen, queuedPizzaIds] = await Promise.all([
      loadActivePlan(),
      loadKitchenConfiguration(),
      loadQueuedPizzaIds(),
    ]);
    try {
      return createExecution({
        id: orderRepository.newId(),
        workItemId,
        order,
        activePlan,
        kitchen,
        queuedPizzaIds,
        employeeId,
        startedBy: userId,
        startedAt: clock.now(),
        toleranceSeconds: startToleranceSeconds,
        reason,
      });
    } catch (err) {
      throw toAppError(err);
    }
  }

  /**
   * The write failed without an answer, so it may have been applied. Returns the order when it
   * was. If that cannot be checked, the stock stays deducted: restoring it could count twice.
   */
  async function orderIfStored(execution, components) {
    let order;
    try {
      order = await orderRepository.findByWorkItemId(execution.workItemId);
    } catch (err) {
      logger.error(
        `Preparation start ${execution.id} of the pizza ${execution.workItemId}: could not check whether it was stored. If the pizza is still QUEUED, restore its stock: ${JSON.stringify(components.map(({ id, stockUnits }) => ({ id, stockUnits })))}`,
        err,
      );
      return { unknown: true };
    }
    return workItemOf(order, execution.workItemId)?.execution?.id === execution.id ? { order } : {};
  }

  /** The updated order, or null when the pizza can no longer start. Then the stock is restored. */
  async function storeStart({ order, execution, request, components }) {
    let started;
    try {
      started = await orderRepository.startWorkItem({ order, execution, request });
    } catch (err) {
      const check = await orderIfStored(execution, components);
      if (check.order) return check.order;
      if (!check.unknown) await restorePizzaStock(components);
      throw err;
    }
    if (!started) await restorePizzaStock(components);
    return started;
  }

  /**
   * Starts one pizza. The start time comes from the server clock and `userId` from the
   * authenticated session, never from the request body. With an Idempotency-Key, a retry of the
   * same request returns the same execution (created: false) and deducts no stock. The key is
   * scoped to the pizza.
   *
   * @param {{workItemId: string, employeeId: string, reason?: string, userId: string,
   *   idempotencyKey?: string|null}} input
   * @returns {Promise<{created: boolean, execution: object}>}
   * @throws {AppError} The refusals of the domain, STOCK_INSUFFICIENT or IDEMPOTENCY_KEY_REUSED.
   */
  async function startExecution({
    workItemId,
    employeeId,
    reason = null,
    userId,
    idempotencyKey = null,
  }) {
    const requestHash = hashCommand({
      operation: 'start',
      workItemId,
      employeeId,
      reason: typeof reason === 'string' ? reason.trim() || null : null,
    });
    const request = idempotencyKey ? { key: idempotencyKey, requestHash } : null;
    const command = { workItemId, employeeId, reason, userId, request };

    const order = await orderRepository.findByWorkItemId(workItemId);
    if (!order) throw pizzaNotFound();
    const earlier = replay(order, command);
    if (earlier) return earlier;

    const execution = await newExecution(order, command);
    const { components } = order.items[workItemOf(order, workItemId).itemIndex];
    try {
      await deductPizzaStock(components);
    } catch (err) {
      if (err instanceof AppError) return resultOfConcurrentStart(command, err);
      throw err;
    }
    const started = await storeStart({ order, execution, request, components });
    if (!started) return resultOfConcurrentStart(command, noLongerWaiting());
    return { created: true, execution: executionOf(started, workItemId) };
  }

  return { startExecution };
}
