import { isDeepStrictEqual } from 'node:util';
import { AppError } from '../app-error.js';
import { hashCommand } from '../orders/order.service.js';
import {
  DEFAULT_COMPUTATION_BUDGET_SECONDS,
  DEFAULT_REVIEW_SECONDS,
  GenerationMode,
  planOriginFor,
} from '../../domain/preparation-plan/preparation-plan.domain.js';
import * as defaultControlRepository from '../../infrastructure/preparation-plan/active-plan-control.repository.js';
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

/**
 * The plan must have each pizza that was sent, once. Otherwise an order could be lost.
 * AI08: a pizza that no resource can ever take is not planned but reported as blocked work
 * (diagnostics.blocked, feasible false); it still counts as returned, exactly once.
 */
function assertSamePizzas(input, result) {
  const sent = input.snapshot.queue.pizzas.map((pizza) => pizza.id).sort();
  const isComplete = (ids) =>
    ids.length === sent.length && [...ids].sort().every((id, index) => id === sent[index]);
  const blocked = (result.diagnostics?.blocked ?? []).map((entry) => entry.pizzaId);
  const planned = (result.activities ?? []).map((activity) => activity.pizzaId);

  if (
    !isComplete([...(result.dispatchSequence ?? []), ...blocked]) ||
    !isComplete([...planned, ...blocked])
  ) {
    throw new AppError(
      'The AI service is not available.',
      503,
      { reason: 'invalid_ai_response' },
      'AI_SERVICE_UNAVAILABLE',
    );
  }
}

/** Reasons of a replan. */
export const ReplanReason = Object.freeze({
  NEW_WORK: 'NEW_WORK',
  RESOURCE_AVAILABILITY: 'RESOURCE_AVAILABILITY',
  RULE_CHANGE: 'RULE_CHANGE',
  SPECIAL_PIZZA: 'SPECIAL_PIZZA',
  MANUAL: 'MANUAL',
});

/** The parts of the kitchen configuration whose change makes the replan a disruption. */
const resourceData = (kitchen) =>
  JSON.parse(
    JSON.stringify([
      kitchen?.resourceConfigVersion ?? null,
      kitchen?.operationalResources ?? null,
      kitchen?.resourceAvailabilityOverrides ?? null,
    ]),
  );

/**
 * The reason of a replan: a change of the timing rules or of the resources
 * and their availability since the previous plan wins over the reason asked for, because the
 * AI service treats delays caused by disruptions differently from delays caused by new orders.
 */
export function replanReason(previousKitchen, kitchen, requested) {
  if (!previousKitchen) return requested; // nothing to compare with: no change is claimed
  if (
    (previousKitchen?.activeRuleVersion?.version ?? null) !==
    (kitchen?.activeRuleVersion?.version ?? null)
  ) {
    return ReplanReason.RULE_CHANGE;
  }
  if (!isDeepStrictEqual(resourceData(previousKitchen), resourceData(kitchen))) {
    return ReplanReason.RESOURCE_AVAILABILITY;
  }
  return requested;
}

/** The ACTIVE plan as the previous plan (its own offsets and origin). */
export function previousPlanOf(plan) {
  return {
    planId: String(plan.id),
    planOrigin: new Date(plan.planOrigin).toISOString(),
    dispatchSequence: plan.result?.dispatchSequence ?? [],
    activities: plan.result?.activities ?? [],
  };
}

/** Versions of the data a plan was calculated with. */
function inputVersionsOf({ meta, kitchenConfiguration }) {
  return {
    snapshotId: meta.snapshotId,
    kitchenConfigurationId: kitchenConfiguration.id,
    resourceConfigVersion: kitchenConfiguration.resourceConfigVersion,
    ruleVersion: kitchenConfiguration.activeRuleVersion?.version ?? null,
    layoutVersion: kitchenConfiguration.layoutVersion ?? null,
    assemblyLineVersion: kitchenConfiguration.assemblyLineVersion ?? null,
  };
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
  controlRepository = defaultControlRepository,
  computationBudgetSeconds = DEFAULT_COMPUTATION_BUDGET_SECONDS,
  reviewSeconds = DEFAULT_REVIEW_SECONDS,
  defaultHorizonSeconds = DEFAULT_HORIZON_SECONDS,
  clock = { now: () => new Date() },
}) {
  /**
   * AI08: the plan the AI service calculates now. When the kitchen has an ACTIVE plan, it is sent
   * as the previous plan (request.replan), so the AI service protects the orders it accepted and
   * compares the new plan with it; the reason is the one given unless the kitchen changed
   * (see replanReason/3). Returns the ACTIVE plan too (null when there is none).
   */
  async function calculate({ algorithm, signal, reason, simulatedPizzas = [] }) {
    const { activePlanId } = await controlRepository.findControl();
    const activePlan = activePlanId ? await planRepository.findPlanById(activePlanId) : null;
    const replanFor = (kitchenConfiguration) =>
      activePlan
        ? {
            reason: replanReason(
              activePlan.input?.snapshot?.kitchenConfiguration,
              kitchenConfiguration,
              reason,
            ),
            previousPlan: previousPlanOf(activePlan),
          }
        : null;

    const calculated = await schedulePlanningService.calculatePlan({
      algorithm,
      planOriginFor: (at) => planOriginFor(at, { computationBudgetSeconds, reviewSeconds }),
      signal,
      replanFor,
      ...(simulatedPizzas.length > 0 ? { simulatedPizzas } : {}),
    });
    assertSamePizzas(calculated.input, calculated.result);
    signal?.throwIfAborted();
    return { activePlan, ...calculated };
  }

  /**
   * @param {{generationMode: 'AUTOMATIC'|'MANUAL', algorithm?: object, userId?: string|null,
   *          correlationId?: string|null, signal?: AbortSignal, replanReason?: string}} params
   *          - When 'signal' is aborted, the calculation stops and nothing is stored.
   *          - AI08: the ACTIVE plan is the previous plan (see calculate). The reason is
   *            replanReason, or NEW_WORK for an automatic generation and MANUAL otherwise.
   */
  async function generatePlan({
    generationMode,
    algorithm = DEFAULT_ALGORITHM,
    horizonSeconds = defaultHorizonSeconds,
    userId = null,
    correlationId = null,
    request = null,
    signal,
    replanReason: requestedReason = null,
  }) {
    const defaultReason =
      generationMode === GenerationMode.AUTOMATIC ? ReplanReason.NEW_WORK : ReplanReason.MANUAL;
    const { snapshotAt, planOrigin, input, result } = await calculate({
      algorithm,
      signal,
      reason: requestedReason ?? defaultReason,
    });
    return planRepository.createPlan({
      generationMode,
      simulated: false,
      feasible: result.diagnostics?.feasible === true,
      snapshotAt,
      planOrigin,
      computationBudgetSeconds,
      horizonSeconds,
      algorithm: input.request.algorithm,
      inputVersions: inputVersionsOf(input.snapshot),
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

  /**
   * AI08 / VIS10: the plan the kitchen would have with simulated pizzas (a special pizza). The
   * ACTIVE plan is the previous plan with the reason SPECIAL_PIZZA, so the accepted orders stay
   * protected and the comparison shows the effect. Nothing is stored and nothing changes: a
   * simulation never becomes a plan.
   * WEB11: the queue that was planned (groups and pizzas with their components, the simulated ones
   * included) is returned, because nothing else describes the simulated pizzas to the viewer.
   * @param {{simulatedPizzas: {id: string, groupId: string, item: object}[], algorithm?: object,
   *          horizonSeconds?: number, signal?: AbortSignal}} params
   */
  async function simulatePlan({
    simulatedPizzas,
    algorithm = DEFAULT_ALGORITHM,
    horizonSeconds = defaultHorizonSeconds,
    signal,
  }) {
    const { activePlan, snapshotAt, planOrigin, input, result } = await calculate({
      algorithm,
      signal,
      reason: ReplanReason.SPECIAL_PIZZA,
      simulatedPizzas,
    });
    return {
      simulated: true,
      feasible: result.diagnostics?.feasible === true,
      snapshotAt,
      planOrigin,
      computationBudgetSeconds,
      horizonSeconds,
      algorithm: input.request.algorithm,
      inputVersions: inputVersionsOf(input.snapshot),
      previousPlanId: activePlan ? String(activePlan.id) : null,
      queue: input.snapshot.queue,
      result: markHorizon(result, horizonSeconds),
    };
  }

  return { generatePlan, generateManualPlan, simulatePlan };
}
