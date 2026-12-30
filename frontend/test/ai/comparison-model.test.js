import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clockOffset,
  comparisonParameters,
  comparisonTables,
  comparisonTimeoutMs,
  ganttOf,
  initialComparison,
  pizzaRows,
  summaryRows,
  toComparisonRequest,
  validateComparison,
} from '../../src/features/ai/preparation/comparison-model.js';
import { ALGORITHMS } from '../../src/features/ai/preparation/preparation-model.js';
import { web11Messages } from '../../src/shared/i18n/web11-messages.js';

const activity = (pizzaId, groupId, employeeId, slot, times, state) => ({
  pizzaId,
  groupId,
  assembly: { employeeId, startOffset: times[0], endOffset: times[1], state },
  cooking: {
    ovenId: 'oven-1',
    slot,
    startOffset: times[2],
    endOffset: times[3],
  },
});
const tables = [
  { groupId: 'g2', deliveryMarker: 'M02', confirmedOffset: 5 },
  { groupId: 'g1', deliveryMarker: null, confirmedOffset: -30 },
];
/** Two methods: the second uses another employee and swaps the slots. */
const comparison = () => ({
  planOrigin: '2026-12-10T10:00:00.000Z',
  best: ['constructive'],
  plans: [
    {
      algorithm: { name: 'baseline', parameters: {} },
      error: null,
      result: {
        algorithm: { name: 'baseline', runtimeMs: 0 },
        tables,
        activities: [
          activity('p1', 'g1', 'emp-10', 1, [-20, 40, 40, 100], 'in_progress'),
          activity('p2', 'g2', 'emp-10', 2, [40, 80, 80, 150], 'planned'),
        ],
        objective: {
          totalWaitingSeconds: 275,
          totalReadinessGapSeconds: 0,
          planFinishSeconds: 150,
        },
        diagnostics: { feasible: true },
      },
    },
    {
      algorithm: { name: 'constructive', parameters: {} },
      error: null,
      result: {
        algorithm: { name: 'constructive', runtimeMs: 2 },
        tables,
        activities: [
          activity('p2', 'g2', 'emp-2', 1, [0, 40, 40, 110], 'planned'),
          activity('p1', 'g1', 'emp-10', 2, [-20, 40, 40, 100], 'in_progress'),
        ],
        objective: {
          totalWaitingSeconds: 235,
          totalReadinessGapSeconds: 0,
          planFinishSeconds: 110,
        },
        diagnostics: { feasible: true },
      },
    },
    {
      algorithm: { name: 'exhaustive', parameters: { timeLimitSeconds: 1 } },
      result: null,
      error: { code: 'AI_SEARCH_BUDGET_EXHAUSTED' },
    },
  ],
});

describe('AI12.14: request of a comparison', () => {
  it('starts with the arrival order and the two heuristics', () => {
    assert.deepEqual(toComparisonRequest(initialComparison()), {
      algorithms: [
        { name: 'baseline', parameters: {} },
        { name: 'constructive', parameters: {} },
        {
          name: 'insertion-local-search',
          parameters: { timeLimitSeconds: 10, maxEvaluations: 20_000 },
        },
      ],
    });
  });

  it('sends the methods in the order of the list, each with only its parameters', () => {
    const values = {
      ...initialComparison(),
      methods: ['best-of-both', 'exhaustive', 'baseline'],
      timeLimitSeconds: '5',
      maxEvaluations: '100',
    };
    assert.deepEqual(toComparisonRequest(values).algorithms, [
      { name: 'baseline', parameters: {} },
      { name: 'exhaustive', parameters: { timeLimitSeconds: 5 } },
      {
        name: 'best-of-both',
        parameters: { timeLimitSeconds: 5, maxEvaluations: 100 },
      },
    ]);
  });

  it('asks for a parameter once, and only when a chosen method uses it', () => {
    const names = (methods) =>
      comparisonParameters(methods).map(({ name }) => name);
    assert.deepEqual(names(['baseline', 'constructive']), []);
    assert.deepEqual(names(['exhaustive']), ['timeLimitSeconds']);
    assert.deepEqual(names(['insertion-local-search', 'best-of-both']), [
      'timeLimitSeconds',
      'maxEvaluations',
    ]);
  });

  it('needs two methods and valid limits', () => {
    const errorsOf = (changes) =>
      validateComparison({ ...initialComparison(), ...changes });
    assert.deepEqual(errorsOf({}), {});
    assert.deepEqual(errorsOf({ methods: ['baseline'] }), {
      methods: { type: 'array.min', limit: 2 },
    });
    assert.deepEqual(errorsOf({ timeLimitSeconds: '31' }), {
      timeLimitSeconds: { type: 'number.max', limit: 30 },
    });
    // A limit that no chosen method uses is not checked.
    const methods = ['baseline', 'constructive'];
    assert.deepEqual(errorsOf({ methods, timeLimitSeconds: '' }), {});
  });

  it('waits for the methods one after the other', () => {
    const limited = (timeLimitSeconds) => ({
      parameters: { timeLimitSeconds },
    });
    const timeout = (...algorithms) => comparisonTimeoutMs({ algorithms });
    assert.equal(timeout({ parameters: {} }, { parameters: {} }), 40_000);
    assert.equal(timeout({ parameters: {} }, limited(1), limited(30)), 80_000);
  });
});

describe('AI12.14: Gantt chart of several plans', () => {
  it('has one row per employee and slot, with a lane per method', () => {
    const chart = ganttOf(comparison());
    assert.deepEqual(chart.methods, ['baseline', 'constructive']);
    assert.deepEqual(
      chart.rows.map(({ type, id, slot, lanes }) => [
        type,
        id,
        slot,
        lanes.map(({ bars }) => bars.map(({ pizzaId }) => pizzaId).join()),
      ]),
      [
        ['employee', 'emp-2', null, ['', 'p2']],
        ['employee', 'emp-10', null, ['p1,p2', 'p1']],
        ['slot', 'oven-1', 1, ['p1', 'p2']],
        ['slot', 'oven-1', 2, ['p2', 'p1']],
      ]
    );
    assert.deepEqual(chart.rows[1].lanes[0].bars[0], {
      pizzaId: 'p1',
      groupId: 'g1',
      kind: 'assembly',
      deliveryMarker: null,
      start: -20,
      end: 40,
      started: true,
    });
    assert.equal(chart.rows[2].lanes[1].bars[0].started, false);
  });

  it('uses one scale for every plan, with the origin as a tick', () => {
    const { start, end, ticks } = ganttOf(comparison());
    assert.deepEqual([start, end], [-20, 150]);
    assert.ok(ticks.includes(0));
    assert.ok(ticks.every((tick) => tick >= start && tick <= end));
    assert.ok(ticks.every((tick) => !Object.is(tick, -0)));
  });

  it('long plans get a wider chart, up to a limit', () => {
    const long = (last) => {
      const one = comparison();
      one.plans[0].result.activities[1].cooking.endOffset = last;
      return ganttOf(one);
    };
    assert.equal(ganttOf(comparison()).minWidth, 560);
    assert.ok(long(5_000).minWidth > 1_000);
    assert.equal(long(1_000_000).minWidth, 16_000);
    assert.ok(long(5_000).ticks.length > 12);
  });

  it('draws nothing without activities', () => {
    assert.equal(ganttOf(undefined), null);
    assert.equal(ganttOf({ plans: [{ algorithm: {}, result: null }] }), null);
    const one = comparison();
    for (const { result } of one.plans) if (result) result.activities = [];
    assert.equal(ganttOf(one), null);
  });

  it('keeps the values of the back end in the summary', () => {
    assert.deepEqual(
      summaryRows(comparison()).map((r) => [
        r.method,
        r.waiting,
        r.gap,
        r.finish,
        r.runtimeMs,
        r.best,
        r.error,
      ]),
      [
        ['baseline', 275, 0, 150, 0, false, null],
        ['constructive', 235, 0, 110, 2, true, null],
        [
          'exhaustive',
          null,
          null,
          null,
          null,
          false,
          'AI_SEARCH_BUDGET_EXHAUSTED',
        ],
      ]
    );
    assert.deepEqual(summaryRows(undefined), []);
  });

  it('lists the tables by confirmation and the pizzas with the times of each method', () => {
    assert.deepEqual(comparisonTables(comparison()), [
      { groupId: 'g1', deliveryMarker: null },
      { groupId: 'g2', deliveryMarker: 'M02' },
    ]);
    const rows = pizzaRows(comparison());
    assert.deepEqual(
      rows.map(({ pizzaId, deliveryMarker }) => [pizzaId, deliveryMarker]),
      [
        ['p1', null],
        ['p2', 'M02'],
      ]
    );
    assert.equal(rows[1].byMethod.constructive.assembly.employeeId, 'emp-2');
  });

  it('writes the times as minutes and seconds', () => {
    assert.deepEqual([0, 65, -65, 3600].map(clockOffset), [
      '0:00',
      '1:05',
      '-1:05',
      '60:00',
    ]);
  });

  it('has the same texts in every language', () => {
    const [first, ...others] = Object.values(web11Messages).map(
      ({ ai }) => ai.prep.compare
    );
    const shape = (texts) => Object.keys(texts).sort();
    for (const texts of others) assert.deepEqual(shape(texts), shape(first));
    for (const { parameters } of ALGORITHMS)
      for (const { name } of parameters) assert.ok(first.parameters[name]);
  });
});
