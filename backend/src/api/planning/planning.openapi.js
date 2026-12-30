import {
  MAX_COMPARISON_TIME_LIMIT_SECONDS,
  MAX_TIME_LIMIT_SECONDS,
  SCHEDULE_ALGORITHMS,
} from '../../application/planning/schedule-algorithms.js';
import { algorithmNameOpenApi, algorithmParametersOpenApi } from './schedule-algorithm.schema.js';

// OpenAPI paths of the planning endpoints (AI05, AI07). Merged into openApiSpec.paths (openapi.js).

const errorRef = { $ref: '#/components/schemas/Error' };

const errorExample = (status, code, message, details) => ({
  value: { error: { status, code, message, ...(details ? { details } : {}) } },
});

const requestBody = {
  required: true,
  content: {
    'application/json': {
      schema: {
        type: 'object',
        required: ['scenarioId', 'stockMode'],
        properties: {
          scenarioId: {
            type: 'string',
            pattern: '^[A-Z0-9-]{1,64}$',
            description: 'Code of an active AI scenario (same id as GET /ai-data/snapshot).',
          },
          stockMode: {
            type: 'string',
            enum: ['live', 'scenario'],
            description:
              '"live": current stock of the back end; "scenario": stock of the scenario.',
          },
          forecastId: {
            type: 'string',
            pattern: '^[0-9a-fA-F]{24}$',
            description:
              'Saved forecast version to execute (GET /forecasts). Default: the most recent active one.',
          },
          supplierScenarioId: {
            type: 'string',
            pattern: '^[0-9a-fA-F]{24}$',
            description:
              'Saved supplier scenario version (GET /supplier-scenarios). Default: the most recent active one.',
          },
        },
      },
      examples: {
        scenario: { value: { scenarioId: 'DEMO-PARTIAL', stockMode: 'scenario' } },
        live: { value: { scenarioId: 'DEMO-PARTIAL', stockMode: 'live' } },
      },
    },
  },
};

const commonErrors = {
  400: {
    description:
      'Invalid input (VALIDATION_ERROR, MALFORMED_JSON) or scenario without its own stock (SCENARIO_WITHOUT_STOCK).',
    content: {
      'application/json': {
        schema: errorRef,
        examples: {
          validation: errorExample(400, 'VALIDATION_ERROR', 'Validation failed.', [
            {
              field: 'stockMode',
              type: 'any.only',
              message: '"stockMode" must be one of [live, scenario]',
            },
          ]),
          scenarioWithoutStock: errorExample(
            400,
            'SCENARIO_WITHOUT_STOCK',
            'The scenario has no stock of its own; use stockMode=live.',
          ),
        },
      },
    },
  },
  401: {
    description: 'Missing or invalid access token.',
    content: {
      'application/json': {
        schema: errorRef,
        examples: { missing: errorExample(401, 'TOKEN_MISSING', 'Authentication required.') },
      },
    },
  },
  403: {
    description: 'The role of the user is not allowed (only MANAGER).',
    content: {
      'application/json': {
        schema: errorRef,
        examples: { forbidden: errorExample(403, 'FORBIDDEN', 'Forbidden.') },
      },
    },
  },
  404: {
    description: 'AI scenario, forecast or supplier scenario not found (or not active).',
    content: {
      'application/json': {
        schema: errorRef,
        examples: {
          notFound: errorExample(404, 'AI_SCENARIO_NOT_FOUND', 'AI scenario not found.'),
          forecastNotFound: errorExample(404, 'FORECAST_NOT_FOUND', 'Forecast not found.'),
          supplierScenarioNotFound: errorExample(
            404,
            'SUPPLIER_SCENARIO_NOT_FOUND',
            'Supplier scenario not found.',
          ),
        },
      },
    },
  },
  422: {
    description:
      'Missing information: the data needed for the calculation is invalid or incomplete (no recipe, stock entry missing, no forecast, ...). details.problems lists every problem.',
    content: {
      'application/json': {
        schema: errorRef,
        examples: {
          missingStock: errorExample(
            422,
            'AI_INVALID_DATA',
            'The data needed for the calculation is invalid or incomplete.',
            {
              scenario: { id: 'DEMO-PARTIAL', name: 'Demo', version: 1, stockMode: 'scenario' },
              inputs: { snapshotId: '39f659e4dbf709b3', sources: {} },
              problems: [
                { code: 'MISSING_SCENARIO_STOCK', productId: 'c-mozzarella', required: 4 },
              ],
            },
          ),
        },
      },
    },
  },
  503: {
    description:
      'The AI service is not available (details.reason: connection_failed, not_configured, service_auth_failed, ai_service_error, invalid_ai_response). Sends Retry-After.',
    content: {
      'application/json': {
        schema: errorRef,
        examples: {
          down: errorExample(503, 'AI_SERVICE_UNAVAILABLE', 'The AI service is not available.', {
            reason: 'connection_failed',
          }),
        },
      },
    },
  },
  504: {
    description: 'The AI service did not answer in time (AI_SERVICE_TIMEOUT_SECONDS).',
    content: {
      'application/json': {
        schema: errorRef,
        examples: {
          timeout: errorExample(
            504,
            'AI_SERVICE_TIMEOUT',
            'The AI service did not answer in time.',
            {
              reason: 'timeout',
            },
          ),
        },
      },
    },
  },
};

const readOnlyNote =
  'Simulation only (simulation: true): the calculation never changes stock nor registers purchase orders. ' +
  'The back end builds the snapshot (same as GET /ai-data/snapshot) and sends it to the Prolog AI service, authenticated with a service key. ' +
  'Each successful calculation is recorded as a planning run (runId in the answer) with the forecast version, supplier scenario version, snapshot and BOM version it used: see GET /planning/runs.';

const runIdProperty = {
  runId: {
    type: 'string',
    pattern: '^[0-9a-fA-F]{24}$',
    description: 'Id of the recorded planning run (GET /planning/runs/{id}).',
  },
};

const inputVersion = {
  type: 'object',
  nullable: true,
  properties: { id: { type: 'string' }, name: { type: 'string' }, version: { type: 'integer' } },
};

const planningRunBase = {
  id: { type: 'string' },
  kind: { type: 'string', enum: ['bom', 'requirements'] },
  createdAt: { type: 'string', format: 'date-time' },
  requestedBy: { type: 'string', nullable: true, description: 'User id of the MANAGER.' },
  request: {
    type: 'object',
    properties: {
      scenarioId: { type: 'string' },
      stockMode: { type: 'string', enum: ['live', 'scenario'] },
      forecastId: { type: 'string', nullable: true },
      supplierScenarioId: { type: 'string', nullable: true },
    },
  },
  snapshotId: { type: 'string', nullable: true, description: 'Stock snapshot used.' },
  scenario: { type: 'object', nullable: true, additionalProperties: true },
  forecast: { ...inputVersion, description: 'Forecast version used.' },
  supplierScenario: { ...inputVersion, description: 'Supplier scenario version used.' },
  bomVersion: {
    type: 'string',
    nullable: true,
    description: 'Version (hash) of the catalogue and pizza BOM used.',
  },
  stockSource: {
    type: 'object',
    nullable: true,
    additionalProperties: true,
    description: 'Origin of the stock: backend-live or the scenario.',
  },
  status: { type: 'string' },
};

const runIdParam = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
};

const objectIdQuery = (name, description) => ({
  name,
  in: 'query',
  required: false,
  schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' },
  description,
});

// AI07: preparation plan returned by POST /planning/schedule (contract version 1.0).
const offset = (description) => ({ type: 'integer', description });

const scheduleWarning = {
  type: 'object',
  required: ['code'],
  additionalProperties: true,
  properties: {
    code: {
      type: 'string',
      enum: [
        'available_from',
        'capacity_reduced',
        'unavailable',
        'future_change_not_supported',
        'blocking_interval_not_supported',
        'exhaustive_timed_out',
        'search_budget_exhausted',
        'queue_truncated',
        'order_left_out',
      ],
    },
    resourceId: { type: 'string' },
    seconds: { type: 'integer' },
    slots: { type: 'integer' },
    evaluated: { type: 'integer' },
    theoreticalPermutations: { type: 'integer' },
    maxOrders: { type: 'integer' },
    groupId: { type: 'string' },
    orderId: { type: 'string' },
    deliveryMarker: { type: 'string', nullable: true },
    pizzaIds: { type: 'array', items: { type: 'string' } },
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
};

const scheduleConflict = {
  description:
    'Nothing to plan with: no active kitchen configuration, no QUEUED pizza, or every pending order left out (details.leftOut).',
  content: {
    'application/json': {
      schema: errorRef,
      examples: {
        noKitchen: errorExample(
          409,
          'KITCHEN_CONFIGURATION_NOT_ACTIVE',
          'There is no active kitchen configuration to plan with.',
        ),
        noPending: errorExample(409, 'NO_PENDING_PIZZAS', 'There are no pending pizzas to plan.'),
        noPlannable: errorExample(
          409,
          'NO_PLANNABLE_PIZZAS',
          'None of the pending orders can be planned yet.',
          {
            leftOut: [
              {
                groupId: '6b0a3e2f8c1d4e5f6a7b8c9d',
                orderId: '6b0a3e2f8c1d4e5f6a7b8c9d',
                deliveryMarker: 'M07',
                pizzaIds: ['6b0a3e2f8c1d4e5f6a7b8c9e'],
                reason: 'work_already_started',
              },
            ],
            warnings: [],
          },
        ),
      },
    },
  },
};

const schedulePlanSchema = {
  type: 'object',
  required: [
    'status',
    'contractVersion',
    'timeUnit',
    'planOrigin',
    'versions',
    'algorithm',
    'dispatchSequence',
    'activities',
    'tables',
    'objective',
    'diagnostics',
  ],
  properties: {
    status: { type: 'string', enum: ['ok'] },
    contractVersion: {
      type: 'string',
      example: '1.1',
      description: '1.1 adds activities[].releaseOffset to 1.0 (backward compatible).',
    },
    simulation: { type: 'boolean', description: 'Always false for the plan of the queue.' },
    timeUnit: { type: 'string', enum: ['seconds'] },
    planOrigin: {
      type: 'string',
      format: 'date-time',
      description: 'Offset 0 of every time in the plan: the moment the data was read.',
    },
    versions: {
      type: 'object',
      description: 'Inputs the plan was calculated with.',
      properties: {
        snapshotId: { type: 'string' },
        kitchenConfigurationId: { type: 'string' },
        resourceConfigVersion: { type: 'integer' },
        ruleVersion: { type: 'integer' },
      },
    },
    algorithm: {
      type: 'object',
      properties: {
        name: algorithmNameOpenApi,
        parameters: { type: 'object', additionalProperties: true },
        runtimeMs: {
          type: 'integer',
          minimum: 0,
          description:
            'Wall time of the algorithm in the AI service, in milliseconds. Plans calculated before AI12 do not have it.',
        },
        restriction: {
          type: 'string',
          description:
            'Search space: the best sequence under the fixed best-fit decoder, not the global optimum.',
        },
        search: {
          type: 'object',
          description:
            'How the search ended; not present for baseline. exhaustive: complete or timed_out. constructive: complete. insertion-local-search: local_optimum or budget_exhausted. best-of-both: complete or budget_exhausted.',
          properties: {
            status: {
              type: 'string',
              enum: ['complete', 'timed_out', 'local_optimum', 'budget_exhausted'],
            },
            improvements: {
              type: 'integer',
              description:
                'insertion-local-search and best-of-both: replacements made by the local search.',
            },
            protectionFallback: {
              type: 'boolean',
              description:
                'Heuristics only, when true: the sequence found delayed an accepted order, so the stable sequence was used.',
            },
            winner: {
              type: 'string',
              enum: ['constructive', 'insertion-local-search'],
              description: 'best-of-both only: the heuristic whose plan was kept.',
            },
            tie: {
              type: 'boolean',
              description:
                'best-of-both only: true when both have the same totals; the constructive plan is kept.',
            },
            candidates: {
              type: 'array',
              description: 'best-of-both only: the plan of each heuristic, in the order they run.',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string', enum: ['constructive', 'insertion-local-search'] },
                  totalWaitingSeconds: { type: 'integer', nullable: true },
                  totalReadinessGapSeconds: { type: 'integer', nullable: true },
                  status: {
                    type: 'string',
                    enum: ['complete', 'local_optimum', 'budget_exhausted'],
                  },
                  evaluated: { type: 'integer' },
                  protectionFallback: { type: 'boolean' },
                },
              },
            },
            theoreticalPermutations: { type: 'integer', description: 'exhaustive only.' },
            evaluated: { type: 'integer' },
            bestOfAllPermutations: {
              type: 'boolean',
              description:
                'exhaustive only: false when the search timed out: the plan is the best sequence evaluated.',
            },
          },
        },
      },
    },
    dispatchSequence: {
      type: 'array',
      items: { type: 'string' },
      description: 'Work item ids in the order they get an employee and an oven slot.',
    },
    activities: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          pizzaId: { type: 'string', description: 'Work item id (GET /pizza-queue).' },
          groupId: { type: 'string', description: 'Order group id.' },
          releaseOffset: {
            type: 'integer',
            description:
              'Release of the pizza: seconds from planOrigin, rounded up. While its assembly is planned it is 0 when released before the origin, and assembly never starts earlier; started work (AI08) keeps its real offset, which may be negative. The absolute time stays in the queue (enqueuedAt).',
          },
          assembly: {
            type: 'object',
            properties: {
              employeeId: { type: 'string' },
              startOffset: offset('Seconds from planOrigin.'),
              endOffset: offset('Seconds from planOrigin.'),
              duration: { type: 'integer' },
            },
          },
          cooking: {
            type: 'object',
            properties: {
              ovenId: { type: 'string' },
              slot: { type: 'integer', minimum: 1 },
              startOffset: offset('Seconds from planOrigin, never before the end of assembly.'),
              endOffset: offset('Seconds from planOrigin.'),
              duration: { type: 'integer' },
              dependsOn: { type: 'string', enum: ['assembly'] },
            },
          },
        },
      },
    },
    tables: {
      type: 'array',
      description: 'One entry per order group (table-service order).',
      items: {
        type: 'object',
        properties: {
          groupId: { type: 'string' },
          deliveryMarker: { type: 'string', nullable: true },
          confirmedOffset: offset('Order confirmation; negative when before planOrigin.'),
          firstReadyOffset: offset('First cooking end of the group.'),
          lastReadyOffset: offset('Last cooking end of the group.'),
          waitingSeconds: { type: 'integer', description: 'lastReadyOffset − confirmedOffset.' },
          readinessGapSeconds: {
            type: 'integer',
            description: 'lastReadyOffset − firstReadyOffset (0 for one pizza).',
          },
        },
      },
    },
    objective: {
      type: 'object',
      properties: {
        totalWaitingSeconds: { type: 'integer' },
        totalReadinessGapSeconds: { type: 'integer' },
        planFinishSeconds: { type: 'integer' },
        priority: {
          type: 'array',
          items: { type: 'string' },
          example: ['totalWaitingSeconds', 'totalReadinessGapSeconds'],
        },
      },
    },
    diagnostics: {
      type: 'object',
      properties: {
        feasible: { type: 'boolean' },
        errors: { type: 'array', items: { type: 'object' } },
        warnings: { type: 'array', items: scheduleWarning },
      },
    },
  },
};

const schedulePlanExample = {
  status: 'ok',
  contractVersion: '1.1',
  simulation: false,
  timeUnit: 'seconds',
  planOrigin: '2026-12-10T10:00:10.000Z',
  versions: {
    snapshotId: '0f6c1b9e-6d8a-4c7e-9b1f-2a3d4e5f6a7b',
    kitchenConfigurationId: '65231abcd345678901234501',
    resourceConfigVersion: 3,
    ruleVersion: 2,
  },
  algorithm: {
    name: 'baseline',
    parameters: {},
    restriction: 'decoder best-fit, sequence = acceptanceSeq',
  },
  dispatchSequence: ['w-0001-0-0', 'w-0001-1-0', 'w-0002-0-0'],
  activities: [
    {
      pizzaId: 'w-0001-0-0',
      groupId: 'g-0001',
      releaseOffset: 0,
      assembly: { employeeId: 'emp-1', startOffset: 0, endOffset: 55, duration: 55 },
      cooking: {
        ovenId: 'oven-1',
        slot: 1,
        startOffset: 55,
        endOffset: 135,
        duration: 80,
        dependsOn: 'assembly',
      },
    },
    {
      pizzaId: 'w-0001-1-0',
      groupId: 'g-0001',
      releaseOffset: 0,
      assembly: { employeeId: 'emp-2', startOffset: 0, endOffset: 63, duration: 63 },
      cooking: {
        ovenId: 'oven-1',
        slot: 2,
        startOffset: 63,
        endOffset: 153,
        duration: 90,
        dependsOn: 'assembly',
      },
    },
    {
      pizzaId: 'w-0002-0-0',
      groupId: 'g-0002',
      releaseOffset: 0,
      assembly: { employeeId: 'emp-1', startOffset: 55, endOffset: 96, duration: 41 },
      cooking: {
        ovenId: 'oven-2',
        slot: 1,
        startOffset: 96,
        endOffset: 156,
        duration: 60,
        dependsOn: 'assembly',
      },
    },
  ],
  tables: [
    {
      groupId: 'g-0001',
      deliveryMarker: 'M07',
      confirmedOffset: -10,
      firstReadyOffset: 135,
      lastReadyOffset: 153,
      waitingSeconds: 163,
      readinessGapSeconds: 18,
    },
    {
      groupId: 'g-0002',
      deliveryMarker: 'M12',
      confirmedOffset: 0,
      firstReadyOffset: 156,
      lastReadyOffset: 156,
      waitingSeconds: 156,
      readinessGapSeconds: 0,
    },
  ],
  objective: {
    totalWaitingSeconds: 319,
    totalReadinessGapSeconds: 18,
    planFinishSeconds: 156,
    priority: ['totalWaitingSeconds', 'totalReadinessGapSeconds'],
  },
  diagnostics: { feasible: true, errors: [], warnings: [] },
};

export const planningPaths = {
  '/planning/bom': {
    post: {
      summary: 'Bill of Materials calculation (MANAGER only)',
      description: `Explodes the orders of the scenario through the BOM and compares the requirements with the stock. ${readOnlyNote}`,
      tags: ['AI Planning'],
      security: [{ BearerAuth: [] }],
      requestBody,
      responses: {
        200: {
          description: 'Calculation done. warnings never block the calculation.',
          content: {
            'application/json': {
              schema: { type: 'object', additionalProperties: true, properties: runIdProperty },
              example: {
                runId: '6afdb2ce653532f5e331aa01',
                status: 'ok',
                simulation: true,
                feasible: false,
                calculatedAt: '2026-11-17T09:00:00.000Z',
                scenario: { id: 'DEMO-PARTIAL', name: 'Demo', version: 1, stockMode: 'scenario' },
                inputs: { snapshotId: '39f659e4dbf709b3', sources: {} },
                orders: [
                  {
                    orderId: 'DEMO-PARTIAL#1',
                    pizzaId: 'p-margherita',
                    pizzaName: 'Margherita',
                    sizeId: 's-medium',
                    sizeName: 'Medium',
                    quantity: 2,
                  },
                ],
                items: [
                  {
                    productId: 'c-mozzarella',
                    name: 'Mozzarella',
                    kind: 'simple',
                    stockControlled: true,
                    required: 4,
                    requiredDirect: 4,
                    requiredFromAggregates: 0,
                    available: 2,
                    used: 2,
                    remaining: 0,
                    shortage: 2,
                  },
                ],
                shortages: [
                  {
                    productId: 'c-mozzarella',
                    name: 'Mozzarella',
                    kind: 'simple',
                    replenishmentNeeded: 2,
                  },
                ],
                production: [],
                warnings: [{ code: 'PIZZA_STOCK_IGNORED', pizzaId: 'p-margherita' }],
              },
            },
          },
        },
        ...commonErrors,
      },
    },
  },
  '/planning/requirements': {
    post: {
      summary: 'Requirements planning of the forecast (MANAGER only)',
      description: `Net requirements per day and purchase plan with the suppliers of the active supplier scenario. ${readOnlyNote}`,
      tags: ['AI Planning'],
      security: [{ BearerAuth: [] }],
      requestBody,
      responses: {
        200: {
          description:
            'Calculation done: required quantities, purchases per supplier (suggestions only) and warnings.',
          content: {
            'application/json': {
              schema: { type: 'object', additionalProperties: true, properties: runIdProperty },
            },
          },
        },
        ...commonErrors,
      },
    },
  },
  '/planning/schedule': {
    post: {
      summary: 'Proposed preparation plan of the pending pizzas (MANAGER only)',
      description:
        'AI07: schedules the assembly (one assembly employee) and the cooking (one oven slot) of every pending pizza, ' +
        'first minimising the total table waiting time and then the total readiness gap. ' +
        'The back end reads the orders with QUEUED or IN_PROGRESS pizzas (at most 200, oldest first) and the active kitchen configuration ' +
        '(resources, availability overrides and the latest timing-rule version), and calls the Prolog AI service with its service key. ' +
        'Started pizzas are fixed work, with their real employee and start time. ' +
        'Orders with a started pizza without execution data, with a component type without preparation role, or with a size without a timing rule in the active kitchen, are left out and reported as order_left_out warnings. ' +
        'A proposal only: nothing is saved, and no order, execution, stock or queue entry changes. ' +
        'Times are integer seconds from planOrigin. Contract: docs/flows/ai-preparation-scheduling/schedule-contract.md.',
      tags: ['AI Planning'],
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['algorithm'],
              additionalProperties: false,
              properties: {
                algorithm: {
                  type: 'object',
                  required: ['name'],
                  additionalProperties: false,
                  properties: {
                    name: algorithmNameOpenApi,
                    parameters: algorithmParametersOpenApi({
                      type: 'number',
                      maximum: MAX_TIME_LIMIT_SECONDS,
                    }),
                  },
                },
              },
            },
            examples: {
              baseline: { value: { algorithm: { name: 'baseline' } } },
              exhaustive: {
                value: { algorithm: { name: 'exhaustive', parameters: { timeLimitSeconds: 30 } } },
              },
              constructive: { value: { algorithm: { name: 'constructive' } } },
              insertionLocalSearch: {
                value: {
                  algorithm: {
                    name: 'insertion-local-search',
                    parameters: { maxEvaluations: 20000, timeLimitSeconds: 10 },
                  },
                },
              },
              bestOfBoth: {
                value: {
                  algorithm: {
                    name: 'best-of-both',
                    parameters: { maxEvaluations: 20000, timeLimitSeconds: 10 },
                  },
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description:
            'The proposed plan. diagnostics.warnings holds the availability notes of the AI service and the queue warnings of the back end (queue_truncated, order_left_out).',
          content: {
            'application/json': {
              schema: schedulePlanSchema,
              example: schedulePlanExample,
            },
          },
        },
        400: {
          description:
            'Invalid body (VALIDATION_ERROR, every problem) or invalid JSON (MALFORMED_JSON).',
          content: {
            'application/json': {
              schema: errorRef,
              examples: {
                validation: errorExample(400, 'VALIDATION_ERROR', 'Validation failed.', [
                  {
                    field: 'algorithm.name',
                    type: 'any.only',
                    message:
                      '"algorithm.name" must be one of [baseline, exhaustive, constructive, insertion-local-search, best-of-both]',
                  },
                ]),
              },
            },
          },
        },
        401: commonErrors[401],
        403: commonErrors[403],
        409: scheduleConflict,
        422: {
          description:
            'Missing information (AI_INVALID_DATA, details { kind: snapshot | instance, problems[{ code, arguments }] }) or exhaustive search without any sequence evaluated in time (AI_SEARCH_BUDGET_EXHAUSTED).',
          content: {
            'application/json': {
              schema: errorRef,
              examples: {
                missingSizeRule: errorExample(
                  422,
                  'AI_INVALID_DATA',
                  'The data needed for the calculation is invalid or incomplete.',
                  {
                    kind: 'snapshot',
                    problems: [
                      {
                        code: 'pizza_timing',
                        arguments: [
                          '6b0a3e2f8c1d4e5f6a7b8c9e',
                          { code: 'missing_size_rule', arguments: ['de01a0000000000000000002'] },
                        ],
                      },
                    ],
                  },
                ),
                budgetExhausted: errorExample(
                  422,
                  'AI_SEARCH_BUDGET_EXHAUSTED',
                  'The search did not evaluate any sequence within the time limit.',
                  { timeLimitSeconds: 1 },
                ),
              },
            },
          },
        },
        503: commonErrors[503],
        504: {
          description:
            'The AI service did not answer in time: AI_SERVICE_TIMEOUT_SECONDS, or timeLimitSeconds + 10 s when longer (exhaustive and insertion-local-search).',
          content: commonErrors[504].content,
        },
      },
    },
  },
  '/planning/schedule/comparison': {
    post: {
      summary: 'Plans of several methods for the same pending pizzas (MANAGER only)',
      description:
        'AI12: reads the queue and the active kitchen once and calculates one plan per algorithm with that data, so the plans only differ in the method. ' +
        'The algorithms run one after the other, in the order of the request. ' +
        'An exhaustive search that evaluates no sequence in time has error AI_SEARCH_BUDGET_EXHAUSTED and result null; the other plans are still returned. ' +
        'A proposal only: nothing is saved, and no order, execution, stock or queue entry changes.',
      tags: ['AI Planning'],
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['algorithms'],
              additionalProperties: false,
              properties: {
                algorithms: {
                  type: 'array',
                  minItems: 2,
                  maxItems: SCHEDULE_ALGORITHMS.length,
                  description: 'Each algorithm at most once.',
                  items: {
                    type: 'object',
                    required: ['name'],
                    additionalProperties: false,
                    properties: {
                      name: algorithmNameOpenApi,
                      parameters: algorithmParametersOpenApi({
                        type: 'number',
                        maximum: MAX_COMPARISON_TIME_LIMIT_SECONDS,
                      }),
                    },
                  },
                },
              },
            },
            example: {
              algorithms: [
                { name: 'baseline' },
                { name: 'constructive' },
                { name: 'insertion-local-search', parameters: { maxEvaluations: 20000 } },
              ],
            },
          },
        },
      },
      responses: {
        200: {
          description: 'One entry per algorithm, in the order of the request.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['snapshotId', 'planOrigin', 'best', 'plans'],
                properties: {
                  snapshotId: {
                    type: 'string',
                    description: 'The snapshot every plan was calculated with.',
                  },
                  planOrigin: { type: 'string', format: 'date-time' },
                  best: {
                    type: 'array',
                    items: { type: 'string', enum: [...SCHEDULE_ALGORITHMS] },
                    description:
                      'Algorithms with the best feasible plan, by total waiting and then total readiness gap. Several when they are equal; empty when no plan is feasible.',
                  },
                  plans: {
                    type: 'array',
                    items: {
                      type: 'object',
                      required: ['algorithm', 'result', 'error'],
                      properties: {
                        algorithm: {
                          type: 'object',
                          properties: {
                            name: { type: 'string', enum: [...SCHEDULE_ALGORITHMS] },
                            parameters: { type: 'object', additionalProperties: true },
                          },
                        },
                        result: {
                          type: 'object',
                          nullable: true,
                          additionalProperties: true,
                          description: 'The plan, with the format of POST /planning/schedule.',
                        },
                        error: {
                          type: 'object',
                          nullable: true,
                          properties: {
                            code: { type: 'string', enum: ['AI_SEARCH_BUDGET_EXHAUSTED'] },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        400: {
          description:
            'Invalid body (VALIDATION_ERROR): fewer than two algorithms, a repeated one, or a parameter outside its limits.',
          content: {
            'application/json': {
              schema: errorRef,
              examples: {
                repeated: errorExample(400, 'VALIDATION_ERROR', 'Validation failed.', [
                  {
                    field: 'algorithms.1',
                    type: 'array.unique',
                    message: '"algorithms[1]" contains a duplicate value',
                  },
                ]),
              },
            },
          },
        },
        401: commonErrors[401],
        403: commonErrors[403],
        409: scheduleConflict,
        422: {
          description: 'Missing information (AI_INVALID_DATA), as in POST /planning/schedule.',
          content: { 'application/json': { schema: errorRef } },
        },
        503: commonErrors[503],
        504: commonErrors[504],
      },
    },
  },
  '/planning/runs': {
    get: {
      summary: 'List planning runs, most recent first (MANAGER only)',
      description:
        'Results already calculated (at most 100), each with the inputs it used. The full plan is only in GET /planning/runs/{id}.',
      tags: ['AI Planning'],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: 'kind',
          in: 'query',
          required: false,
          schema: { type: 'string', enum: ['bom', 'requirements'] },
        },
        objectIdQuery('forecastId', 'Only runs of this forecast version.'),
        objectIdQuery('supplierScenarioId', 'Only runs of this supplier scenario version.'),
      ],
      responses: {
        200: {
          description: 'Success',
          content: {
            'application/json': {
              schema: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    ...planningRunBase,
                    summary: { type: 'object', nullable: true, additionalProperties: true },
                    feasible: { type: 'boolean', nullable: true },
                  },
                },
              },
            },
          },
        },
        400: commonErrors[400],
        401: commonErrors[401],
        403: commonErrors[403],
      },
    },
  },
  '/planning/runs/{id}': {
    get: {
      summary: 'Get a planning run with its full result (MANAGER only)',
      tags: ['AI Planning'],
      security: [{ BearerAuth: [] }],
      parameters: [runIdParam],
      responses: {
        200: {
          description: 'Success',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  ...planningRunBase,
                  result: {
                    type: 'object',
                    additionalProperties: true,
                    description: 'Answer of the AI service, as returned by POST /planning/*.',
                  },
                },
              },
            },
          },
        },
        400: {
          description: 'Invalid ID format.',
          content: { 'application/json': { schema: errorRef } },
        },
        401: commonErrors[401],
        403: commonErrors[403],
        404: {
          description: 'Planning run not found (PLANNING_RUN_NOT_FOUND).',
          content: {
            'application/json': {
              schema: errorRef,
              examples: {
                notFound: errorExample(404, 'PLANNING_RUN_NOT_FOUND', 'Planning run not found.'),
              },
            },
          },
        },
      },
    },
  },
};
