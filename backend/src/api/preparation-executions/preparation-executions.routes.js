import { Router } from 'express';
import Joi from 'joi';
import { AppError } from '../../application/app-error.js';
import { Permission } from '../../domain/auth/permissions.domain.js';
import { MAX_DEPARTURE_REASON_LENGTH } from '../../domain/preparation-execution/preparation-execution.domain.js';
import { requirePermission } from '../middleware/authorization.middleware.js';
import { joiDetails } from '../middleware/joi-details.js';
import { IDEMPOTENCY_HEADER } from '../orders/orders.routes.js';
import * as controller from './preparation-executions.controller.js';

/** `{orderId}-{itemIndex + 1}-{unitIndex}` (BCK12). */
const workItemIdSchema = Joi.string().pattern(/^[0-9a-f]{24}-[1-9]\d*-[1-9]\d*$/);

const startSchema = Joi.object({
  employeeId: Joi.string().trim().min(1).max(100).required(),
  reason: Joi.string().trim().allow('', null).max(MAX_DEPARTURE_REASON_LENGTH),
});

function validateWorkItemId(req, _res, next) {
  if (workItemIdSchema.validate(req.params.workItemId).error) {
    return next(new AppError('Invalid ID format', 400));
  }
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

/** Unknown fields are refused: the start time, the user and the plan version are never accepted. */
function validateStart(req, _res, next) {
  const { error, value } = startSchema.validate(req.body ?? {}, { abortEarly: false });
  if (error) {
    return next(new AppError('Validation failed.', 400, joiDetails(error), 'VALIDATION_ERROR'));
  }
  req.executionStart = value;
  next();
}

/**
 * BCK16: the only operation that starts a pizza (mounted at /pizza-queue). Reading the queue, a
 * plan or the 3D viewer never starts one.
 *
 * @param {{preparationExecutionService: {startExecution: Function}}} deps
 */
export default function preparationExecutionsRouterFactory({ preparationExecutionService }) {
  const router = Router();
  router.post(
    '/:workItemId/start',
    requirePermission(Permission.PREPARATIONS_START),
    validateWorkItemId,
    requireIdempotencyKey,
    validateStart,
    (req, res, next) => controller.start(req, res, next, preparationExecutionService),
  );
  return router;
}
