import { AppError } from '../app-error.js';
import { hashCommand } from '../orders/order.service.js';
import {
  DEFAULT_COMPUTATION_BUDGET_SECONDS,
  DEFAULT_REVIEW_SECONDS,
  GenerationMode,
  planOriginFor,
} from '../../domain/preparation-plan/preparation-plan.domain.js';
import * as defaultPlanRepository from '../../infrastructure/preparation-plan/preparation-plan.repository.js';
import {
  RequestOperation,
  isDuplicateRequestKey,
} from '../../infrastructure/preparation-plan/preparation-plan.repository.js';
import { assertSameRequest, withValidity } from './preparation-plan.service.js';

/** The horizon ends this long after planOrigin. */
export const DEFAULT_HORIZON_SECONDS = 1800; // 30 minutes converted to seconds

export const DEFAULT_ALGORITHM = Object.freeze({
  name: 'baseline',
  parameters: Object.freeze({}),
});

/** The plan must have each pizza that was sent, once. Otherwise an order could be lost. */
function assertSamePizzas(input, result) {
  const sent = input.snapshot.queue.pizzas.map((pizza) => pizza.id).sort();
  const isComplete = (ids) =>
    ids.length === sent.length && [...ids].sort().every((id, index) => id === sent[index]);
  const planned = (result.activities ?? []).map((activity) => activity.pizzaId);

  if (!isComplete(result.dispatchSequence ?? []) || !isComplete(planned)) {
    throw new AppError(
      'The AI service is not available.',
      503,
      { reason: 'invalid_ai_response' },
      'AI_SERVICE_UNAVAILABLE',
    );
  }
}

/** Marks the order that finish after the horizon. They stay in the plan. */
function markHorizon(result, horizonSeconds) {
  return {
    ...result,
    tables: (result.tables ?? []).map((table) => ({
      ...table,
      finishesAfterHorizon: table.lastReadyOffset > horizonSeconds,
    })),
  };
}

/**
 * Generates preparation plans: the AI service calculates, and the result is stored as
 * PROPOSED, together with the input it used. It never changes orders stock or ACTIVE plan.
 *
 * The plan starts after the time reserved for the calculation and for the Manager's review,
 * so it never schedules work in the past.
 */
export function createPlanGenerationService({
  schedulePlanningService,
  planRepository = defaultPlanRepository,
  computationBudgetSeconds = DEFAULT_COMPUTATION_BUDGET_SECONDS,
  reviewSeconds = DEFAULT_REVIEW_SECONDS,
  defaultHorizonSeconds = DEFAULT_HORIZON_SECONDS,
  clock = { now: () => new Date() },
}) {
  /**
   * @param {{generationMode: 'AUTOMATIC'|'MANUAL', algorithm?: object, userId?: string|null,
   *          correlationId?: string|null, signal?: AbortSignal}} params
   *          - When 'signal' is aborted, the calculation stops and nothing is stored.  
   */
  async function generatePlan({
    generationMode,
    algorithm = DEFAULT_ALGORITHM,
    horizonSeconds = defaultHorizonSeconds,
    userId = null,
    correlationId = null,
    request = null,
    signal,
  }) {
    const { snapshotAt, planOrigin, input, result } = await schedulePlanningService.calculatePlan({
      algorithm,
      planOriginFor: (at) => planOriginFor(at, { computationBudgetSeconds, reviewSeconds }),
      signal,
    });
    assertSamePizzas(input, result);
    signal?.throwIfAborted();

    const { meta, kitchenConfiguration } = input.snapshot;
    return planRepository.createPlan({
      generationMode,
      simulated: false,
      feasible: result.diagnostics?.feasible === true,
      snapshotAt,
      planOrigin,
      computationBudgetSeconds,
      horizonSeconds,
      algorithm: input.request.algorithm,
      inputVersions: {
        snapshotId: meta.snapshotId,
        kitchenConfigurationId: kitchenConfiguration.id,
        resourceConfigVersion: kitchenConfiguration.resourceConfigVersion,
        ruleVersion: kitchenConfiguration.activeRuleVersion?.version ?? null,
      },
      input,
      result: markHorizon(result, horizonSeconds),
      correlationId,
      generatedBy: userId,
      request,
    });
  }

  async function generateManualPlan({
    algorithm = DEFAULT_ALGORITHM,
    horizonSeconds = defaultHorizonSeconds,
    userId,
    idempotencyKey,
    correlationId = null,
  }) {
    const requestHash = hashCommand({ operation: 'generate', algorithm, horizonSeconds });

    async function replay() {
      const plan = await planRepository.findPlanByRequest(
        RequestOperation.GENERATE,
        idempotencyKey,
      );
      if (!plan) return null;
      assertSameRequest(plan.generationRequest, userId, requestHash);
      return { plan: withValidity(plan, clock.now()), created: false };
    }

    const earlier = await replay();
    if (earlier) return earlier;
    try {
      const plan = await generatePlan({
        generationMode: GenerationMode.MANUAL,
        algorithm,
        horizonSeconds,
        userId,
        correlationId,
        request: { key: idempotencyKey, requestHash },
      });
      return { plan: withValidity(plan, clock.now()), created: true };
    } catch (err) {
      // A request with the same key may have stored its plan during this calculation.
      const winner = isDuplicateRequestKey(err, RequestOperation.GENERATE) ? await replay() : null;
      if (winner) return winner;
      throw err;
    }
  }

  return { generatePlan, generateManualPlan };
}
