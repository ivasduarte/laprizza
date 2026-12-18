import { GenerationMode } from '../../domain/preparation-plan/preparation-plan.domain.js';
import * as defaultControlRepository from '../../infrastructure/preparation-plan/active-plan-control.repository.js';
import { ReplanReason } from './plan-generation.service.js';

/** What happened after an availability change. */
export const ReplanOutcome = Object.freeze({
  INACTIVE_CONFIGURATION: 'INACTIVE_CONFIGURATION',
  NO_ACTIVE_PLAN: 'NO_ACTIVE_PLAN',
  QUEUED: 'QUEUED',
  PROPOSED: 'PROPOSED',
  FAILED: 'FAILED',
});

/** E-mail to the Managers about a revised plan. Never contains customer data. */
export function buildRevisedPlanEmail({ plan, change }) {
  const resource = change?.resourceId ?? '?';
  const feasible = plan.feasible === true;
  const subject = `LaPrizza - Plano revisto: ${resource} / Revised plan: ${resource}`;
  const text = [
    `A disponibilidade de ${resource} mudou. Foi calculado um plano revisto (${plan.id}).`,
    feasible
      ? 'Reveja as diferenças e confirme-o antes de ele expirar; o plano ativo só muda quando o confirmar.'
      : 'Há trabalho que não pode ser feito com os recursos disponíveis: o plano revisto não pode ser ativado.',
    '',
    '---',
    '',
    `The availability of ${resource} changed. A revised plan was calculated (${plan.id}).`,
    feasible
      ? 'Review the differences and confirm it before it expires; the active plan only changes when you confirm it.'
      : 'Some work cannot be done with the available resources: the revised plan cannot be activated.',
  ].join('\n');
  return { subject, text };
}

/**
 * AI08: when a resource of the active kitchen changes its availability while a plan is ACTIVE,
 * a revised plan is calculated at once (PROPOSED, reason RESOURCE_AVAILABILITY) and the Managers
 * are told by e-mail. The Manager still reviews and activates it (BCK14): nothing operational
 * changes here.
 *
 * - The change is already recorded when this runs, so it never delays or fails the request:
 *   errors are logged.
 * - One revision runs at a time. Changes recorded meanwhile ask for one more revision, made
 *   after the running one with the latest data, so several quick changes give at most two plans.
 *
 * @param {{
 *   generatePlan: (params: object) => Promise<object>,
 *   listManagerEmails: () => Promise<string[]>,
 *   emailService: {send: (message: object) => Promise<unknown>},
 * }} deps
 */
export function createAvailabilityReplanService({
  generatePlan,
  listManagerEmails,
  emailService,
  controlRepository = defaultControlRepository,
  logger = console,
}) {
  let running = null;
  let pending = null;

  async function tellManagers(plan, change) {
    const recipients = await listManagerEmails();
    const message = buildRevisedPlanEmail({ plan, change });
    const results = await Promise.allSettled(
      recipients.map((to) => emailService.send({ to, ...message })),
    );
    const failed = results.filter(({ status }) => status === 'rejected');
    if (failed.length > 0) {
      logger.error(
        `Revised plan ${plan.id}: ${failed.length} of ${results.length} e-mail(s) not sent.`,
        failed[0].reason,
      );
    }
  }

  async function revise({ change, correlationId }) {
    try {
      const plan = await generatePlan({
        generationMode: GenerationMode.AUTOMATIC,
        correlationId,
        replanReason: ReplanReason.RESOURCE_AVAILABILITY,
      });
      try {
        await tellManagers(plan, change);
      } catch (err) {
        logger.error(`Revised plan ${plan.id}: the Managers could not be told.`, err);
      }
      return ReplanOutcome.PROPOSED;
    } catch (err) {
      logger.error('Revised plan after an availability change: the calculation failed.', err);
      return ReplanOutcome.FAILED;
    }
  }

  /** Runs the revisions one after the other; the last change asked for is the one used. */
  async function drain(first) {
    let outcome = await revise(first);
    while (pending) {
      const next = pending;
      pending = null;
      outcome = await revise(next);
    }
    return outcome;
  }

  /**
   * @param {{kitchenConfiguration: object, change?: object, correlationId?: string|null}} params
   *        - kitchenConfiguration: the configuration whose availability changed (as returned by
   *          the BCK13 endpoint); change: the recorded override.
   * @returns {Promise<string>} A ReplanOutcome. Never rejects.
   */
  async function onAvailabilityChanged({
    kitchenConfiguration,
    change = null,
    correlationId = null,
  }) {
    try {
      if (kitchenConfiguration?.isActive !== true) return ReplanOutcome.INACTIVE_CONFIGURATION;
      const { activePlanId } = await controlRepository.findControl();
      if (!activePlanId) return ReplanOutcome.NO_ACTIVE_PLAN;

      const params = { change, correlationId };
      if (running) {
        pending = params;
        return ReplanOutcome.QUEUED;
      }
      running = drain(params);
      try {
        return await running;
      } finally {
        running = null;
      }
    } catch (err) {
      logger.error('Revised plan after an availability change: could not start.', err);
      return ReplanOutcome.FAILED;
    }
  }

  return { onAvailabilityChanged };
}