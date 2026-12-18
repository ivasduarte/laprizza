import { Router } from 'express';
import Joi from 'joi';
import { AppError } from '../../application/app-error.js';
import {
  MAX_AMENDMENT_REASON_LENGTH,
  MAX_AVAILABILITY_CHANGES,
} from '../../application/plan-amendment/plan-amendment.service.js';
import {
  DEFAULT_ALGORITHM,
  DEFAULT_HORIZON_SECONDS,
} from '../../application/preparation-plan/plan-generation.service.js';
import { Permission } from '../../domain/auth/permissions.domain.js';
import { AmendmentStatus } from '../../domain/plan-amendment/plan-amendment.domain.js';
import { DEFAULT_COMPUTATION_BUDGET_SECONDS } from '../../domain/preparation-plan/preparation-plan.domain.js';
import { requirePermission } from '../middleware/authorization.middleware.js';
import { joiDetails } from '../middleware/joi-details.js';
import {
  IDEMPOTENCY_HEADER,
  MAX_HORIZON_SECONDS,
  MIN_HORIZON_SECONDS,
} from '../preparation-plans/preparation-plans.routes.js';
import * as controller from './plan-amendments.controller.js';

const objectId = Joi.string().hex().length(24);
const isoDate = Joi.string().isoDate();

/** Same algorithm options as the BCK14 generation. */
const algorithmSchema = Joi.object({
  name: Joi.string().valid('baseline', 'exhaustive').required(),
  parameters: Joi.when('name', {
    is: 'exhaustive',
    then: Joi.object({
      timeLimitSeconds: Joi.number().integer().min(1).max(DEFAULT_COMPUTATION_BUDGET_SECONDS),
    }).default({}),
    otherwise: Joi.object({}).default({}),
  }),
});

/** A BCK13 availability change: either effectiveAt, or a blocking interval (startAt + endAt). */
const availabilityChangeSchema = Joi.object({
  resourceId: Joi.string().trim().min(1).max(100).required(),
  available: Joi.boolean().strict().required(),
  effectiveCapacity: Joi.number().integer().min(0).allow(null),
  reason: Joi.string().trim().min(1).max(MAX_AMENDMENT_REASON_LENGTH),
  effectiveAt: isoDate,
  startAt: isoDate,
  endAt: isoDate,
})
  .xor('effectiveAt', 'startAt')
  .and('startAt', 'endAt');

const createSchema = Joi.object({
  expectedActivePlanId: objectId.allow(null).required(),
  reason: Joi.string().trim().min(1).max(MAX_AMENDMENT_REASON_LENGTH).required(),
  horizonSeconds: Joi.number()
    .integer()
    .min(MIN_HORIZON_SECONDS)
    .max(MAX_HORIZON_SECONDS)
    .default(DEFAULT_HORIZON_SECONDS),
  algorithm: algorithmSchema.default(DEFAULT_ALGORITHM),
  availabilityChanges: Joi.array()
    .items(availabilityChangeSchema)
    .max(MAX_AVAILABILITY_CHANGES)
    .default([]),
});

const confirmSchema = Joi.object({
  expectedActivePlanId: objectId.allow(null).required(),
});

const listQuerySchema = Joi.object({
  status: Joi.string().valid(...Object.values(AmendmentStatus)),
});

const validationError = (error) =>
  new AppError('Validation failed.', 400, joiDetails(error), 'VALIDATION_ERROR');

function validateAmendmentId(req, _res, next) {
  if (objectId.validate(req.params.amendmentId).error) {
    return next(new AppError('Invalid ID format', 400));
  }
  next();
}

/** Unknown fields are refused, so a misspelled change is never silently ignored. */
function validateCreation(req, _res, next) {
  const { error, value } = createSchema.validate(req.body ?? {}, { abortEarly: false });
  if (error) return next(validationError(error));
  req.amendment = value;
  next();
}

function validateConfirmation(req, _res, next) {
  const { error, value } = confirmSchema.validate(req.body ?? {}, {
    abortEarly: false,
    stripUnknown: true,
  });
  if (error) return next(validationError(error));
  req.confirmation = value;
  next();
}

function validateListQuery(req, _res, next) {
  const { error, value } = listQuerySchema.validate({ ...req.query }, { abortEarly: false });
  if (error) return next(validationError(error));
  req.amendmentFilters = value;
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
 * BCK15 routes, mounted on /preparation-plans before the BCK14 router (so "/missing-work" and
 * "/amendments" are never read as a plan id).
 *
 * @param {{planAmendmentService: object, missingWorkService: object}} deps
 */
export default function planAmendmentsRouterFactory({ planAmendmentService, missingWorkService }) {
  const router = Router();
  const canRead = requirePermission(Permission.PLANS_READ);

  router.get('/missing-work', canRead, (req, res, next) =>
    controller.getMissingWork(req, res, next, missingWorkService),
  );

  router.get('/amendments', canRead, validateListQuery, (req, res, next) =>
    controller.list(req, res, next, planAmendmentService),
  );

  router.post(
    '/amendments',
    requirePermission(Permission.PLANS_GENERATE),
    requireIdempotencyKey,
    validateCreation,
    (req, res, next) => controller.create(req, res, next, planAmendmentService),
  );

  router.get('/amendments/:amendmentId', canRead, validateAmendmentId, (req, res, next) =>
    controller.getById(req, res, next, planAmendmentService),
  );

  router.post(
    '/amendments/:amendmentId/confirm',
    requirePermission(Permission.PLANS_ACTIVATE),
    validateAmendmentId,
    requireIdempotencyKey,
    validateConfirmation,
    (req, res, next) => controller.confirm(req, res, next, planAmendmentService),
  );

  return router;
}
