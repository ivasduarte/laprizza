import { randomUUID } from 'node:crypto';

/** Fields returned by the API. Idempotency-Keys and request hashes are never returned. */
const PLAN_FIELDS = [
  'id',
  'status',
  'generationMode',
  'simulated',
  'feasible',
  'snapshotAt',
  'planOrigin',
  'validUntil',
  'expired',
  'computationBudgetSeconds',
  'horizonSeconds',
  'algorithm',
  'inputVersions',
  'correlationId',
  'generatedBy',
  'createdAt',
  'planVersion',
  'savedAt',
  'savedBy',
  'activatedAt',
  'activatedBy',
  'activationReason',
  'supersededAt',
  'supersededBy',
  'replacedByPlanId',
  'input',
  'result',
];

export function toPlanDto(plan, activePlanId) {
  const dto = Object.fromEntries(
    PLAN_FIELDS.filter((field) => plan[field] !== undefined).map((field) => [field, plan[field]]),
  );
  return { ...dto, active: plan.id === activePlanId };
}

export async function list(req, res, next, service) {
  try {
    const [plans, activePlanId] = await Promise.all([
      service.listPlans(req.planFilters),
      service.getActivePlanId(),
    ]);
    res.json(plans.map((plan) => toPlanDto(plan, activePlanId)));
  } catch (err) {
    next(err);
  }
}

export async function getById(req, res, next, service) {
  try {
    const [plan, activePlanId] = await Promise.all([
      service.getPlan(req.params.id),
      service.getActivePlanId(),
    ]);
    res.json(toPlanDto(plan, activePlanId));
  } catch (err) {
    next(err);
  }
}

export async function generate(req, res, next, generation, service) {
  try {
    const { plan, created } = await generation.generateManualPlan({
      ...req.generation,
      userId: req.principal.userId,
      idempotencyKey: req.idempotencyKey,
      correlationId: randomUUID(),
    });
    if (created) res.location(`${req.baseUrl}/${plan.id}`);
    res.status(created ? 201 : 200).json(toPlanDto(plan, await service.getActivePlanId()));
  } catch (err) {
    next(err);
  }
}

/**
 * AI08 / VIS10: 200 with the simulated plan of a special pizza. Nothing is stored, so there is no
 * plan id nor Location.
 */
export async function simulateSpecialPizza(req, res, next, simulation) {
  try {
    res.json(await simulation.simulate(req.simulation));
  } catch (err) {
    next(err);
  }
}

/** 200 with the saved plan, also when the same request is retried. */
export async function save(req, res, next, service) {
  try {
    const plan = await service.savePlan({
      planId: req.params.id,
      userId: req.principal.userId,
      idempotencyKey: req.idempotencyKey,
    });
    res.json(toPlanDto(plan, await service.getActivePlanId()));
  } catch (err) {
    next(err);
  }
}

/** 200 with the activated plan, also when the same request is retried. */
export async function activate(req, res, next, service) {
  try {
    const plan = await service.activatePlan({
      planId: req.params.id,
      expectedActivePlanId: req.activation.expectedActivePlanId,
      reason: req.activation.reason,
      userId: req.principal.userId,
      idempotencyKey: req.idempotencyKey,
    });
    res.json(toPlanDto(plan, await service.getActivePlanId()));
  } catch (err) {
    next(err);
  }
}

/** The automatic generation option and the last generation. */
export async function getAutomaticGeneration(req, res, next, automatic) {
  try {
    res.json(await automatic.getStatus());
  } catch (err) {
    next(err);
  }
}

/** The alert that reminds the Manager to confirm a plan, with the state of the generation. */
export async function getPlanningAlert(_req, res, next, alert, automatic) {
  try {
    const [current, automaticGeneration] = await Promise.all([
      alert.getAlert(),
      automatic.getStatus(),
    ]);
    res.json({ ...current, automaticGeneration });
  } catch (err) {
    next(err);
  }
}

export async function setAutomaticGeneration(req, res, next, automatic) {
  try {
    const { status } = await automatic.setEnabled({
      enabled: req.automaticGeneration.enabled,
      userId: req.principal.userId,
    });
    res.json(status);
  } catch (err) {
    next(err);
  }
}
