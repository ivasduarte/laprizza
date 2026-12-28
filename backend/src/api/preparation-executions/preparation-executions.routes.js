import { Router } from 'express';
import Joi from 'joi';
import { AppError } from '../../application/app-error.js';
import { Permission } from '../../domain/auth/permissions.domain.js';
import { MAX_DEPARTURE_REASON_LENGTH } from '../../domain/preparation-execution/preparation-execution.domain.js';
import { requirePermission } from '../middleware/authorization.middleware.js';
import { joiDetails } from '../middleware/joi-details.js';
import { IDEMPOTENCY_HEADER } from '../orders/orders.routes.js';
import * as historyController from './execution-history.controller.js';
import * as controller from './preparation-executions.controller.js';

/** `{orderId}-{itemIndex + 1}-{unitIndex}` (BCK12). */
const workItemIdSchema = Joi.string().pattern(/^[0-9a-f]{24}-[1-9]\d*-[1-9]\d*$/);

const startSchema = Joi.object({
  employeeId: Joi.string().trim().min(1).max(100).required(),
  reason: Joi.string().trim().allow('', null).max(MAX_DEPARTURE_REASON_LENGTH),
});

const executionId = Joi.string()
  .pattern(/^[0-9a-f]{24}$/)
  .required();
const activityEndSchema = Joi.object({ executionId });
const cookingStartSchema = Joi.object({
  executionId,
  ovenId: Joi.string().trim().min(1).max(100).required(),
  slot: Joi.number().integer().min(1).required(),
});

function validateWorkItemId(req, _res, next) {
  if (workItemIdSchema.validate(req.params.workItemId).error) {
    return next(new AppError('Invalid ID format', 400));
  }
  next();
}

export function requireIdempotencyKey(req, _res, next) {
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

/** Unknown fields are refused: the times, the user and the plan version are never accepted. */
export const validateBody = (schema) => (req, _res, next) => {
  const { error, value } = schema.validate(req.body ?? {}, { abortEarly: false });
  if (error) {
    return next(new AppError('Validation failed.', 400, joiDetails(error), 'VALIDATION_ERROR'));
  }
  req.command = value;
  next();
};

/**
 * Preparation of one pizza (mounted at /pizza-queue): its start (BCK16), the progress of its
 * activities (BCK17) and its completion (BCK18). Only these POST operations record something;
 * reading the queue, a plan, an execution or the 3D viewer never does.
 *
 * @param {{
 *   preparationExecutionService: {startExecution: Function},
 *   activityProgressService: {endAssembly: Function, startCooking: Function,
 *     endCooking: Function, findExecution: Function},
 *   executionHistoryService: {completePizza: Function},
 * }} deps
 */
export default function preparationExecutionsRouterFactory({
  preparationExecutionService,
  activityProgressService,
  executionHistoryService,
}) {
  const router = Router();
  router.post(
    '/:workItemId/start',
    requirePermission(Permission.PREPARATIONS_START),
    validateWorkItemId,
    requireIdempotencyKey,
    validateBody(startSchema),
    (req, res, next) => controller.start(req, res, next, preparationExecutionService),
  );
  router.get(
    '/:workItemId/execution',
    requirePermission(Permission.ORDERS_QUEUE_READ),
    validateWorkItemId,
    (req, res, next) => controller.findExecution(req, res, next, activityProgressService),
  );
  const progressEvent = (path, schema, recordEvent) =>
    router.post(
      path,
      requirePermission(Permission.PREPARATIONS_PROGRESS),
      validateWorkItemId,
      requireIdempotencyKey,
      validateBody(schema),
      controller.progressHandler(recordEvent),
    );
  progressEvent('/:workItemId/assembly/end', activityEndSchema, (input) =>
    activityProgressService.endAssembly(input),
  );
  progressEvent('/:workItemId/cooking/start', cookingStartSchema, (input) =>
    activityProgressService.startCooking(input),
  );
  progressEvent('/:workItemId/cooking/end', activityEndSchema, (input) =>
    activityProgressService.endCooking(input),
  );
  router.post(
    '/:workItemId/complete',
    requirePermission(Permission.PREPARATIONS_PROGRESS),
    validateWorkItemId,
    requireIdempotencyKey,
    validateBody(activityEndSchema),
    (req, res, next) => historyController.complete(req, res, next, executionHistoryService),
  );
  return router;
}
