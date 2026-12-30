import { Router } from 'express';
import Joi from 'joi';
import { AppError } from '../../application/app-error.js';
import {
  DEFAULT_ALGORITHM,
  DEFAULT_HORIZON_SECONDS,
} from '../../application/preparation-plan/plan-generation.service.js';
import {
  MAX_ACTIVATION_REASON_LENGTH,
  createPreparationPlanService,
} from '../../application/preparation-plan/preparation-plan.service.js';
import { Permission } from '../../domain/auth/permissions.domain.js';
import { ItemKind } from '../../domain/orders/order.domain.js';
import {
  DEFAULT_COMPUTATION_BUDGET_SECONDS,
  PlanStatus,
} from '../../domain/preparation-plan/preparation-plan.domain.js';
import { requirePermission } from '../middleware/authorization.middleware.js';
import { joiDetails } from '../middleware/joi-details.js';
import { scheduleAlgorithmSchema } from '../planning/schedule-algorithm.schema.js';
import * as controller from './preparation-plans.controller.js';

/** Same header and error code as the order submissions. */
export const IDEMPOTENCY_HEADER = 'Idempotency-Key';

const objectId = Joi.string().hex().length(24);

const listQuerySchema = Joi.object({
  status: Joi.string().valid(...Object.values(PlanStatus)),
  expired: Joi.boolean(),
});

export const MIN_HORIZON_SECONDS = 60;
export const MAX_HORIZON_SECONDS = 14400; // 4 hours converted to seconds.

/** The search has to fit in the time reserved for the calculation. Also used by the amendments. */
export const generationAlgorithmSchema = scheduleAlgorithmSchema(
  Joi.number().integer().min(1).max(DEFAULT_COMPUTATION_BUDGET_SECONDS),
);

const generateSchema = Joi.object({
  algorithm: generationAlgorithmSchema.default(DEFAULT_ALGORITHM),
  horizonSeconds: Joi.number()
    .integer()
    .min(MIN_HORIZON_SECONDS)
    .max(MAX_HORIZON_SECONDS)
    .default(DEFAULT_HORIZON_SECONDS),
});

/** Same limit as an order item (BCK12). */
const MAX_COMPONENTS = 30;

/**
 * AI08 / VIS10: the special pizza, with the fields of an order item but no quantity, and the
 * options of a generation. `requestId` identifies the pizza in the result (VIS09), so the same
 * request keeps its ids when it is repeated. Unknown fields are refused.
 */
const simulationSchema = generateSchema.keys({
  requestId: Joi.string().guid({ version: 'uuidv4', separator: '-' }).lowercase(),
  pizza: Joi.object({
    kind: Joi.string()
      .valid(...Object.values(ItemKind))
      .required(),
    pizzaProductId: objectId.required(),
    sizeId: objectId.required(),
    // Personalized pizzas: the chosen components. Predefined pizzas use their default recipe.
    componentIds: Joi.when('kind', {
      is: ItemKind.PERSONALIZED,
      then: Joi.array().items(objectId).min(1).max(MAX_COMPONENTS).required(),
      otherwise: Joi.forbidden(),
    }),
  }).required(),
});

const activateSchema = Joi.object({
  expectedActivePlanId: objectId.allow(null).required(),
  reason: Joi.string().trim().min(1).max(MAX_ACTIVATION_REASON_LENGTH).required(),
});

/**
 * { "enabled": true } or { "enabled": false }.
 * "true" as text is refused. Unknown fields are discarded.
 */
const automaticGenerationSchema = Joi.object({ enabled: Joi.boolean().strict().required() });

const validationError = (error) =>
  new AppError('Validation failed.', 400, joiDetails(error), 'VALIDATION_ERROR');

function validatePlanId(req, _res, next) {
  if (objectId.validate(req.params.id).error) return next(new AppError('Invalid ID format', 400));
  next();
}

function validateListQuery(req, _res, next) {
  const { error, value } = listQuerySchema.validate({ ...req.query }, { abortEarly: false });
  if (error) return next(validationError(error));
  req.planFilters = value;
  next();
}

/** Unknown fields are refused, so a misspelled option is never silently ignored. */
function validateGeneration(req, _res, next) {
  const { error, value } = generateSchema.validate(req.body ?? {}, { abortEarly: false });
  if (error) return next(validationError(error));
  req.generation = value;
  next();
}

function validateSimulation(req, _res, next) {
  const { error, value } = simulationSchema.validate(req.body ?? {}, { abortEarly: false });
  if (error) return next(validationError(error));
  req.simulation = value;
  next();
}

function validateActivation(req, _res, next) {
  const { error, value } = activateSchema.validate(req.body ?? {}, {
    abortEarly: false,
    stripUnknown: true,
  });
  if (error) return next(validationError(error));
  req.activation = value;
  next();
}

function validateAutomaticGeneration(req, _res, next) {
  const { error, value } = automaticGenerationSchema.validate(req.body ?? {}, {
    abortEarly: false,
    stripUnknown: true,
  });
  if (error) return next(validationError(error));
  req.automaticGeneration = value;
  next();
}

function requireIdempotencyKey(req, _res, next) {
  const key = req.get(IDEMPOTENCY_HEADER);
  if (Joi.string().guid().required().validate(key).error) {
    return next(
      new AppError(
        `Header ${IDEMPOTENCY_HEADER} (a UUID generated once per request) is required.`,
        400,
        null,
        'IDEMPOTENCY_KEY_REQUIRED',
      ),
    );
  }
  req.idempotencyKey = key.toLowerCase();
  next();
}
/**
 * @param {{preparationPlanService?: object, automaticGenerationService?: object,
 *          specialPizzaSimulationService?: object}} [deps]
 * The automatic generation and the special pizza simulation routes exist only when their
 * services are given (by index.js).
 */
export default function preparationPlansRouterFactory(deps = {}) {
  const service = deps.preparationPlanService ?? createPreparationPlanService();
  const automatic = deps.automaticGenerationService;
  const generation = deps.planGenerationService;
  const alert = deps.planningAlertService;
  const simulation = deps.specialPizzaSimulationService;
  const router = Router();
  const canRead = requirePermission(Permission.PLANS_READ);
  const canGenerate = requirePermission(Permission.PLANS_GENERATE);

  router.get('/', canRead, validateListQuery, (req, res, next) =>
    controller.list(req, res, next, service),
  );

  if (generation) {
    router.post('/', canGenerate, requireIdempotencyKey, validateGeneration, (req, res, next) =>
      controller.generate(req, res, next, generation, service),
    );
  }

  if (automatic) {
    router.get('/automatic-generation', canGenerate, (req, res, next) =>
      controller.getAutomaticGeneration(req, res, next, automatic),
    );
    router.put(
      '/automatic-generation',
      canGenerate,
      validateAutomaticGeneration,
      (req, res, next) => controller.setAutomaticGeneration(req, res, next, automatic),
    );
  }

  if (alert && automatic) {
    router.get('/planning-alert', canGenerate, (req, res, next) =>
      controller.getPlanningAlert(req, res, next, alert, automatic),
    );
  }

  // AI08 / VIS10: nothing is stored, so no Idempotency-Key is needed.
  if (simulation) {
    router.post('/special-pizza-simulations', canGenerate, validateSimulation, (req, res, next) =>
      controller.simulateSpecialPizza(req, res, next, simulation),
    );
  }

  router.get('/:id', canRead, validatePlanId, (req, res, next) =>
    controller.getById(req, res, next, service),
  );

  router.post(
    '/:id/save',
    requirePermission(Permission.PLANS_SAVE),
    validatePlanId,
    requireIdempotencyKey,
    (req, res, next) => controller.save(req, res, next, service),
  );

  router.post(
    '/:id/activate',
    requirePermission(Permission.PLANS_ACTIVATE),
    validatePlanId,
    requireIdempotencyKey,
    validateActivation,
    (req, res, next) => controller.activate(req, res, next, service),
  );

  return router;
}
