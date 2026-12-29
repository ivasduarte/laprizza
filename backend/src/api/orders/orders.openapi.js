// OpenAPI paths of the BCK12 orders and pizza preparation feed. Merged into openApiSpec.paths.

import { PreparationRole } from '../../domain/pizza-component-type/pizza-component-types.domain.js';

const errorRef = { $ref: '#/components/schemas/Error' };
const json = (schema, examples) => ({
  'application/json': { schema, ...(examples ? { examples } : {}) },
});
const errorExample = (status, code, message, details) => ({
  value: { error: { status, code, message, ...(details ? { details } : {}) } },
});
const error = (description, examples) => ({ description, content: json(errorRef, examples) });

const objectId = { type: 'string', pattern: '^[0-9a-fA-F]{24}$' };
const marker = {
  type: 'string',
  pattern: '^M(0[1-9]|[1-9]\\d)$',
  example: 'M07',
  description:
    'Table delivery marker: uppercase M + 01..99. Says where to deliver; not a table id and not an access credential.',
};

const delivery = {
  type: 'object',
  required: ['type'],
  properties: {
    type: { type: 'string', enum: ['TABLE', 'NON_TABLE'] },
    marker: {
      ...marker,
      description: `${marker.description} Required for TABLE, forbidden otherwise.`,
    },
  },
};

const itemCommand = {
  type: 'object',
  required: ['kind', 'pizzaProductId', 'sizeId', 'quantity'],
  properties: {
    kind: { type: 'string', enum: ['PREDEFINED', 'PERSONALIZED'] },
    pizzaProductId: {
      ...objectId,
      description: 'Product of a predefined pizza (the base recipe for a personalized pizza).',
    },
    sizeId: { ...objectId, description: 'One of the sizes offered for the pizza.' },
    quantity: { type: 'integer', minimum: 1, maximum: 20 },
    componentIds: {
      type: 'array',
      items: objectId,
      description:
        'PERSONALIZED only: the chosen pizza components (no repetitions; component type min/max apply).',
    },
  },
};

const orderCommand = (deliveryRequired) => ({
  type: 'object',
  required: deliveryRequired ? ['delivery', 'items'] : ['items'],
  properties: { delivery, items: { type: 'array', minItems: 1, maxItems: 20, items: itemCommand } },
  example: {
    delivery: { type: 'TABLE', marker: 'M07' },
    items: [
      {
        kind: 'PREDEFINED',
        pizzaProductId: 'de01b000000000000000000b',
        sizeId: 'de01a0000000000000000002',
        quantity: 2,
      },
      {
        kind: 'PERSONALIZED',
        pizzaProductId: 'de01b000000000000000000b',
        sizeId: 'de01a0000000000000000002',
        componentIds: ['de01b0000000000000000001', 'de01b0000000000000000003'],
        quantity: 1,
      },
    ],
  },
});

const ref = { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' } } };

const itemSnapshot = {
  type: 'object',
  description:
    "Order-time snapshot: later catalogue changes never alter it. Price = the predefined pizza's own price for the size (ADR-0062) or, without one and for personalized pizzas, the sum of the component size prices (ADR-0060).",
  properties: {
    index: { type: 'integer' },
    kind: { type: 'string', enum: ['PREDEFINED', 'PERSONALIZED'] },
    quantity: { type: 'integer' },
    pizza: {
      type: 'object',
      properties: { productId: { type: 'string' }, name: { type: 'string' } },
    },
    size: ref,
    components: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          typeId: { type: 'string' },
          typeName: { type: 'string' },
          assemblyOrder: { type: 'integer' },
          stockUnits: {
            type: 'integer',
            nullable: true,
            description: 'Abstract stock units for the size.',
          },
          price: { type: 'number' },
        },
      },
    },
    allergens: { type: 'array', items: ref },
    unitPrice: { type: 'number' },
    lineTotal: { type: 'number' },
  },
};

const orderMenu = {
  type: 'object',
  description:
    'Orderable catalogue for building an order. A guide only: every quote and submission is validated and priced again by the back end.',
  properties: {
    pizzas: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          productId: { type: 'string', description: 'pizzaProductId of an order item.' },
          name: { type: 'string' },
          description: { type: 'string' },
          defaultComponentIds: {
            type: 'array',
            items: { type: 'string' },
            description: 'Base recipe; the starting point of a personalized pizza.',
          },
          unavailableComponents: {
            type: 'array',
            description:
              'Components of the recipe that cannot be ordered now. Empty when the recipe is complete.',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                name: {
                  type: 'string',
                  nullable: true,
                  description: 'null when the component no longer exists.',
                },
              },
            },
          },
          allergens: { type: 'array', items: ref },
          sizes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                sizeId: { type: 'string' },
                name: { type: 'string' },
                price: {
                  type: 'number',
                  nullable: true,
                  description:
                    'Price of the predefined recipe for the size; null when a default component has no price for it.',
                },
              },
            },
          },
        },
      },
    },
    componentTypes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          assemblyOrder: { type: 'integer' },
          minQuantity: { type: 'integer' },
          maxQuantity: { type: 'integer', nullable: true },
          preparationRole: {
            type: 'string',
            enum: [...Object.values(PreparationRole), null],
            nullable: true,
            description:
              'What the kitchen prepares with it; null for a type without preparation rules, which cannot be planned or simulated.',
          },
        },
      },
    },
    components: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          typeId: { type: 'string' },
          allergens: { type: 'array', items: ref },
          prices: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                sizeId: { type: 'string' },
                price: { type: 'number' },
                stockUnits: {
                  type: 'integer',
                  nullable: true,
                  description:
                    'Abstract stock units for the size; for a dough, the dough units of the timing rules. null when not defined.',
                },
              },
            },
          },
        },
      },
    },
    currency: { type: 'string', example: 'EUR' },
  },
};

const order = {
  type: 'object',
  properties: {
    id: { type: 'string', description: 'Immutable order (and table-service group) id.' },
    status: {
      type: 'string',
      enum: ['CONFIRMED', 'IN_PREPARATION', 'READY', 'SERVED', 'CANCELLED'],
    },
    submission: {
      type: 'object',
      description: 'The accepted client submission is the confirmation (no staff step).',
      properties: {
        status: { type: 'string', enum: ['ACCEPTED'] },
        submittedAt: { type: 'string', format: 'date-time' },
      },
    },
    confirmedAt: { type: 'string', format: 'date-time' },
    owner: { type: 'object', properties: { type: { type: 'string', enum: ['ACCOUNT', 'GUEST'] } } },
    deliveryType: { type: 'string', enum: ['TABLE', 'NON_TABLE'] },
    deliveryMarker: { ...marker, nullable: true },
    group: {
      type: 'object',
      properties: { kind: { type: 'string', enum: ['ORDER'] }, id: { type: 'string' } },
    },
    items: { type: 'array', items: itemSnapshot },
    total: { type: 'number' },
    currency: { type: 'string', example: 'EUR' },
    pizzas: {
      type: 'array',
      description: 'One work item per pizza (quantities expanded).',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '6751c0f2a1b2c3d4e5f60718-1-2' },
          itemIndex: { type: 'integer' },
          unitIndex: { type: 'integer' },
          acceptanceSeq: { type: 'integer' },
          status: { type: 'string', enum: ['QUEUED', 'IN_PROGRESS', 'COMPLETED'] },
        },
      },
    },
  },
};

const validation400 = error(
  'VALIDATION_ERROR: Joi types (string.pattern.base, any.required, ...) or business types: itemNotPizza, pizzaUnavailable, sizeNotAllowed, sizeUnavailable, componentsInvalid, componentSizeNotConfigured, quantityInvalid, tooManyPizzas, markerInvalid.',
  {
    sizeNotAllowed: errorExample(400, 'VALIDATION_ERROR', 'Validation failed.', [
      {
        field: 'items.0.sizeId',
        type: 'sizeNotAllowed',
        message: 'This size is not offered for the pizza.',
      },
    ]),
  },
);
const unauthorized = error('Invalid or expired access token (an absent token means Guest).');

export const ordersPaths = {
  '/orders/menu': {
    get: {
      tags: ['Orders'],
      summary: 'Order menu (Guest, Customer)',
      description:
        'Active and sellable pizzas with their active sizes and recipe price, and the active pizza components by type, so a client can build predefined and personalized pizzas. Read-only; no customer data.',
      responses: {
        200: { description: 'Order menu.', content: json(orderMenu) },
        401: unauthorized,
      },
    },
  },
  '/orders/quote': {
    post: {
      tags: ['Orders'],
      summary: 'Quote an order (Guest, Customer)',
      description:
        'Validates the pizzas and returns their snapshot and price. Creates nothing, reserves no marker, consumes no stock.',
      requestBody: { required: true, content: json(orderCommand(false)) },
      responses: {
        200: {
          description: 'Quote.',
          content: json({
            type: 'object',
            properties: {
              items: { type: 'array', items: itemSnapshot },
              total: { type: 'number' },
              currency: { type: 'string' },
              quotedAt: { type: 'string', format: 'date-time' },
            },
          }),
        },
        400: validation400,
        401: unauthorized,
      },
    },
  },
  '/orders': {
    post: {
      tags: ['Orders'],
      summary: 'Submit (= confirm) an order (Guest, Customer)',
      description:
        'The accepted client submission confirms the order: confirmation time recorded, table marker reserved atomically, every pizza enqueued with a monotonic acceptance sequence. Idempotent by Idempotency-Key: a retry returns the same order (200) without a new reservation nor a new confirmation time. Stock is not changed (deducted when a pizza starts, BCK16). Guests receive guestToken: send it in X-Order-Token to read the order.',
      parameters: [
        {
          name: 'Idempotency-Key',
          in: 'header',
          required: true,
          schema: { type: 'string', format: 'uuid' },
          description: 'UUID generated once per order draft and reused on retries.',
        },
      ],
      requestBody: { required: true, content: json(orderCommand(true)) },
      responses: {
        201: {
          description: 'Order confirmed.',
          content: json({
            type: 'object',
            properties: {
              order,
              guestToken: {
                type: 'string',
                description: 'Guests only. Shown on each response of this submission.',
              },
            },
          }),
        },
        200: {
          description: 'Retry of an accepted submission: the same order.',
          content: json({ type: 'object', properties: { order, guestToken: { type: 'string' } } }),
        },
        400: {
          ...validation400,
          description: `${validation400.description} IDEMPOTENCY_KEY_REQUIRED when the header is missing or not a UUID.`,
        },
        401: unauthorized,
        409: error(
          'The marker is used by an unfinished order, or the Idempotency-Key was used for another submission.',
          {
            markerInUse: errorExample(
              409,
              'ORDER_MARKER_IN_USE',
              'Delivery marker M07 is in use by another order.',
              [{ field: 'delivery.marker', type: 'markerInUse', message: 'Marker in use.' }],
            ),
            keyReused: errorExample(
              409,
              'IDEMPOTENCY_KEY_REUSED',
              'This Idempotency-Key was already used for a different order submission.',
            ),
          },
        ),
      },
    },
    get: {
      tags: ['Orders'],
      summary: 'List orders (EMPLOYEE, MANAGER)',
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: 'status',
          in: 'query',
          schema: {
            type: 'string',
            enum: ['CONFIRMED', 'IN_PREPARATION', 'READY', 'SERVED', 'CANCELLED'],
          },
        },
        { name: 'marker', in: 'query', schema: marker },
      ],
      responses: {
        200: {
          description: 'Most recent first (max 100).',
          content: json({ type: 'array', items: order }),
        },
        400: error('Invalid filter.'),
        401: unauthorized,
        403: error('Only staff.'),
      },
    },
  },
  '/orders/mine': {
    get: {
      tags: ['Orders'],
      summary: 'Orders of the signed-in account',
      security: [{ BearerAuth: [] }],
      responses: {
        200: {
          description: 'Most recent first (max 100).',
          content: json({ type: 'array', items: order }),
        },
        401: unauthorized,
      },
    },
  },
  '/orders/{id}': {
    get: {
      tags: ['Orders'],
      summary: 'One order (owner, guest with X-Order-Token, or staff)',
      parameters: [
        { name: 'id', in: 'path', required: true, schema: objectId },
        {
          name: 'X-Order-Token',
          in: 'header',
          schema: { type: 'string' },
          description: 'Guest order token from the submission.',
        },
      ],
      responses: {
        200: { description: 'Order.', content: json(order) },
        400: error('Invalid id.'),
        401: unauthorized,
        404: error('Not found, or not yours (guessed ids reveal nothing).', {
          notFound: errorExample(404, 'ORDER_NOT_FOUND', 'Order not found.'),
        }),
      },
    },
  },
  '/pizza-queue': {
    get: {
      tags: ['Orders'],
      summary: 'Pizza preparation feed (EMPLOYEE, MANAGER)',
      description:
        'One row per confirmed pizza, by acceptance sequence (arrival; the AI plan decides the processing order). Read-only: polling never enqueues a pizza. No customer data.',
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: 'status',
          in: 'query',
          schema: { type: 'string', default: 'QUEUED', example: 'QUEUED,IN_PROGRESS' },
          description: 'Comma-separated: QUEUED, IN_PROGRESS.',
        },
      ],
      responses: {
        200: {
          description: 'Pizza work items.',
          content: json({
            type: 'array',
            items: {
              type: 'object',
              properties: {
                workItemId: { type: 'string' },
                acceptanceSeq: { type: 'integer' },
                enqueuedAt: { type: 'string', format: 'date-time' },
                status: { type: 'string' },
                order: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    confirmedAt: { type: 'string', format: 'date-time' },
                    deliveryType: { type: 'string' },
                    deliveryMarker: { ...marker, nullable: true },
                    markerAssignment: {
                      type: 'object',
                      nullable: true,
                      description:
                        'Assignment of the delivery marker to this order: still assigned while releasedAt is null. Null without a marker (NON_TABLE).',
                      properties: {
                        code: marker,
                        assignedAt: { type: 'string', format: 'date-time' },
                        releasedAt: { type: 'string', format: 'date-time', nullable: true },
                      },
                    },
                  },
                },
                group: {
                  type: 'object',
                  properties: { kind: { type: 'string' }, id: { type: 'string' } },
                },
                item: {
                  type: 'object',
                  description: 'Item snapshot without prices, plus index/unitIndex.',
                  properties: {
                    index: { type: 'integer' },
                    unitIndex: { type: 'integer' },
                    kind: { type: 'string', enum: ['PREDEFINED', 'PERSONALIZED'] },
                    pizza: {
                      type: 'object',
                      properties: { productId: { type: 'string' }, name: { type: 'string' } },
                    },
                    size: ref,
                    components: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          name: { type: 'string' },
                          typeId: { type: 'string' },
                          typeName: { type: 'string' },
                          assemblyOrder: { type: 'integer' },
                          stockUnits: { type: 'integer', nullable: true },
                          role: {
                            type: 'string',
                            enum: ['DOUGH', 'SAUCE', 'CHEESE', 'TOPPING'],
                            nullable: true,
                            description:
                              'Preparation role from the system key of the component type (AI07); null for a custom type.',
                          },
                        },
                      },
                    },
                    allergens: { type: 'array', items: ref },
                  },
                },
              },
            },
          }),
        },
        400: error('Invalid status filter.'),
        401: unauthorized,
        403: error('Only staff.'),
      },
    },
  },
};
