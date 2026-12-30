import { Router } from 'express';
import Joi from 'joi';
import { AppError } from '../../application/app-error.js';
import { joiDetails } from '../middleware/joi-details.js';
import { requirePermission } from '../middleware/authorization.middleware.js';
import { Permission } from '../../domain/auth/permissions.domain.js';
import { createPlanningService } from '../../application/planning/planning.service.js';
import { toPlanningKitchen } from '../../application/planning/planning-kitchen.js';
import {
  MAX_COMPARISON_TIME_LIMIT_SECONDS,
  MAX_TIME_LIMIT_SECONDS,
  SCHEDULE_ALGORITHMS,
} from '../../application/planning/schedule-algorithms.js';
import { createSchedulePlanningService } from '../../application/planning/schedule-planning.service.js';
import { createListExecutions } from '../../application/preparation-execution/execution-port.js';
import { createPizzaQueueService } from '../../application/orders/pizza-queue.service.js';
import { getSnapshot } from '../../application/ai-data/ai-data.service.js';
import { createAiServiceClient } from '../../infrastructure/ai-service/ai-service.client.js';
import { createDefaultAiDataRepository } from '../ai-data/ai-data.routes.js';
import * as defaultPlanningRunRepository from '../../infrastructure/planning-run/planning-run.repository.js';
import * as defaultOrderRepository from '../../infrastructure/orders/order.repository.js';
import * as defaultTypeRepository from '../../infrastructure/pizza-component-type/pizza-component-type.repository.js';
import * as controller from './planning.controller.js';
import { scheduleAlgorithmSchema } from './schedule-algorithm.schema.js';

/** Same permission as GET /ai-data/snapshot (granted to MANAGER in ROLE_PERMISSIONS). */
export const PLANNING_PERMISSION = Permission.PLANNING_EXECUTE;

const planningRequestSchema = Joi.object({
  scenarioId: Joi.string()
    .pattern(/^[A-Z0-9-]{1,64}$/)
    .required(),
  stockMode: Joi.string().valid('live', 'scenario').required(),
  // WEB07: optional saved forecast / supplier scenario; without them the active ones are used.
  forecastId: Joi.string().hex().length(24),
  supplierScenarioId: Joi.string().hex().length(24),
});

// AI07: the AI service validates the same request; a 400 from it is a contract mismatch (503).
const scheduleRequestSchema = Joi.object({
  algorithm: scheduleAlgorithmSchema(Joi.number().min(1).max(MAX_TIME_LIMIT_SECONDS)).required(),
});

// AI12.14: each algorithm at most once, because the answer is read by its name.
const comparisonRequestSchema = Joi.object({
  algorithms: Joi.array()
    .items(scheduleAlgorithmSchema(Joi.number().min(1).max(MAX_COMPARISON_TIME_LIMIT_SECONDS)))
    .min(2)
    .max(SCHEDULE_ALGORITHMS.length)
    .unique('name')
    .required(),
});

const objectId = Joi.string().hex().length(24);

const runsQuerySchema = Joi.object({
  kind: Joi.string().valid('bom', 'requirements'),
  forecastId: objectId,
  supplierScenarioId: objectId,
});

function validateRunsQuery(req, _res, next) {
  const { error, value } = runsQuerySchema.validate(req.query, { abortEarly: false });
  if (error)
    return next(new AppError('Validation failed.', 400, joiDetails(error), 'VALIDATION_ERROR'));
  req.runsFilters = { ...value }; // plain object (req.query has a null prototype in Express 5)
  next();
}

function validateRunId(req, _res, next) {
  if (objectId.validate(req.params.id).error) return next(new AppError('Invalid ID format', 400));
  next();
}

function validateBody(req, _res, next) {
  const { error, value } = planningRequestSchema.validate(req.body ?? {}, {
    abortEarly: false,
    allowUnknown: true,
    stripUnknown: true,
  });
  if (error)
    return next(new AppError('Validation failed.', 400, joiDetails(error), 'VALIDATION_ERROR'));
  req.planningParams = value;
  next();
}

const validateScheduleBody = (schema) => (req, _res, next) => {
  const { error, value } = schema.validate(req.body ?? {}, { abortEarly: false });
  if (error)
    return next(new AppError('Validation failed.', 400, joiDetails(error), 'VALIDATION_ERROR'));
  req.scheduleParams = value;
  next();
};

function aiServiceClientFrom({ aiServiceClient, aiServiceConfig }) {
  return (
    aiServiceClient ??
    createAiServiceClient({
      baseUrl: aiServiceConfig?.url ?? 'http://127.0.0.1:5000',
      apiKey: aiServiceConfig?.apiKey,
      timeoutMs: aiServiceConfig?.timeoutMs,
    })
  );
}

export function createDefaultSchedulePlanningService(deps = {}) {
  const aiDataRepository = deps.aiDataRepository ?? createDefaultAiDataRepository();
  return createSchedulePlanningService({
    pizzaQueueService: createPizzaQueueService({
      orderRepository: deps.orderRepository ?? defaultOrderRepository,
      pizzaComponentTypeRepository: deps.pizzaComponentTypeRepository ?? defaultTypeRepository,
    }),
    loadKitchenConfiguration:
      deps.loadKitchenConfiguration ??
      (async () =>
        toPlanningKitchen(
          await aiDataRepository.getActiveKitchenConfiguration(),
          deps.assemblyLineRepository,
        )),
    aiServiceClient: aiServiceClientFrom(deps),
    listExecutions: createListExecutions({ orderRepository: deps.orderRepository }),
  });
}

/**
 * @param {{
 *   planningService?: ReturnType<typeof createPlanningService>,
 *   schedulePlanningService?: ReturnType<typeof createSchedulePlanningService>,
 *   orderRepository?: object,
 *   pizzaComponentTypeRepository?: object,
 *   aiServiceClient?: object,
 *   aiDataRepository?: object,
 *   planningRunRepository?: object,
 *   aiServiceConfig?: {url?: string, apiKey?: string, timeoutMs?: number},
 * }} [deps]
 */
export default function planningRouterFactory(deps = {}) {
  const aiDataRepository = deps.aiDataRepository ?? createDefaultAiDataRepository();
  const planningService =
    deps.planningService ??
    createPlanningService({
      loadSnapshot: (params) => getSnapshot(aiDataRepository, undefined, params),
      planningRunRepository: deps.planningRunRepository ?? defaultPlanningRunRepository,
      aiServiceClient: aiServiceClientFrom(deps),
    });
  const schedulePlanningService =
    deps.schedulePlanningService ?? createDefaultSchedulePlanningService(deps);

  const router = Router();
  const canPlan = requirePermission(PLANNING_PERMISSION);
  const guard = [canPlan, validateBody];

  router.post('/bom', ...guard, (req, res, next) =>
    controller.calculateBom(req, res, next, planningService, req.planningParams),
  );
  router.post('/requirements', ...guard, (req, res, next) =>
    controller.calculateRequirements(req, res, next, planningService, req.planningParams),
  );

  // AI07: proposed preparation plan for the pending pizzas. A proposal only: nothing is saved.
  router.post('/schedule', canPlan, validateScheduleBody(scheduleRequestSchema), (req, res, next) =>
    controller.proposeSchedule(req, res, next, schedulePlanningService, req.scheduleParams),
  );
  // AI12.14: the plans of several algorithms with the same data. Nothing is saved.
  router.post(
    '/schedule/comparison',
    canPlan,
    validateScheduleBody(comparisonRequestSchema),
    (req, res, next) =>
      controller.compareSchedules(req, res, next, schedulePlanningService, req.scheduleParams),
  );

  // WEB07: results already calculated, with the inputs they used (most recent first).
  router.get('/runs', canPlan, validateRunsQuery, (req, res, next) =>
    controller.listRuns(req, res, next, planningService, req.runsFilters),
  );
  router.get('/runs/:id', canPlan, validateRunId, (req, res, next) =>
    controller.getRun(req, res, next, planningService),
  );

  return router;
}
