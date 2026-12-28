import { PreparationStage } from '../../domain/kitchen-configuration/kitchen-configuration.domain.js';
import {
  ActivityStatus,
  ResourceDifference,
} from '../../domain/preparation-execution/activity-progress.domain.js';
import {
  Departure,
  MAX_DEPARTURE_REASON_LENGTH,
} from '../../domain/preparation-execution/preparation-execution.domain.js';

export const errorRef = { $ref: '#/components/schemas/Error' };
export const json = (schema, examples) => ({
  'application/json': { schema, ...(examples ? { examples } : {}) },
});
const example = (status, code, message, details) => ({
  value: { error: { status, code, message, ...(details ? { details } : {}) } },
});
export const error = (description, examples) => ({ description, content: json(errorRef, examples) });

export const workItemId = {
  type: 'string',
  pattern: '^[0-9a-f]{24}-[1-9]\\d*-[1-9]\\d*$',
  example: '6b0a3e2f8c1d4e5f6a7b8c9d-1-1',
};
export const departures = {
  type: 'array',
  items: { type: 'string', enum: Object.values(Departure) },
  description: 'Differences from the Active plan; empty when it was followed.',
};

const execution = {
  type: 'object',
  required: [
    'id',
    'workItemId',
    'planVersion',
    'startedAt',
    'startedBy',
    'employeeId',
    'departures',
    'reason',
  ],
  properties: {
    id: { type: 'string' },
    workItemId,
    planVersion: { type: 'integer', description: 'Version of the Active plan at the start.' },
    startedAt: { type: 'string', format: 'date-time', description: 'Server clock.' },
    startedBy: { type: 'string', description: 'Authenticated user who started the pizza.' },
    employeeId: { type: 'string', description: 'Assembly employee who prepares the pizza.' },
    departures,
    reason: { type: 'string', nullable: true, description: 'null without departures.' },
  },
};

export const workItemIdParameter = { name: 'workItemId', in: 'path', required: true, schema: workItemId };
export const idempotencyKeyParameter = {
  name: 'Idempotency-Key',
  in: 'header',
  required: true,
  schema: { type: 'string', format: 'uuid' },
  description:
    'UUID generated once per request and reused on its retries. Scoped to the pizza: the same key with another body or user is 409 IDEMPOTENCY_KEY_REUSED.',
};
export const executionId = {
  type: 'string',
  pattern: '^[0-9a-f]{24}$',
  example: '6750a1b2c3d4e5f6a7b8c950',
};
export const nullableTime = (description) => ({
  type: 'string',
  format: 'date-time',
  nullable: true,
  description,
});
export const nullableSeconds = (description) => ({ type: 'integer', nullable: true, description });

export const activity = {
  type: 'object',
  required: [
    'operationId',
    'stage',
    'status',
    'resource',
    'startedAt',
    'startedBy',
    'endedAt',
    'endedBy',
    'planVersion',
    'differences',
  ],
  properties: {
    operationId: { type: 'string', example: '6750a1b2c3d4e5f6a7b8c950:cooking' },
    stage: { type: 'string', enum: [PreparationStage.ASSEMBLY, PreparationStage.COOKING] },
    status: { type: 'string', enum: Object.values(ActivityStatus) },
    resource: {
      type: 'object',
      nullable: true,
      description:
        'Resource really used: employeeId in the assembly, ovenId and slot in the cooking. null before the start.',
      properties: {
        employeeId: { type: 'string' },
        ovenId: { type: 'string' },
        slot: { type: 'integer', minimum: 1 },
      },
    },
    startedAt: nullableTime('Server clock.'),
    startedBy: { type: 'string', nullable: true, description: 'Authenticated user.' },
    endedAt: nullableTime('Server clock. null while the activity is open.'),
    endedBy: { type: 'string', nullable: true, description: 'Authenticated user.' },
    planVersion: {
      type: 'integer',
      nullable: true,
      description:
        'Plan version the activity is compared with: the one of the start of the pizza in the assembly, the Active one when it started in the cooking.',
    },
    differences: {
      type: 'object',
      nullable: true,
      description:
        'Actual versus planned, in whole seconds. null until the assembly ends or the cooking starts. The saved plan is never changed.',
      required: [
        'startDelaySeconds',
        'endDelaySeconds',
        'plannedDurationSeconds',
        'actualDurationSeconds',
        'resources',
      ],
      properties: {
        startDelaySeconds: { type: 'integer', description: 'Positive when late.' },
        endDelaySeconds: nullableSeconds('Positive when late; null while the activity is open.'),
        plannedDurationSeconds: { type: 'integer' },
        actualDurationSeconds: nullableSeconds('null while the activity is open.'),
        resources: {
          type: 'array',
          items: { type: 'string', enum: Object.values(ResourceDifference) },
          description: 'Resource used instead of the planned one; empty when it was the same.',
        },
      },
    },
  },
};

const progress = {
  type: 'object',
  required: ['id', 'workItemId', 'planVersion', 'activities', 'completedAt'],
  properties: {
    id: executionId,
    workItemId,
    planVersion: { type: 'integer', description: 'Version of the Active plan at the start.' },
    activities: {
      type: 'array',
      minItems: 2,
      maxItems: 2,
      items: activity,
      description: 'The assembly and then the cooking.',
    },
    completedAt: nullableTime('Server clock. null until the pizza is completed.'),
  },
};

/** Named schema: the read and the three events answer with it. */
export const preparationExecutionsSchemas = { PizzaExecutionProgress: progress };
const progressRef = { $ref: '#/components/schemas/PizzaExecutionProgress' };

const PROGRESS_REFUSED =
  'Stale or conflicting event, and nothing changed. details.execution has the current execution';

/** One progress event of a started pizza (BCK17). */
const progressEvent = ({ summary, description, properties = {}, conflicts, unprocessable }) => ({
  post: {
    tags: ['Orders'],
    summary: `${summary} (EMPLOYEE, MANAGER)`,
    description: `${description} The time comes from the server clock and the user from the session. The pizza status, the order, the stock and the saved plan are not changed.`,
    security: [{ BearerAuth: [] }],
    parameters: [workItemIdParameter, idempotencyKeyParameter],
    requestBody: {
      required: true,
      content: json({
        type: 'object',
        required: ['executionId', ...Object.keys(properties)],
        additionalProperties: false,
        properties: {
          executionId: { ...executionId, description: 'Execution the client is reporting on.' },
          ...properties,
        },
      }),
    },
    responses: {
      200: {
        description: 'Event recorded, or a retry of it: the current execution.',
        content: json(progressRef),
      },
      400: error(
        'Invalid id, VALIDATION_ERROR (unknown fields included) or IDEMPOTENCY_KEY_REQUIRED.',
      ),
      401: error('No valid session.'),
      403: error('Only staff (preparations:progress).'),
      404: error('PIZZA_NOT_FOUND.'),
      409: error(
        `${PROGRESS_REFUSED}: PIZZA_NOT_STARTED (execution null), EXECUTION_MISMATCH, EXECUTION_CHANGED, ${conflicts}. Without the execution: IDEMPOTENCY_KEY_REUSED.`,
      ),
      ...(unprocessable ? { 422: error(unprocessable) } : {}),
    },
  },
});

/** Start of a pizza preparation (BCK16) and progress of its activities (BCK17). */
export const preparationExecutionsPaths = {
  '/pizza-queue/{workItemId}/start': {
    post: {
      tags: ['Orders'],
      summary: 'Start the preparation of one pizza (EMPLOYEE, MANAGER)',
      description:
        'Records the execution (Active plan version, server time, user and assembly employee), moves the pizza to IN_PROGRESS and its order to IN_PREPARATION, and deducts the stock of the pizza once. ' +
        'Another employee, another order or a start outside the time tolerance is a departure from the plan and needs a reason. ' +
        'An employee with an open assembly cannot start another pizza until its end is recorded. ' +
        'This is the only operation that starts a pizza: reading the queue or a plan never does.',
      security: [{ BearerAuth: [] }],
      parameters: [workItemIdParameter, idempotencyKeyParameter],
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          required: ['employeeId'],
          additionalProperties: false,
          properties: {
            employeeId: { type: 'string', minLength: 1, maxLength: 100, example: 'emp-1' },
            reason: {
              type: 'string',
              nullable: true,
              maxLength: MAX_DEPARTURE_REASON_LENGTH,
              description: 'Required when the start departs from the plan; ignored otherwise.',
            },
          },
        }),
      },
      responses: {
        201: { description: 'Pizza started.', content: json(execution) },
        200: {
          description: 'Retry of an accepted start: the same execution, no new stock deduction.',
          content: json(execution),
        },
        400: error(
          'Invalid id, VALIDATION_ERROR (unknown fields included) or IDEMPOTENCY_KEY_REQUIRED.',
        ),
        401: error('No valid session.'),
        403: error('Only staff (preparations:start).'),
        404: error('Unknown pizza.', {
          pizzaNotFound: example(404, 'PIZZA_NOT_FOUND', 'Pizza not found.'),
        }),
        409: error(
          'The pizza cannot start now, and nothing changed: PIZZA_NOT_QUEUED, ORDER_NOT_STARTABLE, NO_ACTIVE_PLAN, PIZZA_NOT_IN_ACTIVE_PLAN, KITCHEN_CONFIGURATION_MISMATCH, EMPLOYEE_UNAVAILABLE, EMPLOYEE_BUSY (with the pizza of the open assembly), STOCK_INSUFFICIENT or IDEMPOTENCY_KEY_REUSED.',
          {
            notQueued: example(409, 'PIZZA_NOT_QUEUED', 'Only a waiting pizza can be started.'),
            noActivePlan: example(409, 'NO_ACTIVE_PLAN', 'There is no Active plan.'),
            employeeBusy: example(
              409,
              'EMPLOYEE_BUSY',
              'The assembly employee has another open assembly.',
              { employeeId: 'employee-1', workItemId: '507f1f77bcf86cd799439011-1-1' },
            ),
          },
        ),
        422: error('EMPLOYEE_NOT_FOUND, or DEPARTURE_REASON_REQUIRED with the departures.', {
          reasonRequired: example(
            422,
            'DEPARTURE_REASON_REQUIRED',
            'A reason is required to depart from the plan.',
            { departures: [Departure.DIFFERENT_EMPLOYEE] },
          ),
        }),
      },
    },
  },
  '/pizza-queue/{workItemId}/execution': {
    get: {
      tags: ['Orders'],
      summary: 'Current execution of one started pizza (EMPLOYEE, MANAGER)',
      description:
        'State of the assembly and of the cooking, so that a client can resume after a refresh. It records nothing.',
      security: [{ BearerAuth: [] }],
      parameters: [workItemIdParameter],
      responses: {
        200: { description: 'Current execution.', content: json(progressRef) },
        400: error('Invalid id.'),
        401: error('No valid session.'),
        403: error('Only staff (orders:queue:read).'),
        404: error('PIZZA_NOT_FOUND, or EXECUTION_NOT_FOUND when the pizza has not started.'),
      },
    },
  },
  '/pizza-queue/{workItemId}/assembly/end': progressEvent({
    summary: 'End the assembly of one pizza',
    description:
      'The employee is free from this moment. The end is compared with the plan under which the pizza started.',
    conflicts: 'ASSEMBLY_ALREADY_ENDED or INVALID_CHRONOLOGY',
  }),
  '/pizza-queue/{workItemId}/cooking/start': progressEvent({
    summary: 'Start the cooking of one pizza in an oven slot',
    description:
      'The slot is reserved for this pizza until its cooking ends. Another oven or slot than the planned one is accepted and recorded as a difference from the Active plan.',
    properties: {
      ovenId: { type: 'string', minLength: 1, maxLength: 100, example: 'oven-1' },
      slot: { type: 'integer', minimum: 1, description: 'Slot of the oven, from 1.' },
    },
    conflicts:
      'ASSEMBLY_NOT_ENDED, COOKING_ALREADY_STARTED, INVALID_CHRONOLOGY, COOKING_NOT_IN_ACTIVE_PLAN, KITCHEN_CONFIGURATION_MISMATCH, OVEN_UNAVAILABLE or OVEN_SLOT_UNAVAILABLE. OVEN_SLOT_OCCUPIED has details.ovenId, slot and workItemId (the pizza that uses it) instead',
    unprocessable:
      'OVEN_NOT_FOUND or OVEN_SLOT_NOT_FOUND: the active kitchen does not have it. details.execution has the current execution.',
  }),
  '/pizza-queue/{workItemId}/cooking/end': progressEvent({
    summary: 'End the cooking of one pizza',
    description:
      'Frees the oven slot. The pizza stays IN_PROGRESS: ending the cooking does not complete it.',
    conflicts: 'COOKING_NOT_STARTED, COOKING_ALREADY_ENDED or INVALID_CHRONOLOGY',
  }),
};
