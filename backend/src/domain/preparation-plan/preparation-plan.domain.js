import { DomainError } from '../domain-error.js';

export const PlanStatus = Object.freeze({
  PROPOSED: 'PROPOSED',
  SAVED: 'SAVED',
  ACTIVE: 'ACTIVE',
  SUPERSEDED: 'SUPERSEDED',
});

export const GenerationMode = Object.freeze({
  AUTOMATIC: 'AUTOMATIC',
  MANUAL: 'MANUAL',
});

export const PlanErrorCode = Object.freeze({
  INVALID_PLAN_TRANSITION: 'INVALID_PLAN_TRANSITION',
  STALE_PLAN: 'STALE_PLAN',
  SIMULATED_PLAN: 'SIMULATED_PLAN',
  PLAN_INFEASIBLE: 'PLAN_INFEASIBLE',
});

/** Time the AI service may use to calculate a plan. */
export const DEFAULT_COMPUTATION_BUDGET_SECONDS = 30;

/** Minimum time a Manager has to review a plan after its calculation time. */
export const DEFAULT_REVIEW_SECONDS = 60;

const TRANSITIONS = Object.freeze({
  [PlanStatus.PROPOSED]: Object.freeze([PlanStatus.SAVED]),
  [PlanStatus.SAVED]: Object.freeze([PlanStatus.ACTIVE, PlanStatus.SUPERSEDED]),
  [PlanStatus.ACTIVE]: Object.freeze([PlanStatus.SUPERSEDED]),
  [PlanStatus.SUPERSEDED]: Object.freeze([]),
});

const planError = (message, code) => new DomainError(`Invalid preparation plan: ${message}`, code);

const isValidDate = (value) => value instanceof Date && !Number.isNaN(value.getTime());
const isPositiveInteger = (value) => Number.isInteger(value) && value > 0;

export function canTransition(from, to) {
  return TRANSITIONS[from]?.includes(to) ?? false;
}
function assertTransition(plan, to) {
  if (!canTransition(plan?.status, to)) {
    throw planError(
      `A ${plan?.status ?? 'unknown'} plan cannot become ${to}.`,
      PlanErrorCode.INVALID_PLAN_TRANSITION,
    );
  }
}

export function planOriginFor(
  snapshotAt,
  {
    computationBudgetSeconds = DEFAULT_COMPUTATION_BUDGET_SECONDS,
    reviewSeconds = DEFAULT_REVIEW_SECONDS,
  } = {},
) {
  if (!isValidDate(snapshotAt)) throw new Error('snapshotAt must be a valid date.');
  if (!isPositiveInteger(computationBudgetSeconds) || !isPositiveInteger(reviewSeconds)) {
    throw new Error('The computation budget and the review time must be positive whole seconds.');
  }
  return new Date(snapshotAt.getTime() + (computationBudgetSeconds + reviewSeconds) * 1000);
}

export function isExpired(plan, now) {
  return now.getTime() >= plan.planOrigin.getTime();
}

export function offsetSeconds(at, planOrigin, rounding) {
  if (!isValidDate(at) || !isValidDate(planOrigin)) throw new Error('Offsets need valid dates.');
  const seconds = (at.getTime() - planOrigin.getTime()) / 1000;
  if (rounding === 'down') return Math.floor(seconds) + 0;
  if (rounding === 'up') return Math.ceil(seconds) + 0;
  throw new Error(`Unknown rounding: ${rounding}.`);
}

function assertUsable(plan, now) {
  if (plan.simulated) {
    throw planError('A simulated plan cannot be saved or activated.', PlanErrorCode.SIMULATED_PLAN);
  }
  if (isExpired(plan, now)) {
    throw planError('Its validity ended; generate a new plan.', PlanErrorCode.STALE_PLAN);
  }
}

export function assertCanSave(plan, now) {
  assertTransition(plan, PlanStatus.SAVED);
  assertUsable(plan, now);
  if (!plan.feasible) {
    throw planError('An infeasible plan cannot be saved.', PlanErrorCode.PLAN_INFEASIBLE);
  }
}

export function assertCanActivate(plan, now) {
  assertTransition(plan, PlanStatus.ACTIVE);
  assertUsable(plan, now);
}

export function assertCanSupersede(plan) {
  assertTransition(plan, PlanStatus.SUPERSEDED);
}
