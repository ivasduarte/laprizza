import { AppError } from '../app-error.js';
import { hashCommand } from '../orders/order.service.js';
import { assertSameRequest } from '../preparation-plan/preparation-plan.service.js';
import { DomainError } from '../../domain/domain-error.js';
import { ProgressErrorCode } from '../../domain/preparation-execution/activity-progress.domain.js';
import {
  CompletionErrorCode,
  completePizza as decideCompletion,
} from '../../domain/preparation-execution/execution-completion.domain.js';
import {
  CorrectionErrorCode,
  correctExecution as decideCorrection,
} from '../../domain/preparation-execution/execution-correction.domain.js';
import { ExecutionErrorCode } from '../../domain/preparation-execution/preparation-execution.domain.js';
import * as defaultMarkerRepository from '../../infrastructure/orders/delivery-marker.repository.js';
import * as defaultOrderRepository from '../../infrastructure/orders/order.repository.js';
import * as defaultPlanRepository from '../../infrastructure/preparation-plan/preparation-plan.repository.js';
import { ProgressApiErrorCode, requestsOf } from './activity-progress.service.js';
import { toCompletionDto, toExecutionHistoryDto } from './execution-history.dto.js';

/** HTTP status of each refusal of the domain. */
const DOMAIN_ERROR_STATUS = Object.freeze({
  [ProgressErrorCode.PIZZA_NOT_STARTED]: 409,
  [CompletionErrorCode.EXECUTION_NOT_RECORDED]: 409,
  [CompletionErrorCode.PIZZA_ALREADY_COMPLETED]: 409,
  [CompletionErrorCode.ACTIVITIES_NOT_FINISHED]: 409,
  [CompletionErrorCode.ORDER_NOT_IN_PREPARATION]: 409,
  [CorrectionErrorCode.PIZZA_NOT_COMPLETED]: 409,
  [ProgressErrorCode.INVALID_CHRONOLOGY]: 409,
  [CorrectionErrorCode.CORRECTION_REASON_REQUIRED]: 422,
  [CorrectionErrorCode.CORRECTION_WITHOUT_CHANGES]: 422,
  [ExecutionErrorCode.EMPLOYEE_NOT_FOUND]: 422,
  [ProgressErrorCode.OVEN_NOT_FOUND]: 422,
  [ProgressErrorCode.OVEN_SLOT_NOT_FOUND]: 422,
});

/**
 * A completion is decided again when another pizza of the order was completed meanwhile. That
 * changes the result once, from "others unfinished" to "last pizza"; the third attempt is spare.
 */
const COMPLETION_ATTEMPTS = 3;

/** Dates as text: the hash of a command only reads plain values. */
const asJson = (value) => JSON.parse(JSON.stringify(value));

/**
 * BCK18 application service: completion of a pizza, history of the executions and their
 * corrections. No transactions: each change is one conditional write on the order.
 *
 * The order owns the marker assignment (`deliveryMarker.releasedAt`, written with the last
 * completion). The marker document is freed right after; when that is lost, the next submission
 * that asks for the marker recovers it (see reserveMarker in order.service.js).
 *
 * @param {{orderRepository?: object, planRepository?: object, markerRepository?: object,
 *   clock?: {now: () => Date}, logger?: object}} [deps]
 */
export function createExecutionHistoryService({
  orderRepository = defaultOrderRepository,
  planRepository = defaultPlanRepository,
  markerRepository = defaultMarkerRepository,
  clock = { now: () => new Date() },
  logger = console,
} = {}) {
  const workItemOf = (order, workItemId) => order.workItems.find(({ id }) => id === workItemId);

  /** A refusal carries the current execution (`view`), or null when there is no record of it. */
  const refusal = (view, order, workItemId, { message, status, code, extra = {} }) =>
    new AppError(
      message,
      status,
      {
        execution: workItemOf(order, workItemId).execution ? view(order, workItemId) : null,
        ...extra,
      },
      code,
    );

  const changedMeanwhile = (view, order, workItemId) =>
    refusal(view, order, workItemId, {
      message: 'The execution was changed by another request.',
      status: 409,
      code: ProgressApiErrorCode.EXECUTION_CHANGED,
    });

  function decide(view, order, workItemId, rule) {
    try {
      return rule();
    } catch (err) {
      const status = err instanceof DomainError ? DOMAIN_ERROR_STATUS[err.code] : null;
      if (!status) throw err;
      const extra = err.pendingStages ? { pendingStages: err.pendingStages } : {};
      throw refusal(view, order, workItemId, {
        message: err.message,
        status,
        code: err.code,
        extra,
      });
    }
  }

  /** True for a retry of a stored request; a key used for anything else is refused. */
  function isRetry(order, workItemId, { userId, request }) {
    const { execution } = workItemOf(order, workItemId);
    const earlier = execution && requestsOf(execution).find(({ key }) => key === request.key);
    if (!earlier) return false;
    assertSameRequest(earlier, userId, request.requestHash);
    return true;
  }

  /** Frees the marker of an order that has released it. Repeating it is harmless. */
  async function freeMarker({ _id, deliveryMarker }) {
    if (!deliveryMarker?.releasedAt) return;
    try {
      await markerRepository.release(deliveryMarker.code, _id);
    } catch (err) {
      logger.error(
        `Marker ${deliveryMarker.code} was not freed; the next order that uses it recovers it.`,
        err,
      );
    }
  }

  /**
   * Completes one pizza (pizza-ready). With the last pizza, the order becomes READY and its
   * marker is released. A retry with the same Idempotency-Key returns the current execution.
   * @param {{workItemId: string, executionId: string, userId: string, idempotencyKey: string}}
   *   input
   * @returns {Promise<object>} See toCompletionDto.
   * @throws {AppError} 404 or 409, with the current execution in `details.execution`.
   */
  async function completePizza({ workItemId, executionId, userId, idempotencyKey }) {
    const requestHash = hashCommand({ operation: 'completePizza', workItemId, executionId });
    const request = { key: idempotencyKey, requestHash };
    let order;
    for (let attempt = 0; attempt < COMPLETION_ATTEMPTS; attempt += 1) {
      order = await orderRepository.findByWorkItemId(workItemId);
      if (!order) throw new AppError('Pizza not found.', 404, null, 'PIZZA_NOT_FOUND');
      if (isRetry(order, workItemId, { userId, request })) {
        await freeMarker(order);
        return toCompletionDto(order, workItemId);
      }

      const { execution } = workItemOf(order, workItemId);
      if (execution && execution.id !== executionId) {
        throw refusal(toCompletionDto, order, workItemId, {
          message: 'The execution is not the one of this pizza.',
          status: 409,
          code: ProgressApiErrorCode.EXECUTION_MISMATCH,
        });
      }
      const current = order;
      const { record, orderStatus } = decide(toCompletionDto, order, workItemId, () =>
        decideCompletion({
          order: current,
          workItemId,
          completedAt: clock.now(),
          completedBy: userId,
        }),
      );
      const updated = await orderRepository.storeCompletion({
        order,
        workItemId,
        executionId,
        orderStatus,
        record,
        request,
      });
      if (updated) {
        await freeMarker(updated);
        return toCompletionDto(updated, workItemId);
      }
    }
    throw changedMeanwhile(toCompletionDto, order, workItemId);
  }

  async function findOrder(executionId) {
    const order = await orderRepository.findByExecutionId(executionId);
    if (!order) {
      throw new AppError(
        'Execution not found.',
        404,
        null,
        ProgressApiErrorCode.EXECUTION_NOT_FOUND,
      );
    }
    const { id: workItemId } = order.workItems.find(
      ({ execution }) => execution?.id === executionId,
    );
    return { order, workItemId };
  }

  /**
   * Corrects the recorded times or resources of a completed pizza, keeping the old values.
   * @param {{executionId: string, revision: number, reason: string, assembly?: object,
   *   cooking?: object, userId: string, idempotencyKey: string}} input - `revision` is the one
   *   the user has seen; another one is refused, so nobody corrects over newer values.
   * @returns {Promise<object>} See toExecutionHistoryDto.
   * @throws {AppError} 404, 409 or 422.
   */
  async function correctExecution({
    executionId,
    revision,
    reason,
    assembly = {},
    cooking = {},
    userId,
    idempotencyKey,
  }) {
    const requestHash = hashCommand({
      operation: 'correctExecution',
      executionId,
      revision,
      reason,
      assembly: asJson(assembly),
      cooking: asJson(cooking),
    });
    const request = { key: idempotencyKey, requestHash };

    let { order, workItemId } = await findOrder(executionId);
    if (isRetry(order, workItemId, { userId, request })) {
      return toExecutionHistoryDto(order, workItemId);
    }
    const { execution, enqueuedAt } = workItemOf(order, workItemId);
    if ((execution.corrections ?? []).length !== revision) {
      throw changedMeanwhile(toExecutionHistoryDto, order, workItemId);
    }

    const [assemblyPlan, cookingPlan] = await Promise.all([
      planRepository.findPlanByVersion(execution.planVersion),
      execution.cooking ? planRepository.findPlanByVersion(execution.cooking.planVersion) : null,
    ]);
    const decision = decide(toExecutionHistoryDto, order, workItemId, () =>
      decideCorrection({
        execution: { ...execution, workItemId },
        enqueuedAt,
        assemblyPlan,
        cookingPlan,
        corrections: { assembly, cooking },
        reason,
      }),
    );
    const updated = await orderRepository.storeCorrection({
      workItemId,
      executionId,
      revision,
      values: decision.values,
      correction: {
        correctedAt: clock.now(),
        correctedBy: userId,
        reason: decision.reason,
        changes: decision.changes,
        request,
      },
    });
    if (updated) return toExecutionHistoryDto(updated, workItemId);

    ({ order } = await findOrder(executionId));
    if (isRetry(order, workItemId, { userId, request })) {
      return toExecutionHistoryDto(order, workItemId);
    }
    throw changedMeanwhile(toExecutionHistoryDto, order, workItemId);
  }

  /**
   * History of the started pizzas, the most recent start first. Read only.
   * @param {{from?: Date, to?: Date, orderId?: string, resourceId?: string, status?: string,
   *   page: number, pageSize: number}} filters - The period is [from, to) over the start.
   */
  async function searchExecutions({ page, pageSize, ...filters }) {
    const { total, rows } = await orderRepository.searchExecutions({
      ...filters,
      skip: (page - 1) * pageSize,
      limit: pageSize,
    });
    return {
      items: rows.map(({ order, workItemId }) => toExecutionHistoryDto(order, workItemId)),
      page,
      pageSize,
      total,
    };
  }

  /** @throws {AppError} 404 EXECUTION_NOT_FOUND. */
  async function findExecution(executionId) {
    const { order, workItemId } = await findOrder(executionId);
    return toExecutionHistoryDto(order, workItemId);
  }

  return { completePizza, correctExecution, searchExecutions, findExecution };
}
