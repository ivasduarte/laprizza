import {
  Departure,
  MAX_DEPARTURE_REASON_LENGTH,
} from '../../domain/preparation-execution/preparation-execution.domain.js';

const errorRef = { $ref: '#/components/schemas/Error' };
const json = (schema, examples) => ({
  'application/json': { schema, ...(examples ? { examples } : {}) },
});
const example = (status, code, message, details) => ({
  value: { error: { status, code, message, ...(details ? { details } : {}) } },
});
const error = (description, examples) => ({ description, content: json(errorRef, examples) });

const workItemId = {
  type: 'string',
  pattern: '^[0-9a-f]{24}-[1-9]\\d*-[1-9]\\d*$',
  example: '6b0a3e2f8c1d4e5f6a7b8c9d-1-1',
};
const departures = {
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

/** BCK16: start of a pizza preparation. */
export const preparationExecutionsPaths = {
  '/pizza-queue/{workItemId}/start': {
    post: {
      tags: ['Orders'],
      summary: 'Start the preparation of one pizza (EMPLOYEE, MANAGER)',
      description:
        'Records the execution (Active plan version, server time, user and assembly employee), moves the pizza to IN_PROGRESS and its order to IN_PREPARATION, and deducts the stock of the pizza once. ' +
        'Another employee, another order or a start outside the time tolerance is a departure from the plan and needs a reason. ' +
        'This is the only operation that starts a pizza: reading the queue or a plan never does.',
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: 'workItemId', in: 'path', required: true, schema: workItemId },
        {
          name: 'Idempotency-Key',
          in: 'header',
          required: true,
          schema: { type: 'string', format: 'uuid' },
          description:
            'UUID generated once per request and reused on its retries. Scoped to the pizza: the same key with another body or user is 409 IDEMPOTENCY_KEY_REUSED.',
        },
      ],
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
          'The pizza cannot start now, and nothing changed: PIZZA_NOT_QUEUED, ORDER_NOT_STARTABLE, NO_ACTIVE_PLAN, PIZZA_NOT_IN_ACTIVE_PLAN, KITCHEN_CONFIGURATION_MISMATCH, EMPLOYEE_UNAVAILABLE, STOCK_INSUFFICIENT or IDEMPOTENCY_KEY_REUSED.',
          {
            notQueued: example(409, 'PIZZA_NOT_QUEUED', 'Only a waiting pizza can be started.'),
            noActivePlan: example(409, 'NO_ACTIVE_PLAN', 'There is no Active plan.'),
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
};
