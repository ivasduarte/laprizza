import Joi from 'joi';
import { Router } from 'express';
import * as controller from './privacy-policy.controller.js';
import { requirePermission } from '../middleware/authorization.middleware.js';
import { joiDetails } from '../middleware/joi-details.js';
import { Permission } from '../../domain/auth/permissions.domain.js';
import {
  MAX_POLICY_LENGTH,
  POLICY_LANGUAGES,
} from '../../domain/privacy-policy/privacy-policy.domain.js';
import { AppError } from '../../application/app-error.js';

const text = Joi.string().trim().max(MAX_POLICY_LENGTH).required();

const publishSchema = Joi.object({
  basedOnVersion: Joi.number().integer().min(0).required(),
  content: Joi.object(
    Object.fromEntries(POLICY_LANGUAGES.map((language) => [language, text])),
  ).required(),
});

const versionSchema = Joi.object({ version: Joi.number().integer().min(1).required() });

const validate = (schema, source) => (req, _res, next) => {
  const { error, value } = schema.validate(req[source], { abortEarly: false, stripUnknown: true });
  if (error) return next(new AppError('Validation failed', 400, joiDetails(error)));
  if (source === 'body') req.body = value;
  next();
};

/** GDP04: reading is public, with or without a session; publishing needs privacy:publish. */
export default function privacyPolicyRouterFactory(repository) {
  const router = Router();

  router.get('/', (req, res, next) => controller.getCurrent(req, res, next, repository));
  router.get('/versions', (req, res, next) => controller.list(req, res, next, repository));
  router.get('/versions/:version', validate(versionSchema, 'params'), (req, res, next) =>
    controller.getByVersion(req, res, next, repository),
  );
  router.post(
    '/versions',
    requirePermission(Permission.PRIVACY_PUBLISH),
    validate(publishSchema, 'body'),
    (req, res, next) => controller.publish(req, res, next, repository),
  );

  return router;
}
