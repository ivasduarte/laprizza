import { AppError } from '../app-error.js';
import { DomainError } from '../../domain/domain-error.js';
import {
  PlanErrorCode,
  PlanStatus,
  assertCanActivate,
  assertCanSave,
  isExpired,
} from '../../domain/preparation-plan/preparation-plan.domain.js';
import * as defaultControlRepository from '../../infrastructure/preparation-plan/active-plan-control.repository.js';
import * as defaultPlanRepository from '../../infrastructure/preparation-plan/preparation-plan.repository.js';
import {
  RequestOperation,
  isDuplicateRequestKey,
} from '../../infrastructure/preparation-plan/preparation-plan.repository.js';
import { hashCommand } from '../orders/order.service.js';

export const PlanApiErrorCode = Object.freeze({
  PLAN_NOT_FOUND: 'PLAN_NOT_FOUND',
  ACTIVE_PLAN_CHANGED: 'ACTIVE_PLAN_CHANGED',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  IDEMPOTENCY_KEY_REUSED: 'IDEMPOTENCY_KEY_REUSED',
});

export const MAX_ACTIVATION_REASON_LENGTH = 500;

/** HTTP status of each domain rule. */
const DOMAIN_ERROR_STATUS = Object.freeze({
  [PlanErrorCode.INVALID_PLAN_TRANSITION]: 409,
  [PlanErrorCode.STALE_PLAN]: 409,
  [PlanErrorCode.SIMULATED_PLAN]: 422,
  [PlanErrorCode.PLAN_INFEASIBLE]: 422,
});

const notFound = () =>
  new AppError('Preparation plan not found.', 404, null, PlanApiErrorCode.PLAN_NOT_FOUND);

const activePlanChanged = () =>
  new AppError(
    'The Active plan changed since it was reviewed. Review the current plan and try again.',
    409,
    null,
    PlanApiErrorCode.ACTIVE_PLAN_CHANGED,
  );

const invalid = (field, message) =>
  new AppError('Validation failed.', 400, [{ field, message }], PlanApiErrorCode.VALIDATION_ERROR);

const keyReused = () =>
  new AppError(
    'This Idempotency-Key was already used for a different request.',
    409,
    null,
    PlanApiErrorCode.IDEMPOTENCY_KEY_REUSED,
  );

/** A key can only be used again by the same user and for the same request. */
export function assertSameRequest(stored, userId, requestHash) {
  if (stored.userId !== String(userId) || stored.requestHash !== requestHash) throw keyReused();
}

function check(assertion) {
  try {
    assertion();
  } catch (err) {
    if (err instanceof DomainError && DOMAIN_ERROR_STATUS[err.code]) {
      throw new AppError(err.message, DOMAIN_ERROR_STATUS[err.code], null, err.code);
    }
    throw err;
  }
}

/**
 * The plan with its validity: 'validUntil' always equals 'planOrigin', and 'expired' uses the backend clock.
 */
export function withValidity(plan, now) {
  return { ...plan, validUntil: plan.planOrigin, expired: isExpired(plan, now) };
}

export function createPreparationPlanService({
  planRepository = defaultPlanRepository,
  controlRepository = defaultControlRepository,
  activationChecks = async () => {},
  clock = { now: () => new Date() },
  logger = console,
} = {}) {
  async function loadPlan(planId) {
    const plan = await planRepository.findPlanById(planId);
    if (!plan) throw notFound();
    return plan;
  }

  async function getPlan(planId) {
    return withValidity(await loadPlan(planId), clock.now());
  }

  async function listPlans({ status, expired } = {}) {
    const now = clock.now();
    const plans = await planRepository.listPlans({ status, expired, now });
    return plans.map((plan) => withValidity(plan, now));
  }

  async function getActivePlanId() {
    return (await controlRepository.findControl()).activePlanId;
  }

  /** The result of an earlier request with the same key, or null when the key is new. */
  async function previousResult(operation, key, userId, requestHash) {
    if (!key) return null;
    const plan = await planRepository.findPlanByRequest(operation, key);
    if (!plan) return null;
    assertSameRequest(plan[operation], userId, requestHash);
    return withValidity(plan, clock.now());
  }

  const mayBeConcurrentRetry = (err) =>
    (err instanceof AppError &&
      err.status === 409 &&
      err.code !== PlanApiErrorCode.IDEMPOTENCY_KEY_REUSED) ||
    isDuplicateRequestKey(err);

  async function saveOnce({ planId, userId, request }) {
    const plan = await loadPlan(planId);
    const now = clock.now();
    check(() => assertCanSave(plan, now));

    const saved = await planRepository.savePlan({
      planId: plan.id,
      savedBy: userId,
      at: now,
      request,
    });
    if (saved) return withValidity(saved, now);

    const current = await loadPlan(planId);
    check(() => assertCanSave(current, clock.now()));
    throw new AppError(
      'The plan changed while it was being saved.',
      409,
      null,
      PlanErrorCode.INVALID_PLAN_TRANSITION,
    );
  }

  async function savePlan({ planId, userId, idempotencyKey = null }) {
    const requestHash = hashCommand({ operation: 'save', planId: String(planId) });
    const replay = () => previousResult(RequestOperation.SAVE, idempotencyKey, userId, requestHash);
    const earlier = await replay();
    if (earlier) return earlier;

    const request = idempotencyKey ? { key: idempotencyKey, requestHash } : null;
    try {
      return await saveOnce({ planId, userId, request });
    } catch (err) {
      // A request with the same key may have saved the plan at the same time.
      const winner = idempotencyKey && mayBeConcurrentRetry(err) ? await replay() : null;
      if (winner) return winner;
      throw err;
    }
  }

  /** Best effort: a failure is logged and corrected. */
  async function follow(description, update) {
    try {
      return await update();
    } catch (err) {
      logger.error(`Preparation plan activation: could not ${description}.`, err);
      return null;
    }
  }

  async function supersede(planId, { from, supersededBy, at, replacedByPlanId }) {
    const change = { planId, supersededBy, at, replacedByPlanId };
    return (
      (await planRepository.markSuperseded({ ...change, from })) ??
      (from === PlanStatus.ACTIVE
        ? planRepository.markSuperseded({ ...change, from: PlanStatus.SAVED })
        : null)
    );
  }

  async function supersedeOtherSavedPlans({ activePlanId, supersededBy, at }) {
    const saved = await planRepository.listPlans({ status: PlanStatus.SAVED });
    for (const plan of saved) {
      if (plan.id === activePlanId || !(plan.savedAt <= at)) continue;
      await follow(`supersede the saved plan ${plan.id}`, () =>
        supersede(plan.id, {
          from: PlanStatus.SAVED,
          supersededBy,
          at,
          replacedByPlanId: activePlanId,
        }),
      );
    }
  }

  /**
   * After the control document changed: the stored states follow it. Failures are only logged
   * (see follow).
   */
  async function completeActivation({ plan, previousPlanId, userId, at, reason, request }) {
    const activated = await follow(`mark the plan ${plan.id} as ACTIVE`, () =>
      planRepository.markActive({ planId: plan.id, activatedBy: userId, at, reason, request }),
    );
    if (previousPlanId) {
      await follow(`supersede the plan ${previousPlanId}`, () =>
        supersede(previousPlanId, {
          from: PlanStatus.ACTIVE,
          supersededBy: userId,
          at,
          replacedByPlanId: plan.id,
        }),
      );
    }
    await follow('supersede the other saved plans', () =>
      supersedeOtherSavedPlans({ activePlanId: plan.id, supersededBy: userId, at }),
    );

    return withValidity(
      activated ?? {
        ...plan,
        status: PlanStatus.ACTIVE,
        activatedAt: at,
        activatedBy: userId,
        activationReason: reason,
        ...(request ? { activationRequest: { ...request, userId: String(userId) } } : {}),
      },
      clock.now(),
    );
  }

  /**
   * SAVED to ACTIVE (a separate Manager confirmation). `expectedActivePlanId` is the Active plan
   * the Manager reviewed (null when the kitchen has none); if it changed, nothing is activated.
   * With an Idempotency-Key, a retry of the same request returns the activated plan, also when
   * the first request stopped right after the control document changed.
   */
  async function activatePlan({
    planId,
    expectedActivePlanId,
    reason,
    userId,
    idempotencyKey = null,
  }) {
    if (expectedActivePlanId === undefined) {
      throw invalid('expectedActivePlanId', 'expectedActivePlanId is required (it can be null).');
    }
    const trimmedReason = typeof reason === 'string' ? reason.trim() : '';
    if (!trimmedReason || trimmedReason.length > MAX_ACTIVATION_REASON_LENGTH) {
      throw invalid(
        'reason',
        `reason is required, with at most ${MAX_ACTIVATION_REASON_LENGTH} characters.`,
      );
    }
    const requestHash = hashCommand({
      operation: 'activate',
      planId: String(planId),
      expectedActivePlanId: expectedActivePlanId ?? null,
      reason: trimmedReason,
    });
    const request = idempotencyKey ? { key: idempotencyKey, requestHash } : null;

    /** The result of an earlier activation with the same key, or null. */
    const replay = async () => {
      const earlier = await previousResult(
        RequestOperation.ACTIVATE,
        idempotencyKey,
        userId,
        requestHash,
      );
      if (earlier || !idempotencyKey) return earlier;
      const control = await controlRepository.findControl();
      if (control.activationRequest?.key !== idempotencyKey) return null;
      // The first request changed the control document but stopped before the plans followed.
      assertSameRequest(control.activationRequest, userId, requestHash);
      return completeActivation({
        plan: await loadPlan(control.activePlanId),
        previousPlanId: control.previousPlanId,
        userId,
        at: control.activatedAt,
        reason: trimmedReason,
        request,
      });
    };

    const earlier = await replay();
    if (earlier) return earlier;
    try {
      return await activateOnce({ planId, expectedActivePlanId, userId, trimmedReason, request });
    } catch (err) {
      // A request with the same key may have activated the plan at the same time.
      const winner = idempotencyKey && mayBeConcurrentRetry(err) ? await replay() : null;
      if (winner) return winner;
      throw err;
    }
  }

  async function activateOnce({ planId, expectedActivePlanId, userId, trimmedReason, request }) {
    const control = await controlRepository.findControl();
    const plan = await loadPlan(planId);
    const now = clock.now();
    check(() => assertCanActivate(plan, now));

    const activePlanId = control.activePlanId;
    if (activePlanId !== (expectedActivePlanId ?? null)) throw activePlanChanged();
    const activePlan = activePlanId ? await planRepository.findPlanById(activePlanId) : null;
    await activationChecks({ plan, activePlan, now });

    const replaced = await controlRepository.replaceActivePlan({
      expectedActivePlanId: activePlanId,
      planId: plan.id,
      activatedBy: userId,
      at: now,
      request,
    });
    if (!replaced) throw activePlanChanged();

    return completeActivation({
      plan,
      previousPlanId: activePlanId,
      userId,
      at: now,
      reason: trimmedReason,
      request,
    });
  }

  async function reconcileWithControl() {
    const control = await controlRepository.findControl();
    const summary = { activated: 0, superseded: 0 };
    if (!control.activePlanId) return summary;

    const active = await planRepository.findPlanById(control.activePlanId);
    if (!active) {
      logger.error(`Preparation plans: the ACTIVE plan ${control.activePlanId} does not exist.`);
      return summary;
    }
    // The key of the activation stays with the plan, so a later retry still finds the result.
    const request = control.activationRequest
      ? { key: control.activationRequest.key, requestHash: control.activationRequest.requestHash }
      : null;
    const by = { activatedBy: control.activatedBy, at: control.activatedAt, request };
    if (active.status === PlanStatus.SAVED) {
      const marked = await planRepository.markActive({ planId: active.id, ...by });
      if (marked) summary.activated += 1;
    } else if (active.status !== PlanStatus.ACTIVE) {
      logger.error(
        `Preparation plans: the ACTIVE plan ${active.id} is stored as ${active.status}.`,
      );
    }

    const replacement = {
      supersededBy: control.activatedBy,
      at: control.activatedAt,
      replacedByPlanId: active.id,
    };
    for (const plan of await planRepository.listPlans({ status: PlanStatus.ACTIVE })) {
      if (plan.id === active.id) continue;
      if (await supersede(plan.id, { ...replacement, from: PlanStatus.ACTIVE })) {
        summary.superseded += 1;
      }
    }
    for (const plan of await planRepository.listPlans({ status: PlanStatus.SAVED })) {
      if (plan.id === active.id || !(plan.savedAt <= control.activatedAt)) continue;
      if (await supersede(plan.id, { ...replacement, from: PlanStatus.SAVED })) {
        summary.superseded += 1;
      }
    }
    if (summary.activated || summary.superseded) {
      logger.warn(
        `Preparation plans: states corrected from the control document (${summary.activated} activated, ${summary.superseded} superseded).`,
      );
    }
    return summary;
  }

  return { getPlan, listPlans, getActivePlanId, savePlan, activatePlan, reconcileWithControl };
}
