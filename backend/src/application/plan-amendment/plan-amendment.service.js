import { randomUUID } from 'node:crypto';
import { AppError } from '../app-error.js';
import { DomainError } from '../../domain/domain-error.js';
import { collectSingleAvailabilityOverrideViolations } from '../../domain/kitchen-configuration/kitchen-configuration.domain.js';
import { OrderStatus, WorkItemStatus } from '../../domain/orders/order.domain.js';
import {
  AmendmentErrorCode,
  AmendmentStatus,
  compareAvailability,
  comparePlans,
  comparisonWarnings,
  findStartedWorkOnChangedResources,
  orderIdsOf,
  plansToSupersede,
  startedWorkWarnings,
  withAvailabilityChanges,
} from '../../domain/plan-amendment/plan-amendment.domain.js';
import {
  PlanErrorCode,
  PlanStatus,
  assertCanSave,
  isExpired,
} from '../../domain/preparation-plan/preparation-plan.domain.js';
import { invalidate } from '../../infrastructure/cache/cache.js';
import * as defaultKitchenRepository from '../../infrastructure/kitchen-configuration/kitchen-configuration.repository.js';
import * as defaultOrderRepository from '../../infrastructure/orders/order.repository.js';
import * as defaultAmendmentRepository from '../../infrastructure/plan-amendment/plan-amendment.repository.js';
import {
  AmendmentRequest,
  isDuplicateAmendmentKey,
} from '../../infrastructure/plan-amendment/plan-amendment.repository.js';
import * as defaultControlRepository from '../../infrastructure/preparation-plan/active-plan-control.repository.js';
import * as defaultPlanRepository from '../../infrastructure/preparation-plan/preparation-plan.repository.js';
import {
  RequestOperation,
  isDuplicateRequestKey,
} from '../../infrastructure/preparation-plan/preparation-plan.repository.js';
import { hashCommand } from '../orders/order.service.js';
import { noExecutionData } from '../planning/schedule-planning.service.js';
import {
  PlanApiErrorCode,
  assertSameRequest,
} from '../preparation-plan/preparation-plan.service.js';

export const MAX_AMENDMENT_REASON_LENGTH = 500;
export const MAX_AVAILABILITY_CHANGES = 20;

/** HTTP status of the BCK14 plan rules checked before a confirmation. */
const PLAN_RULE_STATUS = Object.freeze({
  [PlanErrorCode.INVALID_PLAN_TRANSITION]: 409,
  [PlanErrorCode.STALE_PLAN]: 409,
  [PlanErrorCode.SIMULATED_PLAN]: 422,
  [PlanErrorCode.PLAN_INFEASIBLE]: 422,
});

const notFound = () =>
  new AppError('Plan amendment not found.', 404, null, AmendmentErrorCode.AMENDMENT_NOT_FOUND);

const activePlanChanged = () =>
  new AppError(
    'The Active plan changed since the amendment was reviewed. Review the current plan and try again.',
    409,
    null,
    PlanApiErrorCode.ACTIVE_PLAN_CHANGED,
  );

const kitchenChanged = () =>
  new AppError(
    'The kitchen configuration changed since the amendment was calculated; create a new amendment.',
    409,
    { reason: 'kitchen_changed' },
    AmendmentErrorCode.AMENDMENT_STALE,
  );

const noKitchen = () =>
  new AppError(
    'There is no active kitchen configuration to plan with.',
    409,
    null,
    'KITCHEN_CONFIGURATION_NOT_ACTIVE',
  );

const invalidChanges = (details) =>
  new AppError('Validation failed.', 400, details, PlanApiErrorCode.VALIDATION_ERROR);

const keyInUse = () =>
  new AppError(
    'A request with this Idempotency-Key is still being processed; retry later.',
    409,
    null,
    'IDEMPOTENCY_KEY_IN_PROGRESS',
  );

function checkPlanRule(assertion) {
  try {
    assertion();
  } catch (err) {
    if (err instanceof DomainError && PLAN_RULE_STATUS[err.code]) {
      throw new AppError(err.message, PLAN_RULE_STATUS[err.code], null, err.code);
    }
    throw err;
  }
}

/** Same rule as BCK13: an unavailable resource without a capacity has 0 usable slots. */
function toOverrideEntry(change, { id, reason, userId, at, correlationId }) {
  const capacity =
    change.effectiveCapacity !== undefined && change.effectiveCapacity !== null
      ? { effectiveCapacity: change.effectiveCapacity }
      : change.available === false
        ? { effectiveCapacity: 0 }
        : {};
  return {
    id,
    resourceId: change.resourceId,
    available: Boolean(change.available),
    ...capacity,
    reason: change.reason ?? reason,
    ...(change.effectiveAt ? { effectiveAt: change.effectiveAt } : {}),
    ...(change.startAt ? { startAt: change.startAt } : {}),
    ...(change.endAt ? { endAt: change.endAt } : {}),
    recordedBy: String(userId),
    recordedAt: at.toISOString(),
    ...(correlationId ? { correlationId } : {}),
  };
}

/** Validates the new entries as BCK13 does, plus: a blocking interval must still matter. */
function changeViolations(entries, kitchenDocument, now) {
  const content = kitchenDocument.content ?? {};
  const seenIds = new Set((content.resourceAvailabilityOverrides ?? []).map((o) => o.id));
  return entries.flatMap((entry, index) => {
    const path = `/availabilityChanges/${index}`;
    const violations = collectSingleAvailabilityOverrideViolations(
      entry,
      content.operationalResources ?? [],
      path,
      seenIds,
    );
    seenIds.add(entry.id);
    if (entry.endAt && Date.parse(entry.endAt) <= now.getTime()) {
      violations.push(`${path}/endAt must be in the future`);
    }
    return violations;
  });
}

const statusMap = (states) =>
  new Map(
    states
      .filter((state) => state.orderStatus !== OrderStatus.CANCELLED)
      .map((state) => [state.id, state.status]),
  );

/**
 * Controlled plan adjustments (BCK15). An amendment:
 *  1. takes availability changes (none = plain regeneration); they act on unstarted activities
 *     only: in-progress work on a changed resource is never moved or restarted, it is reported;
 *  2. asks the AI service for a revised plan, calculated with those changes as if recorded;
 *  3. stores the revision as PROPOSED with the old/new values and the plans it would supersede;
 *  4. on explicit confirmation records the changes in the kitchen configuration and saves and
 *     activates the revision through the BCK14 lifecycle (its version checks included).
 * Completed and in-progress work is never replanned: it enters the revision as fixed work.
 *
 * @param {{
 *   generateRevision: (params: {kitchenDocument: object, algorithm: object,
 *     horizonSeconds: number, userId: string, correlationId: string,
 *     request: {key: string, requestHash: string}}) => Promise<object>,
 *   preparationPlanService: {savePlan: Function, activatePlan: Function},
 *   loadKitchenDocument: () => Promise<object|null>,
 *   listExecutions?: (workItemIds: string[]) => Promise<Map<string, object>>,
 * }} deps
 */
export function createPlanAmendmentService({
  generateRevision,
  preparationPlanService,
  loadKitchenDocument,
  listExecutions = noExecutionData,
  planRepository = defaultPlanRepository,
  controlRepository = defaultControlRepository,
  amendmentRepository = defaultAmendmentRepository,
  kitchenRepository = defaultKitchenRepository,
  orderRepository = defaultOrderRepository,
  invalidateCache = invalidate,
  clock = { now: () => new Date() },
  newOverrideId = () => `avail-${randomUUID()}`,
  logger = console,
}) {
  async function loadAmendment(amendmentId) {
    const amendment = await amendmentRepository.findAmendmentById(amendmentId);
    if (!amendment) throw notFound();
    return amendment;
  }

  async function workItemStatuses(plans) {
    const orderIds = [...new Set(plans.flatMap(orderIdsOf))];
    return statusMap(await orderRepository.listWorkItemStates(orderIds));
  }

  /** The plans activating the revision would supersede now (live, for PENDING amendments). */
  async function supersededIfConfirmedNow(revisionPlanId) {
    const { activePlanId } = await controlRepository.findControl();
    const [activePlan, savedPlans] = await Promise.all([
      activePlanId ? planRepository.findPlanById(activePlanId) : null,
      planRepository.listPlans({ status: PlanStatus.SAVED }),
    ]);
    return plansToSupersede({ activePlan, savedPlans, revisionPlanId, at: clock.now() });
  }

  async function toView(amendment) {
    const now = clock.now();
    const revision = await planRepository.findPlanById(amendment.revisionPlanId);
    const view = { ...amendment };
    for (const field of Object.values(AmendmentRequest)) delete view[field];

    view.revisionPlan = revision
      ? {
          id: revision.id,
          status: revision.status,
          feasible: revision.feasible,
          planOrigin: revision.planOrigin,
          validUntil: revision.planOrigin,
          expired: isExpired(revision, now),
        }
      : null;
    view.confirmable =
      amendment.status === AmendmentStatus.PENDING &&
      Boolean(revision) &&
      revision.status !== PlanStatus.SUPERSEDED &&
      revision.feasible === true &&
      !isExpired(revision, now);
    view.wouldSupersede =
      amendment.status === AmendmentStatus.PENDING
        ? await supersededIfConfirmedNow(amendment.revisionPlanId)
        : [];
    return view;
  }

  async function getAmendment(amendmentId) {
    return toView(await loadAmendment(amendmentId));
  }

  async function listAmendments({ status } = {}) {
    return amendmentRepository.listAmendments({ status });
  }

  /** The amendment created by an earlier request with the same key, or null. */
  async function previousAmendment(key, userId, requestHash) {
    const amendment = await amendmentRepository.findAmendmentByRequest(
      AmendmentRequest.CREATE,
      key,
    );
    if (!amendment) return null;
    assertSameRequest(amendment.creationRequest, userId, requestHash);
    return amendment;
  }

  async function createOnce({
    expectedActivePlanId,
    reason,
    horizonSeconds,
    algorithm,
    availabilityChanges,
    userId,
    correlationId,
    request,
  }) {
    const { activePlanId } = await controlRepository.findControl();
    if (activePlanId !== (expectedActivePlanId ?? null)) throw activePlanChanged();

    const kitchenDocument = await loadKitchenDocument();
    if (!kitchenDocument) throw noKitchen();

    const now = clock.now();
    const entries = availabilityChanges.map((change) =>
      toOverrideEntry(change, { id: newOverrideId(), reason, userId, at: now, correlationId }),
    );
    const violations = changeViolations(entries, kitchenDocument, now);
    if (violations.length > 0) throw invalidChanges(violations);

    const activePlan = activePlanId ? await planRepository.findPlanById(activePlanId) : null;
    const statusById = await workItemStatuses([activePlan]);
    const startedIds = [...statusById]
      .filter(([, status]) => status === WorkItemStatus.IN_PROGRESS)
      .map(([pizzaId]) => pizzaId);
    const executions = startedIds.length > 0 ? await listExecutions(startedIds) : new Map();
    const startedWork = findStartedWorkOnChangedResources(
      entries,
      activePlan,
      statusById,
      executions,
      now,
    );

    const revision = await generateRevision({
      kitchenDocument: withAvailabilityChanges(kitchenDocument, entries),
      algorithm,
      horizonSeconds,
      userId,
      correlationId,
      request,
    });

    const content = kitchenDocument.content ?? {};
    const comparison = comparePlans(
      activePlan,
      revision,
      statusById,
      compareAvailability(
        entries,
        content.operationalResources ?? [],
        content.resourceAvailabilityOverrides ?? [],
      ),
    );
    const savedPlans = await planRepository.listPlans({ status: PlanStatus.SAVED });
    return amendmentRepository.createAmendment({
      reason,
      requestedBy: userId,
      correlationId,
      baseActivePlanId: activePlanId,
      kitchenConfigurationId: String(kitchenDocument._id ?? kitchenDocument.id),
      kitchenVersion: Number.isInteger(kitchenDocument.__v) ? kitchenDocument.__v : null,
      horizonSeconds,
      algorithm: revision.algorithm ?? algorithm,
      availabilityChanges: entries,
      revisionPlanId: revision.id,
      comparison,
      supersedesAtPreview: plansToSupersede({
        activePlan,
        savedPlans,
        revisionPlanId: revision.id,
        at: clock.now(),
      }),
      warnings: [...startedWorkWarnings(startedWork), ...comparisonWarnings(comparison)],
      request,
    });
  }

  /**
   * Calculates a revised plan and stores the preview. Nothing changes in the kitchen, the orders
   * or the Active plan until the amendment is confirmed.
   */
  async function createAmendment({
    expectedActivePlanId,
    reason,
    horizonSeconds,
    algorithm,
    availabilityChanges = [],
    userId,
    idempotencyKey,
    correlationId = randomUUID(),
  }) {
    const trimmedReason = typeof reason === 'string' ? reason.trim() : '';
    if (!trimmedReason || trimmedReason.length > MAX_AMENDMENT_REASON_LENGTH) {
      throw invalidChanges([
        `reason is required, with at most ${MAX_AMENDMENT_REASON_LENGTH} characters.`,
      ]);
    }
    if (availabilityChanges.length > MAX_AVAILABILITY_CHANGES) {
      throw invalidChanges([`At most ${MAX_AVAILABILITY_CHANGES} availability changes.`]);
    }
    const requestHash = hashCommand({
      operation: 'amend',
      expectedActivePlanId: expectedActivePlanId ?? null,
      reason: trimmedReason,
      horizonSeconds,
      algorithm,
      availabilityChanges,
    });

    const earlier = await previousAmendment(idempotencyKey, userId, requestHash);
    if (earlier) return { amendment: await toView(earlier), created: false };

    try {
      const amendment = await createOnce({
        expectedActivePlanId,
        reason: trimmedReason,
        horizonSeconds,
        algorithm,
        availabilityChanges,
        userId,
        correlationId,
        request: { key: idempotencyKey, requestHash },
      });
      return { amendment: await toView(amendment), created: true };
    } catch (err) {
      // A request with the same key may have stored its amendment (or its plan) meanwhile.
      if (
        isDuplicateAmendmentKey(err, AmendmentRequest.CREATE) ||
        isDuplicateRequestKey(err, RequestOperation.GENERATE)
      ) {
        const winner = await previousAmendment(idempotencyKey, userId, requestHash);
        if (winner) return { amendment: await toView(winner), created: false };
        throw keyInUse();
      }
      throw err;
    }
  }

  /** Records the availability changes once; a retry finds them already recorded. */
  async function recordChanges(amendment) {
    const entries = amendment.availabilityChanges ?? [];
    if (entries.length === 0) return;

    const kitchenDocument = await loadKitchenDocument();
    const kitchenId = kitchenDocument ? String(kitchenDocument._id ?? kitchenDocument.id) : null;
    if (kitchenId !== amendment.kitchenConfigurationId) throw kitchenChanged();

    const recorded = new Set(
      (kitchenDocument.content?.resourceAvailabilityOverrides ?? []).map((o) => o.id),
    );
    if (entries.every((entry) => recorded.has(entry.id))) return;

    const updated = await kitchenRepository.appendAvailabilityOverrides(
      amendment.kitchenConfigurationId,
      amendment.kitchenVersion,
      entries,
    );
    if (!updated) throw kitchenChanged();
    await invalidateCache('ai-data');
    try {
      await amendmentRepository.markChangesRecorded({
        amendmentId: amendment.id,
        at: clock.now(),
      });
    } catch (err) {
      logger.error(`Plan amendment ${amendment.id}: could not note the recorded changes.`, err);
    }
  }

  /** Plans superseded by the activation of the revision (from the stored plan states). */
  async function supersededBy(revisionPlanId) {
    const superseded = await planRepository.listPlans({ status: PlanStatus.SUPERSEDED });
    return superseded
      .filter((plan) => plan.replacedByPlanId === revisionPlanId)
      .map((plan) => plan.id);
  }

  /**
   * Refuses a revision whose waiting pizzas started after the preview, before the changes are
   * recorded. A start made after this check is still caught by the BCK14 activation checks.
   */
  async function assertStillWaiting(revision) {
    const statusById = await workItemStatuses([revision]);
    const started = (revision.input?.snapshot?.queue?.pizzas ?? [])
      .filter(({ status }) => (status ?? WorkItemStatus.QUEUED) === WorkItemStatus.QUEUED)
      .map(({ id }) => id)
      .filter((id) => statusById.has(id) && statusById.get(id) !== WorkItemStatus.QUEUED);
    if (started.length > 0) {
      throw new AppError(
        'Some pizzas started since the amendment was calculated; create a new amendment.',
        409,
        { reason: 'pizzas_not_waiting', pizzaIds: started },
        AmendmentErrorCode.AMENDMENT_STALE,
      );
    }
  }

  /** Checks of the revision made before anything is recorded. */
  function precheck(amendment, revision, alreadyActivated) {
    if (!revision) {
      throw new AppError(
        'The revised plan no longer exists; create a new amendment.',
        409,
        { reason: 'revision_missing' },
        AmendmentErrorCode.AMENDMENT_STALE,
      );
    }
    if (alreadyActivated) return;
    if (revision.status === PlanStatus.PROPOSED) {
      checkPlanRule(() => assertCanSave(revision, clock.now()));
    } else if (revision.status !== PlanStatus.SAVED) {
      throw new AppError(
        `The revised plan is ${revision.status} and cannot be activated.`,
        409,
        null,
        PlanErrorCode.INVALID_PLAN_TRANSITION,
      );
    }
  }

  /** Once the changes are recorded, a refusal says so: the Manager must create a new amendment. */
  const afterRecording = (err, amendment) => {
    if (!(err instanceof AppError) || (amendment.availabilityChanges ?? []).length === 0) {
      return err;
    }
    const details =
      err.details && typeof err.details === 'object' && !Array.isArray(err.details)
        ? err.details
        : err.details
          ? { errors: err.details }
          : {};
    return new AppError(err.message, err.status, { ...details, changesRecorded: true }, err.code);
  };

  /**
   * Explicit confirmation: records the changes, saves and activates the revision (superseding
   * the reviewed Active plan and the older saved plans) and stores who confirmed it.
   * `expectedActivePlanId` must be the Active plan the Manager reviewed in the preview.
   * A retry with the same Idempotency-Key returns the confirmed amendment.
   */
  async function confirmAmendment({ amendmentId, expectedActivePlanId, userId, idempotencyKey }) {
    if (expectedActivePlanId === undefined) {
      throw invalidChanges(['expectedActivePlanId is required (it can be null).']);
    }
    const requestHash = hashCommand({
      operation: 'confirm-amendment',
      amendmentId: String(amendmentId),
      expectedActivePlanId: expectedActivePlanId ?? null,
    });
    const request = { key: idempotencyKey, requestHash };

    const amendment = await loadAmendment(amendmentId);
    if (amendment.status === AmendmentStatus.CONFIRMED) {
      if (amendment.confirmationRequest?.key !== idempotencyKey) {
        throw new AppError(
          'The amendment was already confirmed.',
          409,
          null,
          AmendmentErrorCode.AMENDMENT_ALREADY_CONFIRMED,
        );
      }
      assertSameRequest(amendment.confirmationRequest, userId, requestHash);
      return toView(amendment);
    }
    if ((expectedActivePlanId ?? null) !== amendment.baseActivePlanId) throw activePlanChanged();

    const control = await controlRepository.findControl();
    const alreadyActivated = control.activePlanId === amendment.revisionPlanId;
    if (!alreadyActivated && control.activePlanId !== amendment.baseActivePlanId) {
      throw activePlanChanged();
    }
    const revision = await planRepository.findPlanById(amendment.revisionPlanId);
    precheck(amendment, revision, alreadyActivated);

    if (!alreadyActivated) {
      if (!amendment.changesRecordedAt) await assertStillWaiting(revision);
      await recordChanges(amendment);
    }
    try {
      if (revision.status === PlanStatus.PROPOSED) {
        await preparationPlanService.savePlan({
          planId: revision.id,
          userId,
          idempotencyKey,
        });
      }
      await preparationPlanService.activatePlan({
        planId: revision.id,
        expectedActivePlanId: amendment.baseActivePlanId,
        reason: amendment.reason,
        userId,
        idempotencyKey,
      });
    } catch (err) {
      throw afterRecording(err, amendment);
    }

    let confirmed;
    try {
      confirmed = await amendmentRepository.markConfirmed({
        amendmentId: amendment.id,
        confirmedBy: userId,
        at: clock.now(),
        supersededPlanIds: await supersededBy(revision.id),
        request,
      });
    } catch (err) {
      if (!isDuplicateAmendmentKey(err, AmendmentRequest.CONFIRM)) throw err;
      throw new AppError(
        'This Idempotency-Key was already used for a different request.',
        409,
        null,
        PlanApiErrorCode.IDEMPOTENCY_KEY_REUSED,
      );
    }
    // Null when a retry with the same key confirmed it at the same time.
    return toView(confirmed ?? (await loadAmendment(amendment.id)));
  }

  return { getAmendment, listAmendments, createAmendment, confirmAmendment };
}
