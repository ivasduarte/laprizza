import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALGORITHMS,
  attemptFor,
  classifyGenerationError,
  currentOverrides,
  generationTimeoutMs,
  initialValues,
  kitchenChanged,
  queueGroups,
  toGenerationRequest,
  validateGeneration,
} from '../../src/features/ai/preparation/preparation-model.js';
import { messages } from '../../src/shared/i18n/message.js';
import { waitingExample } from '../support/schedule-example.js';

const values = (overrides = {}) => ({ ...initialValues(), ...overrides });
const apiError = (status, code = null, details = null, extra = {}) => ({
  name: 'ApiError',
  status,
  code,
  details,
  ...extra,
});

describe('preparation plan form (WEB11)', () => {
  it('starts valid, with the defaults of the back end', () => {
    assert.deepEqual(validateGeneration(values()), {});
    assert.deepEqual(toGenerationRequest(values()), {
      algorithm: { name: 'baseline', parameters: {} },
      horizonSeconds: 1800,
    });
  });

  it('sends only the parameters of the chosen method, as numbers', () => {
    const form = values({
      algorithm: 'exhaustive',
      timeLimitSeconds: '20',
      horizonMinutes: '45',
    });
    assert.deepEqual(toGenerationRequest(form), {
      algorithm: { name: 'exhaustive', parameters: { timeLimitSeconds: 20 } },
      horizonSeconds: 2700,
    });
  });

  it('AI12: offers the heuristics, with a budget only for the ones with insertion', () => {
    const algorithmFor = (overrides) =>
      toGenerationRequest(values(overrides)).algorithm;
    assert.deepEqual(algorithmFor({ algorithm: 'constructive' }), {
      name: 'constructive',
      parameters: {},
    });
    assert.deepEqual(algorithmFor({ algorithm: 'insertion-local-search' }), {
      name: 'insertion-local-search',
      parameters: { timeLimitSeconds: 10, maxEvaluations: 20_000 },
    });
    assert.deepEqual(
      algorithmFor({ algorithm: 'best-of-both', maxEvaluations: '500' }),
      {
        name: 'best-of-both',
        parameters: { timeLimitSeconds: 10, maxEvaluations: 500 },
      }
    );
  });

  it('AI12: checks the evaluation limit only for the insertion', () => {
    const errorOf = (algorithm, maxEvaluations) =>
      validateGeneration(values({ algorithm, maxEvaluations }));
    assert.deepEqual(errorOf('insertion-local-search', '0'), {
      maxEvaluations: { type: 'number.min', limit: 1 },
    });
    assert.deepEqual(errorOf('insertion-local-search', '1000001'), {
      maxEvaluations: { type: 'number.max', limit: 1_000_000 },
    });
    assert.deepEqual(errorOf('insertion-local-search', '1000000'), {});
    assert.deepEqual(errorOf('best-of-both', '0'), {
      maxEvaluations: { type: 'number.min', limit: 1 },
    });
    assert.deepEqual(errorOf('constructive', '0'), {});
  });

  it('AI12: puts a rejected evaluation limit next to its field', () => {
    const failure = classifyGenerationError(
      apiError(400, 'VALIDATION_ERROR', [
        { field: 'algorithm.parameters.maxEvaluations', type: 'number.max' },
      ])
    );
    assert.equal(failure.state, 'invalidInput');
    assert.deepEqual(Object.keys(failure.fieldErrors), ['maxEvaluations']);
  });

  it('checks the limits of the back end, but not the parameters of another method', () => {
    const errorOf = (overrides) => validateGeneration(values(overrides));
    assert.deepEqual(errorOf({ horizonMinutes: '' }), {
      horizonMinutes: { type: 'any.required' },
    });
    assert.deepEqual(errorOf({ horizonMinutes: '241' }), {
      horizonMinutes: { type: 'number.max', limit: 240 },
    });
    assert.deepEqual(errorOf({ horizonMinutes: '1.5' }), {
      horizonMinutes: { type: 'number.integer' },
    });
    assert.deepEqual(errorOf({ algorithm: 'other' }), {
      algorithm: { type: 'any.only' },
    });
    assert.deepEqual(
      errorOf({ algorithm: 'exhaustive', timeLimitSeconds: '0' }),
      { timeLimitSeconds: { type: 'number.min', limit: 1 } }
    );
    assert.deepEqual(errorOf({ timeLimitSeconds: '0' }), {});
  });

  it('waits longer than the back end for a long search', () => {
    const timeout = (overrides) =>
      generationTimeoutMs(toGenerationRequest(values(overrides)));
    assert.equal(timeout({}), 30_000);
    // The back end waits up to 30 s + 10 s.
    assert.equal(
      timeout({ algorithm: 'exhaustive', timeLimitSeconds: '30' }),
      50_000
    );
  });

  it('has the texts of every method and parameter in every language', () => {
    for (const { ai } of Object.values(messages)) {
      for (const { name, parameters } of ALGORITHMS) {
        assert.ok(ai.prep.algorithms[name] && ai.prep.algorithmHints[name]);
        for (const parameter of parameters)
          assert.ok(ai.prep.parameters[parameter.name]);
      }
    }
  });
});

describe('idempotent generation (WEB11)', () => {
  let count = 0;
  const newKey = () => `key-${(count += 1)}`;

  it('reuses the key to repeat a failed request and changes it for another one', () => {
    const body = toGenerationRequest(values());
    const first = attemptFor(null, body, newKey);
    assert.equal(attemptFor(first, structuredClone(body), newKey), first);
    const other = toGenerationRequest(values({ horizonMinutes: '60' }));
    assert.notEqual(attemptFor(first, other, newKey).key, first.key);
  });
});

describe('failed generation (WEB11)', () => {
  const stateOf = (...args) => classifyGenerationError(apiError(...args)).state;

  it('explains when there is nothing to plan, with the orders left out', () => {
    const leftOut = [
      { groupId: 'g1', reason: 'size_without_preparation_rule' },
    ];
    const failure = classifyGenerationError(
      apiError(409, 'NO_PLANNABLE_PIZZAS', { leftOut, warnings: [] })
    );
    assert.equal(failure.state, 'nothingToPlan');
    assert.deepEqual(failure.leftOut, leftOut);
    assert.equal(stateOf(409, 'NO_PENDING_PIZZAS'), 'nothingToPlan');
    assert.equal(
      stateOf(409, 'KITCHEN_CONFIGURATION_NOT_ACTIVE'),
      'nothingToPlan'
    );
  });

  it('keeps the subjects of the nested problems of the AI service', () => {
    const failure = classifyGenerationError(
      apiError(422, 'AI_INVALID_DATA', {
        problems: [
          {
            code: 'pizza_timing',
            arguments: [
              'p1',
              { code: 'missing_size_rule', arguments: ['size-xl'] },
            ],
          },
        ],
      })
    );
    assert.equal(failure.state, 'invalidData');
    assert.deepEqual(failure.problems, [
      {
        code: 'pizza_timing',
        subjects: ['p1', 'missing_size_rule', 'size-xl'],
      },
    ]);
  });

  it('puts the back end validation on the form fields', () => {
    const failure = classifyGenerationError(
      apiError(400, 'VALIDATION_ERROR', [
        { field: 'horizonSeconds', type: 'number.max', limit: 14400 },
      ])
    );
    assert.equal(failure.state, 'invalidInput');
    assert.deepEqual(Object.keys(failure.fieldErrors), ['horizonMinutes']);
  });

  it('tells an unknown outcome from an unavailable service', () => {
    const timeout = apiError(0, 'TIMEOUT', null, { outcomeUnknown: true });
    assert.equal(classifyGenerationError(timeout).state, 'outcomeUnknown');
    assert.equal(stateOf(503, 'AI_SERVICE_UNAVAILABLE'), 'unavailable');
    assert.equal(stateOf(504, 'AI_SERVICE_TIMEOUT'), 'unavailable');
    assert.equal(stateOf(422, 'AI_SEARCH_BUDGET_EXHAUSTED'), 'searchBudget');
    assert.equal(stateOf(409, 'IDEMPOTENCY_KEY_REUSED'), 'keyReused');
    assert.equal(stateOf(403), 'forbidden');
  });
});

describe('planning inputs (WEB11)', () => {
  /** Rows of GET /pizza-queue for the waiting pizzas of the shared example. */
  const { groups, pizzas } = waitingExample().snapshot.queue;
  const rows = pizzas.map((pizza) => {
    const group = groups.find(({ id }) => id === pizza.groupId);
    return {
      workItemId: pizza.id,
      acceptanceSeq: pizza.acceptanceSeq,
      enqueuedAt: pizza.releaseAt,
      order: { id: group.orderId, ...group },
      group: { id: group.id },
      item: {
        pizza: { name: 'Margherita' },
        size: { name: 'M' },
        components: pizza.components,
      },
    };
  });

  it('groups the pizzas by order, in acceptance order, with their dough units', () => {
    const shown = queueGroups([...rows].reverse(), []);
    assert.deepEqual(
      shown.map((g) => [
        g.deliveryMarker,
        g.pizzas.map((p) => [p.id, p.doughUnits]),
      ]),
      [
        [
          'M07',
          [
            ['ord-0001-0-0', 2],
            ['ord-0001-1-0', 3],
          ],
        ],
        ['M12', [['ord-0002-0-0', 1]]],
      ]
    );
  });

  it('never merges two orders that used the same marker', () => {
    const reused = structuredClone(rows);
    reused[2].order.deliveryMarker = 'M07';
    assert.equal(queueGroups(reused, []).length, 2);
  });

  it('shows why an order cannot be planned, and which ones the active plan has', () => {
    const blocked = {
      reason: 'size_without_preparation_rule',
      sizes: [{ id: 's', name: 'Família' }],
    };
    const [first, second] = queueGroups(rows, [
      { workItemId: 'ord-0001-0-0', blocked },
      { workItemId: 'ord-0001-1-0', blocked },
    ]);
    assert.deepEqual(first.blocked, blocked);
    assert.equal(first.inActivePlan, false);
    assert.equal(second.blocked, null);
    assert.equal(second.inActivePlan, true);
  });

  it('hides the blocking intervals that already ended', () => {
    const now = Date.parse('2026-12-10T10:00:00Z');
    const past = { id: 'past', endAt: '2026-12-10T09:45:00Z' };
    const next = { id: 'next', endAt: '2026-12-10T10:45:00Z' };
    const change = { id: 'change', effectiveAt: '2026-12-10T09:50:00Z' };
    assert.deepEqual(currentOverrides([past, next, change], now), [
      next,
      change,
    ]);
  });

  it('notices that the kitchen shown is not the one of the plan', () => {
    const plan = {
      inputVersions: { kitchenConfigurationId: 'kc', resourceConfigVersion: 3 },
    };
    assert.equal(
      kitchenChanged(plan, { id: 'kc', resourceConfigVersion: 3 }),
      false
    );
    assert.equal(
      kitchenChanged(plan, { id: 'kc', resourceConfigVersion: 4 }),
      true
    );
  });
});
