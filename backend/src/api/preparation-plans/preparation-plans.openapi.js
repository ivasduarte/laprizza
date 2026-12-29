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
const STATUSES = ['PROPOSED', 'SAVED', 'ACTIVE', 'SUPERSEDED'];

const planIdParam = {
  name: 'id',
  in: 'path',
  required: true,
  schema: objectId,
};

const idempotencyKey = {
  name: 'Idempotency-Key',
  in: 'header',
  required: true,
  schema: { type: 'string', format: 'uuid' },
  description:
    'UUID generated once per request and reused on its retries. A retry returns the original result; the same key with another plan, body or user is 409 IDEMPOTENCY_KEY_REUSED.',
};

const plan = {
  type: 'object',
  properties: {
    id: objectId,
    status: {
      type: 'string',
      enum: STATUSES,
      description:
        'Follows the control document; use `active` to know whether the plan is the ACTIVE one.',
    },
    active: {
      type: 'boolean',
      description: 'Whether the control document holds this plan as the ACTIVE plan.',
    },
    generationMode: { type: 'string', enum: ['AUTOMATIC', 'MANUAL'] },
    simulated: { type: 'boolean', description: 'Simulations can never be saved or activated.' },
    feasible: { type: 'boolean' },
    snapshotAt: { ...dateTime, description: 'When the input was read.' },
    planOrigin: {
      ...dateTime,
      description:
        'Offset 0 of the plan: snapshotAt + computation budget (30 s) + review time (60 s). Every offset is in whole seconds from it.',
    },
    validUntil: {
      ...dateTime,
      description: 'Always equal to planOrigin: the plan can be saved or activated only before it.',
    },
    expired: { type: 'boolean', description: 'validUntil has passed (backend clock).' },
    computationBudgetSeconds: { type: 'integer', minimum: 1, example: 30 },
    horizonSeconds: { type: 'integer', minimum: 1, example: 1800 },
    algorithm: {
      type: 'object',
      properties: {
        name: { type: 'string', enum: ['baseline', 'exhaustive'], example: 'baseline' },
        parameters: { type: 'object', additionalProperties: true },
      },
    },
    inputVersions: {
      type: 'object',
      additionalProperties: true,
      description:
        'Versions of the inputs used (kitchen configuration, resources, rules, layout, assembly line, snapshot).',
    },
    correlationId: nullable({ type: 'string' }),
    generatedBy: nullable({ ...objectId, description: 'null when the system generated it.' }),
    createdAt: dateTime,
    planVersion: nullable({
      type: 'integer',
      minimum: 1,
      description: 'Assigned when the plan is saved: increasing, possibly with gaps.',
    }),
    savedAt: nullable(dateTime),
    savedBy: nullable(objectId),
    activatedAt: nullable(dateTime),
    activatedBy: nullable(objectId),
    activationReason: nullable({ type: 'string' }),
    supersededAt: nullable(dateTime),
    supersededBy: nullable(objectId),
    replacedByPlanId: nullable(objectId),
    input: {
      type: 'object',
      additionalProperties: true,
      description: 'Detail only: the exact same input sent to the AI service. Never changes.',
    },
    result: {
      type: 'object',
      additionalProperties: true,
      description: 'Detail only: the schedule returned by the AI service. Never changes.',
    },
  },
};

const unauthorized = error('Missing, invalid or expired access token.');
const notFound = error('The plan does not exist.', {
  planNotFound: errorExample(404, 'PLAN_NOT_FOUND', 'Preparation plan not found.'),
});
const keyRequired = error(
  'Invalid id, or IDEMPOTENCY_KEY_REQUIRED when the header is missing or not a UUID.',
  {
    keyRequired: errorExample(
      400,
      'IDEMPOTENCY_KEY_REQUIRED',
      'Header Idempotency-Key (a UUID generated once per request) is required.',
    ),
  },
);
const keyReused = errorExample(
  409,
  'IDEMPOTENCY_KEY_REUSED',
  'This Idempotency-Key was already used for a different request.',
);
const stale = errorExample(
  409,
  'STALE_PLAN',
  'Invalid preparation plan: Its validity ended; generate a new plan.',
);
const transition = errorExample(
  409,
  'INVALID_PLAN_TRANSITION',
  'Invalid preparation plan: A SUPERSEDED plan cannot become ACTIVE.',
);
const simulated = errorExample(
  422,
  'SIMULATED_PLAN',
  'Invalid preparation plan: A simulated plan cannot be saved or activated.',
);

const automaticGenerationStatus = {
  type: 'object',
  properties: {
    enabled: {
      type: 'boolean',
      description: 'Always false when the backend starts.',
    },
    changedAt: nullable(dateTime),
    changedBy: nullable(objectId),
    nextSlotAt: nullable({
      ...dateTime,
      description: 'Start of the next one-minute slot while the option is on; else null.',
    }),
    lastSlot: nullable({ ...dateTime, description: 'Slot of the last generation.' }),
    lastStatus: nullable({
      type: 'string',
      enum: ['RUNNING', 'CREATED', 'FAILED', 'DISCARDED'],
      description: 'DISCARDED: the option was turned off while the calculation was running.',
    }),
    lastErrorCode: nullable({ type: 'string', example: 'AI_SERVICE_UNAVAILABLE' }),
  },
};

const planningAlert = {
  type: 'object',
  properties: {
    active: { type: 'boolean', description: 'Whether the alert must be shown.' },
    reason: nullable({
      type: 'string',
      enum: ['WAIT_TIME', 'ORDER_COUNT'],
      description:
        'WAIT_TIME: the oldest order waited maxWaitSeconds. ORDER_COUNT: minOrders are waiting. WAIT_TIME when both are true; null when the alert is off.',
    }),
    waitingOrders: {
      type: 'integer',
      minimum: 0,
      description: 'Orders with queued pizzas that are not in the ACTIVE plan.',
    },
    oldestOrder: nullable({
      type: 'object',
      description: 'The order waiting the longest, also when the alert is off.',
      properties: {
        id: objectId,
        deliveryMarker: nullable({ type: 'string', example: 'M07' }),
        confirmedAt: dateTime,
        waitingSeconds: { type: 'integer', minimum: 0, example: 200 },
      },
    }),
    minOrders: { type: 'integer', minimum: 1, example: 5 },
    maxWaitSeconds: { type: 'integer', minimum: 1, example: 180 },
    latestValidPlanId: nullable({
      ...objectId,
      description: 'The most recent PROPOSED or SAVED plan that can still be confirmed.',
    }),
    automaticGeneration: automaticGenerationStatus,
  },
};

const generationRequest = {
  type: 'object',
  properties: {
    algorithm: {
      type: 'object',
      required: ['name'],
      description:
        'baseline (default): acceptance order. exhaustive: the best order found within timeLimitSeconds, only for a few pizzas.',
      properties: {
        name: { type: 'string', enum: ['baseline', 'exhaustive'] },
        parameters: {
          type: 'object',
          properties: {
            timeLimitSeconds: {
              type: 'integer',
              minimum: 1,
              maximum: 30,
              default: 10,
              description: 'Only for exhaustive.',
            },
          },
        },
      },
    },
    horizonSeconds: {
      type: 'integer',
      minimum: 60,
      maximum: 14400,
      default: 1800,
      description:
        'Counted from planOrigin. Orders that finish later stay in the plan, with finishesAfterHorizon: true.',
    },
  },
  example: {
    algorithm: { name: 'exhaustive', parameters: { timeLimitSeconds: 20 } },
    horizonSeconds: 1800,
  },
};

/** AI08 / VIS10: a special pizza and the options of a generation. */
const simulationRequest = {
  type: 'object',
  required: ['pizza'],
  properties: {
    pizza: {
      type: 'object',
      required: ['kind', 'pizzaProductId', 'sizeId'],
      description:
        'Checked with the order rules (BCK12). PERSONALIZED: componentIds is required. PREDEFINED: the default recipe, componentIds is refused.',
      properties: {
        kind: { type: 'string', enum: ['PREDEFINED', 'PERSONALIZED'] },
        pizzaProductId: objectId,
        sizeId: objectId,
        componentIds: { type: 'array', items: objectId, minItems: 1, maxItems: 30 },
      },
    },
    requestId: {
      type: 'string',
      format: 'uuid',
      description:
        'UUID v4 chosen by the client. The pizza is special-{requestId} and its group special-group-{requestId} in the result, also when the request is repeated. Without it the ids are new each time.',
    },
    algorithm: generationRequest.properties.algorithm,
    horizonSeconds: generationRequest.properties.horizonSeconds,
  },
  example: {
    pizza: {
      kind: 'PERSONALIZED',
      pizzaProductId: 'de01b000000000000000000b',
      sizeId: 'de01a0000000000000000003',
      componentIds: [
        'de01b0000000000000000001',
        'de01b0000000000000000002',
        'de01b0000000000000000003',
        'de01b0000000000000000004',
      ],
    },
    algorithm: { name: 'baseline' },
  },
};

const simulation = {
  type: 'object',
  description: 'A simulated plan. It is never stored, so it has no id and cannot be saved.',
  properties: {
    simulated: { type: 'boolean', enum: [true] },
    feasible: { type: 'boolean' },
    snapshotAt: dateTime,
    planOrigin: dateTime,
    computationBudgetSeconds: { type: 'integer' },
    horizonSeconds: { type: 'integer' },
    algorithm: { type: 'object' },
    inputVersions: {
      type: 'object',
      properties: {
        snapshotId: { type: 'string' },
        kitchenConfigurationId: { type: 'string' },
        resourceConfigVersion: { type: 'integer' },
        ruleVersion: nullable({ type: 'integer' }),
        layoutVersion: nullable({ type: 'integer' }),
        assemblyLineVersion: nullable({ type: 'integer' }),
      },
    },
    previousPlanId: {
      ...nullable(objectId),
      description: 'The Active plan it was compared with (result.comparison); null without one.',
    },
    specialPizza: {
      type: 'object',
      description:
        'Ids of the special pizza and of its own group in the result, made from requestId when it is given.',
      properties: { pizzaId: { type: 'string' }, groupId: { type: 'string' } },
    },
    queue: {
      type: 'object',
      description:
        'The queue that was planned (snapshot.queue of the scheduling contract 1.1), with the special pizza: groups and pizzas with their size and components, as the kitchen viewer needs them.',
      required: ['groups', 'pizzas'],
      properties: {
        groups: { type: 'array', items: { type: 'object' } },
        pizzas: { type: 'array', items: { type: 'object' } },
      },
    },
    result: {
      type: 'object',
      description:
        'Result of the AI service (scheduling contract 1.1, simulation: true). The orders of the Active plan stay protected: the special pizza never delays them.',
    },
  },
};

export const preparationPlansPaths = {
  '/preparation-plans': {
    get: {
      tags: ['Preparation plans'],
      summary: 'List preparation plans (EMPLOYEE, MANAGER)',
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: 'status', in: 'query', schema: { type: 'string', enum: STATUSES } },
        {
          name: 'expired',
          in: 'query',
          schema: { type: 'boolean' },
          description: 'true: validity ended; false: can still be saved or activated.',
        },
      ],
      responses: {
        200: {
          description: 'Most recent first (max 100), without input and result.',
          content: json({ type: 'array', items: plan }),
        },
        400: error('VALIDATION_ERROR: invalid filter.'),
        401: unauthorized,
        403: error('Only staff (plans:read).'),
      },
    },
    post: {
      tags: ['Preparation plans'],
      summary: 'Generate a preparation plan (MANAGER)',
      description:
        'Calculates a PROPOSED plan for the waiting pizzas, with the active kitchen configuration. It never saves or activates the plan, nor changes orders or stock. Orders that cannot be planned yet are listed in result.diagnostics.warnings (order_left_out).',
      security: [{ BearerAuth: [] }],
      parameters: [idempotencyKey],
      requestBody: { required: false, content: json(generationRequest) },
      responses: {
        200: {
          description: 'Retry with the same key: the plan already generated, even if it expired.',
          content: json(plan),
        },
        201: {
          description: 'The new PROPOSED plan, with its input and result.',
          headers: { Location: { schema: { type: 'string' }, description: 'URL of the plan.' } },
          content: json(plan),
        },
        400: {
          ...keyRequired,
          description:
            'IDEMPOTENCY_KEY_REQUIRED when the header is missing or not a UUID; VALIDATION_ERROR for an invalid body.',
        },
        401: unauthorized,
        403: error('Only the Manager (plans:generate).'),
        409: error('There is nothing to plan, no active kitchen, or the key was reused.', {
          noPendingPizzas: errorExample(
            409,
            'NO_PENDING_PIZZAS',
            'There are no pending pizzas to plan.',
          ),
          noPlannablePizzas: errorExample(
            409,
            'NO_PLANNABLE_PIZZAS',
            'None of the pending orders can be planned yet.',
          ),
          kitchenNotActive: errorExample(
            409,
            'KITCHEN_CONFIGURATION_NOT_ACTIVE',
            'There is no active kitchen configuration to plan with.',
          ),
          keyReused,
        }),
        422: error('The data is incomplete, or the search had no time to find a plan.', {
          invalidData: errorExample(
            422,
            'AI_INVALID_DATA',
            'The data needed for the calculation is invalid or incomplete.',
          ),
          searchBudget: errorExample(
            422,
            'AI_SEARCH_BUDGET_EXHAUSTED',
            'The search did not evaluate any sequence within the time limit.',
          ),
        }),
        503: error('The AI service is not available. Sends Retry-After.', {
          unavailable: errorExample(503, 'SERVICE_UNAVAILABLE', 'Service Unavailable'),
        }),
        504: error('The AI service did not answer in time.', {
          timeout: errorExample(504, 'GATEWAY_TIMEOUT', 'Gateway Timeout'),
        }),
      },
    },
  },
  '/preparation-plans/automatic-generation': {
    get: {
      tags: ['Preparation plans'],
      summary: 'Get the automatic plan generation option (MANAGER)',
      description:
        'While the option is on, a PROPOSED plan is generated at the start of each one-minute slot in which orders are waiting. Plans are never saved or activated automatically.',
      security: [{ BearerAuth: [] }],
      responses: {
        200: {
          description: 'The option and the last generation.',
          content: json(automaticGenerationStatus),
        },
        401: unauthorized,
        403: error('Only the Manager (plans:generate).'),
      },
    },
    put: {
      tags: ['Preparation plans'],
      summary: 'Turn the automatic plan generation on or off (MANAGER)',
      description:
        'For the whole kitchen, until the back end restarts (it always starts off). Repeating the current value changes nothing. Turning it off stops the next slots and discards a calculation still running.',
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          required: ['enabled'],
          properties: { enabled: { type: 'boolean', description: 'true or false, not text.' } },
          example: { enabled: true },
        }),
      },
      responses: {
        200: {
          description: 'The option and the last generation, also when nothing changed.',
          content: json(automaticGenerationStatus),
        },
        400: error('VALIDATION_ERROR: enabled is missing or not a boolean.'),
        401: unauthorized,
        403: error('Only the Manager (plans:generate).'),
      },
    },
  },
  '/preparation-plans/planning-alert': {
    get: {
      tags: ['Preparation plans'],
      summary: 'Get the plan confirmation alert (MANAGER)',
      description:
        'Reminds the Manager to confirm a plan while orders are waiting. Calculated on each request, so it can be refreshed regularly. Only activating a plan stops the timer of its orders. No customer data.',
      security: [{ BearerAuth: [] }],
      responses: {
        200: {
          description: 'The alert, also when it is off, and the automatic generation option.',
          content: json(planningAlert),
        },
        401: unauthorized,
        403: error('Only the Manager (plans:generate).'),
      },
    },
  },
  '/preparation-plans/special-pizza-simulations': {
    post: {
      tags: ['Preparation plans'],
      summary: 'Simulate a special pizza in the kitchen (MANAGER)',
      description:
        'AI08 / VIS10: calculates the plan the kitchen would have with one more pizza, against the Active plan (replan reason SPECIAL_PIZZA). Nothing is stored or changed: no order, no plan, no stock. No Idempotency-Key is needed.',
      security: [{ BearerAuth: [] }],
      requestBody: { required: true, content: json(simulationRequest) },
      responses: {
        200: { description: 'The simulated plan.', content: json(simulation) },
        400: error('VALIDATION_ERROR: invalid body, or the pizza breaks an order rule.', {
          sizeNotAllowed: {
            value: {
              error: {
                status: 400,
                code: 'VALIDATION_ERROR',
                message: 'Validation failed.',
                details: [
                  {
                    field: 'pizza.sizeId',
                    type: 'sizeNotAllowed',
                    message: 'This size is not offered for the pizza.',
                  },
                ],
              },
            },
          },
        }),
        401: unauthorized,
        403: error('Only the Manager (plans:generate).'),
        409: error('There is no active kitchen configuration.', {
          kitchenNotActive: errorExample(
            409,
            'KITCHEN_CONFIGURATION_NOT_ACTIVE',
            'There is no active kitchen configuration to plan with.',
          ),
        }),
        422: error('The pizza cannot be planned, or the data is incomplete.', {
          notPlannable: errorExample(
            422,
            'SPECIAL_PIZZA_NOT_PLANNABLE',
            'The special pizza has components that the preparation rules do not cover.',
          ),
          invalidData: errorExample(
            422,
            'AI_INVALID_DATA',
            'The data needed for the calculation is invalid or incomplete.',
          ),
        }),
        503: error('The AI service is not available. Sends Retry-After.', {
          unavailable: errorExample(503, 'SERVICE_UNAVAILABLE', 'Service Unavailable'),
        }),
        504: error('The AI service did not answer in time.', {
          timeout: errorExample(504, 'GATEWAY_TIMEOUT', 'Gateway Timeout'),
        }),
      },
    },
  },
  '/preparation-plans/{id}': {
    get: {
      tags: ['Preparation plans'],
      summary: 'Get a preparation plan (EMPLOYEE, MANAGER)',
      security: [{ BearerAuth: [] }],
      parameters: [planIdParam],
      responses: {
        200: { description: 'The plan, with its input and result.', content: json(plan) },
        400: error('Invalid id.'),
        401: unauthorized,
        403: error('Only staff (plans:read).'),
        404: notFound,
      },
    },
  },
  '/preparation-plans/{id}/save': {
    post: {
      tags: ['Preparation plans'],
      summary: 'Save a PROPOSED plan (MANAGER)',
      description:
        'Manager confirmation: PROPOSED to SAVED, with the next planVersion. Only valid (before validUntil), feasible, operational plans. Saving never activates the plan, creates an execution or changes stock.',
      security: [{ BearerAuth: [] }],
      parameters: [planIdParam, idempotencyKey],
      responses: {
        200: {
          description: 'The saved plan; also the answer to a retry with the same key.',
          content: json(plan),
        },
        400: keyRequired,
        401: unauthorized,
        403: error('Only the Manager (plans:save).'),
        404: notFound,
        409: error('The plan is not PROPOSED, its validity ended, or the key was reused.', {
          invalidTransition: transition,
          stalePlan: stale,
          keyReused,
        }),
        422: error('The plan is a simulation or is infeasible.', {
          simulatedPlan: simulated,
          planInfeasible: errorExample(
            422,
            'PLAN_INFEASIBLE',
            'Invalid preparation plan: An infeasible plan cannot be saved.',
          ),
        }),
      },
    },
  },
  '/preparation-plans/{id}/activate': {
    post: {
      tags: ['Preparation plans'],
      summary: 'Activate a SAVED plan (MANAGER)',
      description:
        'Separate Manager confirmation: SAVED to ACTIVE. The Active plan is replaced atomically, only if it is still expectedActivePlanId (the plan the Manager reviewed); the replaced plan and the other plans saved before become SUPERSEDED. The kitchen must be the one used in the calculation, the pizzas of the plan must still be waiting, and it must include every unfinished pizza of the Active plan. Work in progress is never stopped.',
      security: [{ BearerAuth: [] }],
      parameters: [planIdParam, idempotencyKey],
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          required: ['expectedActivePlanId', 'reason'],
          properties: {
            expectedActivePlanId: nullable({
              ...objectId,
              description: 'The Active plan the Manager reviewed; null when there is none.',
            }),
            reason: { type: 'string', minLength: 1, maxLength: 500, example: 'Lunch rush' },
          },
        }),
      },
      responses: {
        200: {
          description: 'The activated plan; also the answer to a retry with the same key.',
          content: json(plan),
        },
        400: {
          ...keyRequired,
          description: `${keyRequired.description} VALIDATION_ERROR for an invalid body.`,
        },
        401: unauthorized,
        403: error('Only the Manager (plans:activate).'),
        404: notFound,
        409: error(
          'The Active plan changed, the plan is not SAVED, it is out of date, it loses unfinished work, or the key was reused.',
          {
            activePlanChanged: errorExample(
              409,
              'ACTIVE_PLAN_CHANGED',
              'The Active plan changed since it was reviewed. Review the current plan and try again.',
            ),
            invalidTransition: transition,
            stalePlan: stale,
            kitchenChanged: errorExample(
              409,
              'STALE_PLAN',
              'The kitchen changed since the plan was calculated; generate a new plan.',
            ),
            pizzasNotWaiting: errorExample(
              409,
              'STALE_PLAN',
              'Some pizzas of the plan are no longer waiting; generate a new plan.',
            ),
            allocationConflict: errorExample(
              409,
              'PLAN_ALLOCATION_CONFLICT',
              'The plan does not include unfinished pizzas of the Active plan.',
            ),
            keyReused,
          },
        ),
        422: error('The plan is a simulation.', { simulatedPlan: simulated }),
      },
    },
  },
};
