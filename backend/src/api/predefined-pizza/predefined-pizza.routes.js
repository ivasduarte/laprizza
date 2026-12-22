import Joi from 'joi';
import * as controller from './predefined-pizza.controller.js';

import { Router } from 'express';
import { requirePermission } from '../middleware/authorization.middleware.js';
import { Permission } from '../../domain/auth/permissions.domain.js';
import { AppError } from '../../application/app-error.js';
import { joiDetails } from '../middleware/joi-details.js';

export default function predefinedPizzaRouterFactory(repositories) {
  const router = Router();

  const pizzaRepository =
    repositories && 'predefinedPizzaRepository' in repositories
      ? repositories.predefinedPizzaRepository
      : repositories;

  const canRead = requirePermission(Permission.PRODUCTS_READ);
  const canWrite = requirePermission(Permission.PIZZAS_WRITE);

  const objectId = Joi.string().hex().length(24).messages({
    'string.hex': 'Invalid ID format',
    'string.length': 'Invalid ID format',
    'string.base': 'Invalid ID format',
  });

  const idList = (label) =>
    Joi.array()
      .items(objectId)
      .min(1)
      .messages({
        'array.base': `${label} must be an array`,
        'array.min': `At least one ${label} is required`,
      });

  // ADR-0062: optional menu price of the pizza for each size (the domain checks the sizes).
  const sizePrices = Joi.array()
    .items(
      Joi.object({
        pizzaSizeId: objectId.required().messages({ 'any.required': 'Mandatory field' }),
        price: Joi.number().min(0).precision(2).strict().required().messages({
          'any.required': 'Mandatory field',
          'number.base': 'Price must be a number',
          'number.min': 'Price must be greater than or equal to 0',
          'number.precision': 'Price has at most 2 decimal places',
        }),
      }),
    )
    .messages({ 'array.base': 'sizePrices must be an array' });

  const createSchema = Joi.object({
    productId: objectId.required().messages({
      'any.required': 'Mandatory field',
    }),
    sizeIds: idList('Pizza Size').required().messages({
      'any.required': 'Mandatory field',
    }),
    componentIds: idList('Pizza Component').required().messages({
      'any.required': 'Mandatory field',
    }),
    sizePrices,
  });

  const updateSchema = Joi.object({
    sizeIds: idList('Pizza Size'),
    componentIds: idList('Pizza Component'),
    sizePrices,
    isActive: Joi.boolean().valid(false).messages({
      'any.only': 'Only deactivation is supported: isActive must be false',
      'boolean.base': 'isActive must be a boolean',
    }),
  })
    .or('sizeIds', 'componentIds', 'sizePrices', 'isActive')
    .messages({
      'object.missing': 'At least one of sizeIds, componentIds, sizePrices or isActive is required',
    });

  const searchSchema = Joi.object({
    name: Joi.string().trim().min(1).optional(),
  });

  const nameParamSchema = Joi.object({
    name: Joi.string().trim().min(1).required().messages({
      'any.required': 'Name parameter is required',
      'string.empty': 'Name parameter cannot be empty',
    }),
  });

  const objectIdSchema = Joi.string().hex().length(24).required().messages({
    'string.hex': 'Invalid ID format',
    'string.length': 'Invalid ID format',
  });

  const validateId = (req, res, next) => {
    const { error } = objectIdSchema.validate(req.params.id);
    if (error) return next(new AppError('Invalid ID format', 400));
    next();
  };

  const validate =
    (schema, source = 'body') =>
    (req, res, next) => {
      try {
        const { error, value } = schema.validate(req[source], {
          abortEarly: false,
          stripUnknown: true,
        });
        if (error) {
          return next(new AppError('Validation failed', 400, joiDetails(error)));
        }
        if (source === 'body') req.body = value;
        next();
      } catch (err) {
        next(err);
      }
    };

  router.get('/', canRead, validate(searchSchema, 'query'), (req, res, next) =>
    controller.list(req, res, next, pizzaRepository),
  );

  router.post('/', canWrite, validate(createSchema), (req, res, next) =>
    controller.create(req, res, next, pizzaRepository),
  );

  router.get('/:id', canRead, validateId, (req, res, next) =>
    controller.getById(req, res, next, pizzaRepository),
  );

  router.get('/name/:name', canRead, validate(nameParamSchema, 'params'), (req, res, next) =>
    controller.getByName(req, res, next, pizzaRepository),
  );

  router.put('/:id', canWrite, validateId, validate(updateSchema), (req, res, next) =>
    controller.update(req, res, next, pizzaRepository),
  );

  return router;
}
