import { DEFAULT_COMPUTATION_BUDGET_SECONDS } from '../../domain/preparation-plan/preparation-plan.domain.js';
import {
  algorithmNameOpenApi,
  algorithmParametersOpenApi,
} from '../planning/schedule-algorithm.schema.js';

const errorRef = { $ref: '#/components/schemas/Error' };
const json = (schema, examples) => ({
  'application/json': { schema, ...(examples ? { examples } : {}) },
});
const errorExample = (status, code, message) => ({
  value: { error: { status, code, message } },
});
const error = (description, examples) => ({ description, content: json(errorRef, examples) });

const objectId = { type: 'string', pattern: '^[0-9a-fA-F]{24}$' };
const dateTime = { type: 'string', format: 'date-time' };
const nullable = (schema) => ({ ...schema, nullable: true });
const TAGS = ['Preparation plans'];

const amendmentIdParam = { name: 'amendmentId', in: 'path', required: true, schema: objectId };

const idempotencyKey = {
  name: 'Idempotency-Key',
  in: 'header',
  required: true,
  schema: { type: 'string', format: 'uuid' },
  description:
    'UUID generated once per request and reused on its retries. A retry returns the original result; the same key with another body or user is 409 IDEMPOTENCY_KEY_REUSED.',
};

const availabilityChange = {
  type: 'object',
  required: ['resourceId', 'available'],
  description:
    'A BCK13 availability change: effectiveAt (from then on) or a blocking interval (startAt + endAt). It is always recorded, but it only acts on activities that have not started: work in progress is never moved or restarted (it is reported in warnings).',
  properties: {
    resourceId: { type: 'string', example: 'oven-1' },
    available: { type: 'boolean', example: false },
    effectiveCapacity: nullable({
      type: 'integer',
      minimum: 0,
      description: 'Usable oven slots; 0 when available is false.',
    }),
    reason: {
      type: 'string',
      maxLength: 500,
      description: 'Reason of this change; the amendment reason when omitted.',
    },
    effectiveAt: dateTime,
    startAt: dateTime,
    endAt: { ...dateTime, description: 'Must be after startAt and in the future.' },
  },
};

const recordedChange = {
  ...availabilityChange,
  required: ['id', 'resourceId', 'available', 'reason', 'recordedBy', 'recordedAt'],
  description:
    'The change as it is recorded in the kitchen configuration on confirmation (same id).',
  properties: {
    id: { type: 'string', example: 'avail-0f8e2c1a-...' },
    ...availabilityChange.properties,
    recordedBy: objectId,
    recordedAt: dateTime,
    correlationId: { type: 'string' },
  },
};

const allocation = nullable({
  type: 'object',
  properties: {
    assembly: {
      type: 'object',
      properties: {
        employeeId: { type: 'string' },
        startAt: dateTime,
        endAt: dateTime,
      },
    },
    cooking: {
      type: 'object',
      properties: {
        ovenId: { type: 'string' },
        slot: { type: 'integer' },
        startAt: dateTime,
        endAt: dateTime,
      },
    },
  },
});

const objective = nullable({
  type: 'object',
  properties: {
    totalWaitingSeconds: { type: 'integer' },
    totalReadinessGapSeconds: { type: 'integer' },
    planFinishAt: nullable(dateTime),
  },
});

const tableValues = nullable({
  type: 'object',
  properties: {
    deliveryMarker: nullable({ type: 'string' }),
    waitingSeconds: { type: 'integer' },
    readinessGapSeconds: { type: 'integer' },
    lastReadyAt: nullable(dateTime),
  },
});

const resourceState = {
  type: 'object',
  properties: {
    available: { type: 'boolean' },
    capacity: { type: 'integer', minimum: 0, description: 'Usable slots (1 for an employee).' },
  },
};

const supersession = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      id: objectId,
      status: { type: 'string', enum: ['SAVED', 'ACTIVE'] },
      planVersion: nullable({ type: 'integer' }),
      savedAt: nullable(dateTime),
      reason: { type: 'string', enum: ['replaced_active', 'older_saved'] },
    },
  },
};

const amendment = {
  type: 'object',
  properties: {
    id: objectId,
    status: { type: 'string', enum: ['PENDING', 'CONFIRMED'] },
    reason: { type: 'string' },
    requestedBy: objectId,
    createdAt: dateTime,
    correlationId: nullable({ type: 'string' }),
    baseActivePlanId: nullable({
      ...objectId,
      description: 'The Active plan the revision was calculated against.',
    }),
    kitchenConfigurationId: objectId,
    horizonSeconds: { type: 'integer' },
    algorithm: { type: 'object', additionalProperties: true },
    availabilityChanges: { type: 'array', items: recordedChange },
    revisionPlanId: objectId,
    revisionPlan: nullable({
      type: 'object',
      properties: {
        id: objectId,
        status: { type: 'string', enum: ['PROPOSED', 'SAVED', 'ACTIVE', 'SUPERSEDED'] },
        feasible: { type: 'boolean' },
        planOrigin: dateTime,
        validUntil: { ...dateTime, description: 'The amendment must be confirmed before it.' },
        expired: { type: 'boolean' },
      },
    }),
    confirmable: {
      type: 'boolean',
      description: 'PENDING, with a feasible revision that is still valid.',
    },
    comparison: {
      type: 'object',
      description: 'Old and new values (absolute times, so plans with different origins compare).',
      properties: {
        objective: {
          type: 'object',
          properties: { previous: objective, revision: objective },
        },
        summary: {
          type: 'object',
          properties: {
            added: { type: 'integer' },
            changed: { type: 'integer' },
            unchanged: { type: 'integer' },
            kept: { type: 'integer' },
            removed: { type: 'integer' },
          },
        },
        pizzas: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              pizzaId: { type: 'string' },
              groupId: { type: 'string' },
              status: nullable({ type: 'string', enum: ['QUEUED', 'IN_PROGRESS', 'COMPLETED'] }),
              change: {
                type: 'string',
                enum: ['ADDED', 'CHANGED', 'UNCHANGED', 'KEPT', 'REMOVED'],
                description:
                  'KEPT: completed work of the Active plan, never replanned. REMOVED: unfinished work the revision does not plan (activation is refused).',
              },
              previous: allocation,
              revision: allocation,
            },
          },
        },
        tables: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              groupId: { type: 'string' },
              deliveryMarker: nullable({ type: 'string' }),
              previous: tableValues,
              revision: tableValues,
            },
          },
        },
        availability: {
          type: 'array',
          description:
            'Old and new state of each changed resource: before = the recorded overrides when the change starts.',
          items: {
            type: 'object',
            properties: {
              changeId: { type: 'string' },
              resourceId: { type: 'string' },
              startAt: dateTime,
              endAt: nullable({ ...dateTime, description: 'null = from startAt on.' }),
              previous: resourceState,
              revision: resourceState,
            },
          },
        },
      },
    },
    supersedesAtPreview: {
      ...supersession,
      description: 'Plans that confirming would supersede, when the preview was calculated.',
    },
    wouldSupersede: {
      ...supersession,
      description: 'PENDING only: plans that confirming now would supersede.',
    },
    warnings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          code: {
            type: 'string',
            enum: [
              'started_work_on_changed_resource',
              'started_work_not_in_revision',
              'unfinished_work_not_in_revision',
            ],
            description:
              'started_work_on_changed_resource: the open activity of a pizza in progress is on a changed resource (the real one, not the planned one); it is not moved or restarted, the Manager decides on the spot. An activity that has ended, or has not started, does not count.',
          },
          pizzaIds: { type: 'array', items: { type: 'string' } },
          activities: {
            type: 'array',
            description: 'started_work_on_changed_resource only.',
            items: {
              type: 'object',
              properties: {
                changeIndex: { type: 'integer' },
                changeId: { type: 'string' },
                resourceId: { type: 'string' },
                pizzaId: { type: 'string' },
                stage: { type: 'string', enum: ['assembly', 'cooking'] },
                plannedStartAt: dateTime,
                plannedEndAt: dateTime,
              },
            },
          },
        },
      },
    },
    changesRecordedAt: nullable(dateTime),
    confirmedAt: nullable(dateTime),
    confirmedBy: nullable(objectId),
    supersededPlanIds: { type: 'array', items: objectId },
  },
};

const missingWork = {
  type: 'object',
  properties: {
    generatedAt: dateTime,
    activePlanId: nullable(objectId),
    activePlanVersion: nullable({ type: 'integer' }),
    count: { type: 'integer' },
    plannableCount: { type: 'integer' },
    truncated: { type: 'boolean' },
    maxOrders: { type: 'integer' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          workItemId: { type: 'string' },
          acceptanceSeq: { type: 'integer' },
          enqueuedAt: dateTime,
          groupId: { type: 'string' },
          order: {
            type: 'object',
            properties: {
              id: objectId,
              confirmedAt: dateTime,
              deliveryType: { type: 'string' },
              deliveryMarker: nullable({ type: 'string', example: 'M07' }),
            },
          },
          item: { type: 'object', additionalProperties: true },
          reason: { type: 'string', enum: ['NO_ACTIVE_PLAN', 'NOT_IN_ACTIVE_PLAN'] },
          plannable: {
            type: 'boolean',
            description: 'Whether a new plan can include it now.',
          },
          blocked: nullable({
            type: 'object',
            properties: {
              reason: {
                type: 'string',
                enum: [
                  'work_already_started',
                  'component_without_preparation_role',
                  'size_without_preparation_rule',
                ],
              },
              componentTypes: { type: 'array', items: { type: 'string' } },
              sizes: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: { id: { type: 'string' }, name: { type: 'string' } },
                },
              },
            },
          }),
        },
      },
    },
  },
};

const unauthorized = error('Missing, invalid or expired access token.');
const notFound = error('The amendment does not exist.', {
  amendmentNotFound: errorExample(404, 'AMENDMENT_NOT_FOUND', 'Plan amendment not found.'),
});
const keyRequired = error(
  'Invalid id or body (VALIDATION_ERROR), or IDEMPOTENCY_KEY_REQUIRED when the header is missing or not a UUID.',
  {
    keyRequired: errorExample(
      400,
      'IDEMPOTENCY_KEY_REQUIRED',
      'Header Idempotency-Key (a UUID generated once per request) is required.',
    ),
    validation: errorExample(400, 'VALIDATION_ERROR', 'Validation failed.'),
  },
);
const keyReused = errorExample(
  409,
  'IDEMPOTENCY_KEY_REUSED',
  'This Idempotency-Key was already used for a different request.',
);
const activePlanChanged = errorExample(
  409,
  'ACTIVE_PLAN_CHANGED',
  'The Active plan changed since the amendment was reviewed. Review the current plan and try again.',
);

export const planAmendmentsPaths = {
  '/preparation-plans/missing-work': {
    get: {
      tags: TAGS,
      summary: 'Pending pizzas without an Active plan (EMPLOYEE, MANAGER)',
      description:
        'Every QUEUED pizza that the Active plan does not allocate, by acceptance order, saying whether a new plan can include it now. Read-only.',
      security: [{ BearerAuth: [] }],
      responses: {
        200: { description: 'The missing work.', content: json(missingWork) },
        401: unauthorized,
        403: error('Only staff (plans:read).'),
      },
    },
  },
  '/preparation-plans/amendments': {
    get: {
      tags: TAGS,
      summary: 'List plan amendments (EMPLOYEE, MANAGER)',
      description: 'Most recent first, without the comparison (see the detail).',
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: 'status',
          in: 'query',
          required: false,
          schema: { type: 'string', enum: ['PENDING', 'CONFIRMED'] },
        },
      ],
      responses: {
        200: { description: 'The amendments.', content: json({ type: 'array', items: amendment }) },
        400: error('Invalid filter.'),
        401: unauthorized,
        403: error('Only staff (plans:read).'),
      },
    },
    post: {
      tags: TAGS,
      summary: 'Preview a plan amendment or a regeneration (MANAGER)',
      description:
        'Calculates a revised plan (PROPOSED) for the selected horizon with the availability changes applied as if recorded, and stores the old/new values (plan, tables, objective and resource states) and the plans that confirming would supersede. Without changes it is a regeneration. Nothing changes in the kitchen, the orders or the Active plan until the amendment is confirmed. The changes only act on unstarted activities: work already started is kept as fixed work (never moved or restarted), or its order is left out when it has no execution data, and in-progress work on a changed resource is reported in warnings.',
      security: [{ BearerAuth: [] }],
      parameters: [idempotencyKey],
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          required: ['expectedActivePlanId', 'reason'],
          properties: {
            expectedActivePlanId: nullable({
              ...objectId,
              description: 'The Active plan the Manager is looking at; null when there is none.',
            }),
            reason: { type: 'string', minLength: 1, maxLength: 500, example: 'Oven 2 broke down' },
            horizonSeconds: { type: 'integer', minimum: 60, maximum: 14400, default: 1800 },
            algorithm: {
              type: 'object',
              properties: {
                name: algorithmNameOpenApi,
                parameters: algorithmParametersOpenApi({
                  type: 'integer',
                  maximum: DEFAULT_COMPUTATION_BUDGET_SECONDS,
                }),
              },
            },
            availabilityChanges: { type: 'array', maxItems: 20, items: availabilityChange },
          },
        }),
      },
      responses: {
        201: { description: 'The previewed amendment.', content: json(amendment) },
        200: {
          description: 'A retry with the same key: the same amendment.',
          content: json(amendment),
        },
        400: keyRequired,
        401: unauthorized,
        403: error('Only the Manager (plans:generate).'),
        409: error('The Active plan changed, nothing can be planned, or the key was reused.', {
          activePlanChanged,
          noPendingPizzas: errorExample(
            409,
            'NO_PENDING_PIZZAS',
            'There are no pending pizzas to plan.',
          ),
          keyReused,
        }),
        503: error('The AI service is not available.'),
      },
    },
  },
  '/preparation-plans/amendments/{amendmentId}': {
    get: {
      tags: TAGS,
      summary: 'Plan amendment with its old/new values (EMPLOYEE, MANAGER)',
      security: [{ BearerAuth: [] }],
      parameters: [amendmentIdParam],
      responses: {
        200: { description: 'The amendment.', content: json(amendment) },
        400: error('Invalid id.'),
        401: unauthorized,
        403: error('Only staff (plans:read).'),
        404: notFound,
      },
    },
  },
  '/preparation-plans/amendments/{amendmentId}/confirm': {
    post: {
      tags: TAGS,
      summary: 'Confirm a plan amendment (MANAGER)',
      description:
        'Explicit confirmation: records the availability changes in the kitchen configuration (only while it is the version that was previewed), then saves and activates the revision with the BCK14 checks. The reviewed Active plan and the older saved plans become SUPERSEDED. Stores who confirmed it, when, and the plans actually superseded.',
      security: [{ BearerAuth: [] }],
      parameters: [amendmentIdParam, idempotencyKey],
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          required: ['expectedActivePlanId'],
          properties: {
            expectedActivePlanId: nullable({
              ...objectId,
              description: 'Must be the baseActivePlanId of the amendment.',
            }),
          },
        }),
      },
      responses: {
        200: {
          description: 'The confirmed amendment; also the answer to a retry with the same key.',
          content: json(amendment),
        },
        400: keyRequired,
        401: unauthorized,
        403: error('Only the Manager (plans:activate).'),
        404: notFound,
        409: error(
          'Already confirmed, the Active plan or the kitchen changed, the revision expired, pizzas of the revision are no longer waiting, or the key was reused. When the changes were already recorded, details.changesRecorded is true.',
          {
            alreadyConfirmed: errorExample(
              409,
              'AMENDMENT_ALREADY_CONFIRMED',
              'The amendment was already confirmed.',
            ),
            activePlanChanged,
            kitchenChanged: errorExample(
              409,
              'AMENDMENT_STALE',
              'The kitchen configuration changed since the amendment was calculated; create a new amendment.',
            ),
            stalePlan: errorExample(
              409,
              'STALE_PLAN',
              'Invalid preparation plan: Its validity ended; generate a new plan.',
            ),
            pizzasNotWaiting: errorExample(
              409,
              'STALE_PLAN',
              'Some pizzas of the plan are no longer waiting; generate a new plan.',
            ),
            keyReused,
          },
        ),
        422: error('The revision is infeasible.', {
          infeasible: errorExample(
            422,
            'PLAN_INFEASIBLE',
            'Invalid preparation plan: An infeasible plan cannot be saved.',
          ),
        }),
      },
    },
  },
};
