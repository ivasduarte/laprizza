import { Router } from 'express';
import Joi from 'joi';
import { AppError } from '../../application/app-error.js';
import { Permission } from '../../domain/auth/permissions.domain.js';
import { WorkItemStatus } from '../../domain/orders/order.domain.js';
import { MAX_CORRECTION_REASON_LENGTH } from '../../domain/preparation-execution/execution-correction.domain.js';
import { requirePermission } from '../middleware/authorization.middleware.js';
import { joiDetails } from '../middleware/joi-details.js';
import * as controller from './execution-history.controller.js';
import { requireIdempotencyKey, validateBody } from './preparation-executions.routes.js';

export const DEFAULT_PAGE_SIZE = 25;
export const MAX_PAGE_SIZE = 100;
export const MAX_PAGE = 10_000;
/** A pizza of the history has started, so it is never QUEUED. */
export const HISTORY_STATUSES = Object.freeze([
  WorkItemStatus.IN_PROGRESS,
  WorkItemStatus.COMPLETED,
]);

const objectId = Joi.string().pattern(/^[0-9a-f]{24}$/);
const resourceId = Joi.string().trim().min(1).max(100);

/** ISO 8601 with an explicit offset: without one, the time would depend on the server. */
const time = Joi.string()
  .pattern(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/)
  .custom((value, helpers) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? helpers.error('string.isoDate') : date;
  });

const searchSchema = Joi.object({
  from: time,
  to: time,
  orderId: objectId,
  resourceId,
  status: Joi.string().valid(...HISTORY_STATUSES),
  page: Joi.number().integer().min(1).max(MAX_PAGE).default(1),
  pageSize: Joi.number().integer().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
}).custom((filters, helpers) =>
  filters.from && filters.to && filters.from >= filters.to
    ? helpers.message('"to" must be later than "from"')
    : filters,
);

const correctionSchema = Joi.object({
  revision: Joi.number().integer().min(0).required(),
  reason: Joi.string().trim().min(1).max(MAX_CORRECTION_REASON_LENGTH).required(),
  assembly: Joi.object({ employeeId: resourceId, startedAt: time, endedAt: time }).min(1),
  cooking: Joi.object({
    ovenId: resourceId,
    slot: Joi.number().integer().min(1),
    startedAt: time,
    endedAt: time,
  }).min(1),
}).or('assembly', 'cooking');

function validateExecutionId(req, _res, next) {
  if (objectId.validate(req.params.executionId).error) {
    return next(new AppError('Invalid ID format', 400));
  }
  next();
}

function validateSearch(req, _res, next) {
  const { error, value } = searchSchema.validate({ ...req.query }, { abortEarly: false });
  if (error) {
    return next(new AppError('Validation failed.', 400, joiDetails(error), 'VALIDATION_ERROR'));
  }
  req.historyFilters = value;
  next();
}

/**
 * BCK18 execution history (mounted at /preparation-executions), for the Manager only: search,
 * detail and correction of a completed execution. The completion is in preparation-executions.routes.js.
 * @param {{executionHistoryService: {searchExecutions: Function, findExecution: Function,
 *   correctExecution: Function}}} deps
 */
export default function executionHistoryRouterFactory({ executionHistoryService }) {
  const router = Router();
  router.get('/', requirePermission(Permission.EXECUTIONS_READ), validateSearch, (req, res, next) =>
    controller.search(req, res, next, executionHistoryService),
  );
  router.get(
    '/:executionId',
    requirePermission(Permission.EXECUTIONS_READ),
    validateExecutionId,
    (req, res, next) => controller.findById(req, res, next, executionHistoryService),
  );
  router.post(
    '/:executionId/corrections',
    requirePermission(Permission.EXECUTIONS_CORRECT),
    validateExecutionId,
    requireIdempotencyKey,
    validateBody(correctionSchema),
    (req, res, next) => controller.correct(req, res, next, executionHistoryService),
  );
  return router;
}
