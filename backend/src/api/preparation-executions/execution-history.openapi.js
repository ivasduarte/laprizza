import { OrderStatus, WorkItemStatus } from '../../domain/orders/order.domain.js';
import {
  CORRECTABLE_FIELDS,
  MAX_CORRECTION_REASON_LENGTH,
} from '../../domain/preparation-execution/execution-correction.domain.js';
import {
  DEFAULT_PAGE_SIZE,
  HISTORY_STATUSES,
  MAX_PAGE,
  MAX_PAGE_SIZE,
} from './execution-history.routes.js';
import {
  activity,
  departures,
  error,
  executionId,
  idempotencyKeyParameter,
  json,
  nullableSeconds,
  nullableTime,
  workItemId,
  workItemIdParameter,
} from './preparation-executions.openapi.js';

const time = (description) => ({ type: 'string', format: 'date-time', description });
const correctedValue = {
  description: 'A time (ISO 8601), a resource id or a slot number, according to the field.',
  oneOf: [{ type: 'string' }, { type: 'integer' }],
};

const correction = {
  type: 'object',
  required: ['correctedAt', 'correctedBy', 'reason', 'changes'],
  properties: {
    correctedAt: time('Server clock.'),
    correctedBy: { type: 'string', description: 'Authenticated Manager.' },
    reason: { type: 'string' },
    changes: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        required: ['field', 'from', 'to'],
        properties: {
          field: { type: 'string', enum: [...CORRECTABLE_FIELDS] },
          from: correctedValue,
          to: correctedValue,
        },
      },
    },
  },
};

const historyEntry = {
  type: 'object',
  required: [
    'id',
    'workItemId',
    'status',
    'planVersion',
    'departures',
    'departureReason',
    'activities',
    'queuedSeconds',
    'waitingSeconds',
    'completedAt',
    'completedBy',
    'readiness',
    'item',
    'order',
    'revision',
    'corrections',
  ],
  properties: {
    id: executionId,
    workItemId,
    status: { type: 'string', enum: [...HISTORY_STATUSES] },
    planVersion: { type: 'integer', description: 'Version of the Active plan at the start.' },
    departures,
    departureReason: { type: 'string', nullable: true },
    activities: {
      type: 'array',
      minItems: 2,
      maxItems: 2,
      items: activity,
      description:
        'The assembly and then the cooking, with durations and differences from the plan.',
    },
    queuedSeconds: { type: 'integer', description: 'Client submission to start of the assembly.' },
    waitingSeconds: nullableSeconds(
      'Client submission to end of the cooking; null until the cooking ends.',
    ),
    completedAt: nullableTime('Server clock. null until the pizza is completed.'),
    completedBy: { type: 'string', nullable: true, description: 'Authenticated user.' },
    readiness: {
      type: 'object',
      required: ['pizzaReady', 'orderReady', 'orderServed'],
      properties: {
        pizzaReady: { type: 'boolean', description: 'This pizza is COMPLETED.' },
        orderReady: { type: 'boolean', description: 'Every pizza of the order is COMPLETED.' },
        orderServed: {
          type: 'boolean',
          description: 'The order is SERVED. Physical serving is outside the model.',
        },
      },
    },
    item: {
      type: 'object',
      required: ['index', 'unitIndex', 'status', 'pizza', 'size'],
      properties: {
        index: { type: 'integer' },
        unitIndex: { type: 'integer' },
        status: {
          type: 'string',
          enum: [OrderStatus.CONFIRMED, OrderStatus.IN_PREPARATION, OrderStatus.READY],
          description: 'Derived from the pizzas of this order item.',
        },
        pizza: { type: 'string' },
        size: { type: 'string' },
      },
    },
    order: {
      type: 'object',
      required: [
        'id',
        'status',
        'confirmedAt',
        'readyAt',
        'waitingSeconds',
        'deliveryType',
        'markerAssignment',
      ],
      properties: {
        id: { type: 'string' },
        status: { type: 'string', enum: Object.values(OrderStatus) },
        confirmedAt: time('Client submission.'),
        readyAt: nullableTime('Completion of the last pizza; null while one is unfinished.'),
        waitingSeconds: nullableSeconds(
          'Client submission to end of the last cooking; null while a pizza is unfinished.',
        ),
        deliveryType: { type: 'string', enum: ['TABLE', 'NON_TABLE'] },
        markerAssignment: {
          type: 'object',
          nullable: true,
          description: 'null for a non-table order. Kept after the marker is released.',
          required: ['code', 'assignedAt', 'releasedAt'],
          properties: {
            code: { type: 'string', example: 'M07' },
            assignedAt: time('Client submission.'),
            releasedAt: nullableTime('Completion of the last pizza.'),
          },
        },
      },
    },
    revision: { type: 'integer', minimum: 0, description: 'Number of corrections made so far.' },
    corrections: { type: 'array', items: correction, description: 'Oldest first.' },
  },
};

/** What a completion answers: no waiting times, departures nor corrections, which are history. */
const HISTORY_ONLY = [
  'departures',
  'departureReason',
  'queuedSeconds',
  'waitingSeconds',
  'revision',
  'corrections',
];
const completedPizza = {
  type: 'object',
  required: historyEntry.required.filter((name) => !HISTORY_ONLY.includes(name)),
  properties: {
    ...Object.fromEntries(
      Object.entries(historyEntry.properties).filter(([name]) => !HISTORY_ONLY.includes(name)),
    ),
    order: {
      ...historyEntry.properties.order,
      required: historyEntry.properties.order.required.filter((name) => name !== 'waitingSeconds'),
      properties: Object.fromEntries(
        Object.entries(historyEntry.properties.order.properties).filter(
          ([name]) => name !== 'waitingSeconds',
        ),
      ),
    },
  },
};

export const executionHistorySchemas = {
  ExecutionHistoryEntry: historyEntry,
  PizzaCompletion: completedPizza,
};
const completionRef = { $ref: '#/components/schemas/PizzaCompletion' };
const historyEntryRef = { $ref: '#/components/schemas/ExecutionHistoryEntry' };
const executionIdParameter = {
  name: 'executionId',
  in: 'path',
  required: true,
  schema: executionId,
};
const query = (name, schema, description) => ({ name, in: 'query', schema, description });
const REFUSED = 'Nothing changed, and details.execution has the current execution';

export const executionHistoryPaths = {
  '/pizza-queue/{workItemId}/complete': {
    post: {
      tags: ['Orders'],
      summary: 'Complete one pizza (EMPLOYEE, MANAGER)',
      description:
        'Moves the pizza to COMPLETED (pizza-ready) after its assembly and its cooking have ended. ' +
        'With the last pizza, the order becomes READY and its delivery marker is released. ' +
        'The time comes from the server clock and the user from the session.',
      security: [{ BearerAuth: [] }],
      parameters: [workItemIdParameter, idempotencyKeyParameter],
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          required: ['executionId'],
          additionalProperties: false,
          properties: {
            executionId: { ...executionId, description: 'Execution the client is looking at.' },
          },
        }),
      },
      responses: {
        200: {
          description: 'Pizza completed, or a retry of it: the current execution.',
          content: json(completionRef),
        },
        400: error(
          'Invalid id, VALIDATION_ERROR (unknown fields included) or IDEMPOTENCY_KEY_REQUIRED.',
        ),
        401: error('No valid session.'),
        403: error('Only staff (preparations:progress).'),
        404: error('PIZZA_NOT_FOUND.'),
        409: error(
          `${REFUSED}: PIZZA_NOT_STARTED or EXECUTION_NOT_RECORDED (execution null), EXECUTION_MISMATCH, EXECUTION_CHANGED, PIZZA_ALREADY_COMPLETED, ORDER_NOT_IN_PREPARATION, INVALID_CHRONOLOGY or ACTIVITIES_NOT_FINISHED (with details.pendingStages). Without the execution: IDEMPOTENCY_KEY_REUSED.`,
        ),
      },
    },
  },
  '/preparation-executions': {
    get: {
      tags: ['Orders'],
      summary: 'Execution history (MANAGER)',
      description:
        'Started pizzas, the most recent start first, with waiting time, activity durations and differences from the plan. It records nothing.',
      security: [{ BearerAuth: [] }],
      parameters: [
        query('from', { type: 'string', format: 'date-time' }, 'Started at or after this time.'),
        query('to', { type: 'string', format: 'date-time' }, 'Started before this time.'),
        query('orderId', { type: 'string', pattern: '^[0-9a-f]{24}$' }, 'Order.'),
        query(
          'resourceId',
          { type: 'string', minLength: 1, maxLength: 100 },
          'Assembly employee or oven really used.',
        ),
        query('status', { type: 'string', enum: [...HISTORY_STATUSES] }, 'Execution state.'),
        query('page', { type: 'integer', minimum: 1, maximum: MAX_PAGE, default: 1 }, 'Page.'),
        query(
          'pageSize',
          { type: 'integer', minimum: 1, maximum: MAX_PAGE_SIZE, default: DEFAULT_PAGE_SIZE },
          'Executions per page.',
        ),
      ],
      responses: {
        200: {
          description: 'One page of the history.',
          content: json({
            type: 'object',
            required: ['items', 'page', 'pageSize', 'total'],
            properties: {
              items: { type: 'array', items: historyEntryRef },
              page: { type: 'integer' },
              pageSize: { type: 'integer' },
              total: { type: 'integer', description: 'Executions that match the filters.' },
            },
          }),
        },
        400: error('VALIDATION_ERROR: a time without offset, "to" not later than "from", ...'),
        401: error('No valid session.'),
        403: error('Only the Manager (executions:read).'),
      },
    },
  },
  '/preparation-executions/{executionId}': {
    get: {
      tags: ['Orders'],
      summary: 'One execution of the history (MANAGER)',
      security: [{ BearerAuth: [] }],
      parameters: [executionIdParameter],
      responses: {
        200: { description: 'The execution.', content: json(historyEntryRef) },
        400: error('Invalid id.'),
        401: error('No valid session.'),
        403: error('Only the Manager (executions:read).'),
        404: error('EXECUTION_NOT_FOUND.'),
      },
    },
  },
  '/preparation-executions/{executionId}/corrections': {
    post: {
      tags: ['Orders'],
      summary: 'Correct a completed execution (MANAGER)',
      description:
        'The only way to change a completed execution. The old and new values, the reason, the user and the time are kept in the execution, and the differences from the plan are calculated again. The saved plan, the pizza, the order and the delivery marker do not change.',
      security: [{ BearerAuth: [] }],
      parameters: [executionIdParameter, idempotencyKeyParameter],
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          required: ['revision', 'reason'],
          additionalProperties: false,
          description: 'At least one of assembly and cooking, with only the fields to correct.',
          properties: {
            revision: {
              type: 'integer',
              minimum: 0,
              description: 'Revision the user has seen; another one is 409 EXECUTION_CHANGED.',
            },
            reason: { type: 'string', minLength: 1, maxLength: MAX_CORRECTION_REASON_LENGTH },
            assembly: {
              type: 'object',
              additionalProperties: false,
              minProperties: 1,
              properties: {
                employeeId: { type: 'string', minLength: 1, maxLength: 100 },
                startedAt: time('With an explicit offset.'),
                endedAt: time('With an explicit offset.'),
              },
            },
            cooking: {
              type: 'object',
              additionalProperties: false,
              minProperties: 1,
              properties: {
                ovenId: { type: 'string', minLength: 1, maxLength: 100 },
                slot: { type: 'integer', minimum: 1 },
                startedAt: time('With an explicit offset.'),
                endedAt: time('With an explicit offset.'),
              },
            },
          },
        }),
      },
      responses: {
        200: {
          description: 'Execution corrected, or a retry of it: the current execution.',
          content: json(historyEntryRef),
        },
        400: error(
          'Invalid id, VALIDATION_ERROR (unknown fields included) or IDEMPOTENCY_KEY_REQUIRED.',
        ),
        401: error('No valid session.'),
        403: error('Only the Manager (executions:correct).'),
        404: error('EXECUTION_NOT_FOUND.'),
        409: error(
          `${REFUSED}: ${WorkItemStatus.IN_PROGRESS} pizza (PIZZA_NOT_COMPLETED), another revision (EXECUTION_CHANGED) or INVALID_CHRONOLOGY. Without the execution: IDEMPOTENCY_KEY_REUSED.`,
        ),
        422: error(
          `${REFUSED}: CORRECTION_WITHOUT_CHANGES, EMPLOYEE_NOT_FOUND, OVEN_NOT_FOUND or OVEN_SLOT_NOT_FOUND.`,
        ),
      },
    },
  },
};
