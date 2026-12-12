import { Router } from 'express';
import Joi from 'joi';
import { AppError } from '../../application/app-error.js';
import { joiDetails } from '../middleware/joi-details.js';
import { requireAuthenticated, requirePermission } from '../middleware/authorization.middleware.js';
import { Permission } from '../../domain/auth/permissions.domain.js';
import { MARKER_PATTERN } from '../../domain/orders/delivery-marker.domain.js';
import {
  ItemKind,
  MAX_QUANTITY_PER_ITEM,
  OrderStatus,
  WorkItemStatus,
} from '../../domain/orders/order.domain.js';
import { createOrderService } from '../../application/orders/order.service.js';
import { createPizzaQueueService } from '../../application/orders/pizza-queue.service.js';
import { createGuestOrderTokens } from '../../infrastructure/orders/guest-order-token.js';
import * as defaultOrderRepository from '../../infrastructure/orders/order.repository.js';
import * as defaultMarkerRepository from '../../infrastructure/orders/delivery-marker.repository.js';
import * as defaultCounterRepository from '../../infrastructure/orders/counter.repository.js';
import * as defaultCatalogueRepository from '../../infrastructure/orders/order-catalogue.repository.js';
import * as defaultTypeRepository from '../../infrastructure/pizza-component-type/pizza-component-type.repository.js';
import * as controller from './orders.controller.js';

export const IDEMPOTENCY_HEADER = 'Idempotency-Key';
const MAX_ITEMS = 20;
const MAX_COMPONENTS = 30;

const objectId = Joi.string().hex().length(24);

const itemSchema = Joi.object({
  kind: Joi.string()
    .valid(...Object.values(ItemKind))
    .required(),
  pizzaProductId: objectId.required(),
  sizeId: objectId.required(),
  quantity: Joi.number().integer().min(1).max(MAX_QUANTITY_PER_ITEM).required(),
  // Personalized pizzas: the chosen components. Predefined pizzas use their default recipe.
  componentIds: Joi.when('kind', {
    is: ItemKind.PERSONALIZED,
    then: Joi.array().items(objectId).min(1).max(MAX_COMPONENTS).required(),
    otherwise: Joi.forbidden(),
  }),
});

const deliverySchema = Joi.object({
  type: Joi.string().valid('TABLE', 'NON_TABLE').required(),
  // Same rule as the SPA: uppercase M + 01..99, no trimming nor case conversion.
  marker: Joi.when('type', {
    is: 'TABLE',
    then: Joi.string().pattern(MARKER_PATTERN).required().messages({
      'string.pattern.base': 'Delivery marker must be M01 to M99',
    }),
    otherwise: Joi.forbidden(),
  }),
});

const itemsSchema = Joi.array().items(itemSchema).min(1).max(MAX_ITEMS).required();
const submitSchema = Joi.object({ delivery: deliverySchema.required(), items: itemsSchema });
// Drafts and quotes never reserve markers; the delivery is optional here.
const quoteSchema = Joi.object({ delivery: deliverySchema.optional(), items: itemsSchema });

const listQuerySchema = Joi.object({
  status: Joi.string().valid(...Object.values(OrderStatus)),
  marker: Joi.string().pattern(MARKER_PATTERN),
});

const queueStatuses = [WorkItemStatus.QUEUED, WorkItemStatus.IN_PROGRESS];
const queueQuerySchema = Joi.object({
  status: Joi.string()
    .pattern(new RegExp(`^(${queueStatuses.join('|')})(,(${queueStatuses.join('|')}))*$`))
    .default(WorkItemStatus.QUEUED),
});

const validationError = (error) =>
  new AppError('Validation failed.', 400, joiDetails(error), 'VALIDATION_ERROR');

/** Validates the body; unknown fields (e.g. a price sent by the client) are discarded. */
const validateBody = (schema) => (req, _res, next) => {
  const { error, value } = schema.validate(req.body ?? {}, {
    abortEarly: false,
    stripUnknown: true,
  });
  if (error) return next(validationError(error));
  req.orderCommand = value;
  next();
};

function requireIdempotencyKey(req, _res, next) {
  const key = req.get(IDEMPOTENCY_HEADER);
  if (Joi.string().guid().required().validate(key).error) {
    return next(
      new AppError(
        `Header ${IDEMPOTENCY_HEADER} (a UUID generated once per order draft) is required.`,
        400,
        null,
        'IDEMPOTENCY_KEY_REQUIRED',
      ),
    );
  }
  req.submissionKey = key.toLowerCase();
  next();
}

function validateOrderId(req, _res, next) {
  if (objectId.validate(req.params.id).error) return next(new AppError('Invalid ID format', 400));
  next();
}

const validateQuery = (schema, target) => (req, _res, next) => {
  const { error, value } = schema.validate({ ...req.query }, { abortEarly: false });
  if (error) return next(validationError(error));
  req[target] = value;
  next();
};

function defaultOrderService(deps) {
  return createOrderService({
    orderRepository: deps.orderRepository ?? defaultOrderRepository,
    markerRepository: deps.deliveryMarkerRepository ?? defaultMarkerRepository,
    counterRepository: deps.counterRepository ?? defaultCounterRepository,
    catalogueRepository: deps.orderCatalogueRepository ?? defaultCatalogueRepository,
    guestTokens: createGuestOrderTokens({ secret: deps.guestTokenSecret }),
  });
}

/**
 * BCK12 order routes (mounted at /orders).
 * - Guests and Customers (orders:create): read the order menu, quote and submit their own orders.
 * - GET /orders/:id (orders:read:own): owner, guest with X-Order-Token, or staff; else 404.
 * - Staff (orders:read): internal order view.
 *
 * @param {{orderService?: object, guestTokenSecret?: string, orderRepository?: object,
 *   deliveryMarkerRepository?: object, counterRepository?: object, orderCatalogueRepository?: object}} [deps]
 */
export default function ordersRouterFactory(deps = {}) {
  const orderService = deps.orderService ?? defaultOrderService(deps);
  const router = Router();
  const canCreate = requirePermission(Permission.ORDERS_CREATE);

  router.get('/menu', canCreate, (req, res, next) => controller.menu(req, res, next, orderService));
  router.post('/quote', canCreate, validateBody(quoteSchema), (req, res, next) =>
    controller.quote(req, res, next, orderService),
  );
  router.post('/', canCreate, requireIdempotencyKey, validateBody(submitSchema), (req, res, next) =>
    controller.submit(req, res, next, orderService),
  );
  router.get('/mine', requireAuthenticated, (req, res, next) =>
    controller.listMine(req, res, next, orderService),
  );
  router.get(
    '/',
    requirePermission(Permission.ORDERS_READ),
    validateQuery(listQuerySchema, 'orderFilters'),
    (req, res, next) => controller.list(req, res, next, orderService),
  );
  router.get(
    '/:id',
    requirePermission(Permission.ORDERS_READ_OWN),
    validateOrderId,
    (req, res, next) => controller.getById(req, res, next, orderService),
  );
  return router;
}

/** BCK12 pizza preparation feed (mounted at /pizza-queue). Staff only. */
export function pizzaQueueRouterFactory(deps = {}) {
  const pizzaQueueService =
    deps.pizzaQueueService ??
    createPizzaQueueService({
      orderRepository: deps.orderRepository ?? defaultOrderRepository,
      pizzaComponentTypeRepository: deps.pizzaComponentTypeRepository ?? defaultTypeRepository,
    });
  const router = Router();
  router.get(
    '/',
    requirePermission(Permission.ORDERS_QUEUE_READ),
    validateQuery(queueQuerySchema, 'queueQuery'),
    (req, res, next) => {
      req.queueFilters = { statuses: req.queueQuery.status.split(',') };
      controller.listQueue(req, res, next, pizzaQueueService);
    },
  );
  return router;
}
