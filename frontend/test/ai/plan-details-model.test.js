import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  activityRows,
  candidateRows,
  diagnosticsOf,
  objectiveRows,
  searchNotes,
  signedSeconds,
  tableRows,
  timeAt,
} from '../../src/features/ai/preparation/plan-details-model.js';
import { messages } from '../../src/shared/i18n/message.js';
import { sharedExample } from '../support/schedule-example.js';

const examplePlan = () => {
  const { request, snapshot, result } = sharedExample();
  return { id: 'plan-1', input: { request, snapshot }, result };
};

describe('plan details: times (WEB11)', () => {
  it('converts offsets through the plan origin, whatever its timezone', () => {
    const { result } = examplePlan();
    const iso = (origin, offset) =>
      timeAt({ ...result, planOrigin: origin }, offset).toISOString();
    assert.equal(iso(result.planOrigin, 135), '2026-12-10T10:02:15.000Z');
    assert.equal(iso(result.planOrigin, -14), '2026-12-10T09:59:46.000Z');
    assert.equal(
      iso('2026-12-10T11:00:00+01:00', 135),
      '2026-12-10T10:02:15.000Z'
    );
  });

  it('matches the absolute times of the snapshot', () => {
    const plan = examplePlan();
    const { groups } = plan.input.snapshot.queue;
    for (const table of tableRows(plan)) {
      const group = groups.find(({ id }) => id === table.groupId);
      assert.equal(
        timeAt(plan.result, table.confirmedOffset).getTime(),
        Date.parse(group.confirmedAt)
      );
    }
  });

  it('has no time without a value or an origin', () => {
    assert.equal(timeAt(examplePlan().result, null), null);
    assert.equal(timeAt({}, 10), null);
  });

  it('shows the sign of an offset', () => {
    assert.deepEqual([-14, 0, 135].map(signedSeconds), [
      '-14 s',
      '+0 s',
      '+135 s',
    ]);
  });
});

describe('plan details: search (AI12)', () => {
  const keys = (search) => searchNotes(search).map(({ key }) => key);

  it('only compares with a total when the method knows it', () => {
    assert.deepEqual(searchNotes(undefined), []);
    assert.deepEqual(
      searchNotes({
        status: 'timed_out',
        evaluated: 6,
        theoreticalPermutations: 24,
      }),
      [{ key: 'search', evaluated: 6, total: 24 }]
    );
    assert.deepEqual(searchNotes({ status: 'complete', evaluated: 1 }), [
      { key: 'evaluated', evaluated: 1 },
    ]);
  });

  it('says when it is a local optimum and when the previous order was kept', () => {
    const search = { status: 'local_optimum', evaluated: 40, improvements: 2 };
    assert.deepEqual(keys(search), ['evaluated', 'localOptimum']);
    assert.deepEqual(
      keys({ status: 'complete', evaluated: 1, protectionFallback: true }),
      ['evaluated', 'protectionFallback']
    );
    assert.deepEqual(keys({ status: 'budget_exhausted', evaluated: 5 }), [
      'evaluated',
    ]);
  });

  it('AI12: marks the heuristic that won and says when both are equal', () => {
    const candidates = [
      { name: 'constructive', totalWaitingSeconds: 460 },
      { name: 'insertion-local-search', totalWaitingSeconds: 439 },
    ];
    const search = {
      status: 'complete',
      evaluated: 41,
      winner: 'insertion-local-search',
      tie: false,
      candidates,
    };
    assert.deepEqual(candidateRows(search), [
      { ...candidates[0], won: false },
      { ...candidates[1], won: true },
    ]);
    assert.deepEqual(keys(search), ['evaluated']);
    assert.deepEqual(keys({ ...search, tie: true }), ['evaluated', 'tie']);
    assert.deepEqual(candidateRows(undefined), []);
    assert.deepEqual(candidateRows({ status: 'complete' }), []);
  });

  it('has the texts in every language', () => {
    for (const { ai } of Object.values(messages)) {
      const texts = ai.prep.details;
      for (const key of [
        'search',
        'evaluated',
        'localOptimum',
        'winner',
        'notChosen',
        'tie',
        'protectionFallback',
        'runtime',
      ])
        assert.ok(texts[key], key);
      assert.ok(ai.prep.warnings.search_budget_exhausted);
    }
  });
});

describe('plan details: metrics (WEB11)', () => {
  it('lists the totals in the priority order of the AI', () => {
    assert.deepEqual(objectiveRows(examplePlan().result), [
      { key: 'totalWaitingSeconds', priority: 1, value: 439 },
      { key: 'totalReadinessGapSeconds', priority: 2, value: 52 },
    ]);
  });

  it('shows the values of each table as the AI sent them, with its order', () => {
    const plan = examplePlan();
    const rows = tableRows(plan);
    assert.deepEqual(
      rows.map((r) => [
        r.deliveryMarker,
        r.orderId,
        r.waitingSeconds,
        r.readinessGapSeconds,
      ]),
      [
        ['M03', 'ord-0000', 140, 34],
        ['M07', 'ord-0001', 153, 18],
        ['M12', 'ord-0002', 146, 0],
      ]
    );
    rows.forEach((row, index) => {
      const { orderId } = row;
      assert.deepEqual(row, {
        ...plan.result.tables[index],
        orderId,
        special: false,
      });
    });
  });

  it('never merges two orders that used the same marker', () => {
    const plan = examplePlan();
    plan.result.tables.forEach((table) => (table.deliveryMarker = 'M07'));
    assert.equal(tableRows(plan).length, 3);
  });

  it('keeps the dispatch order and the overlapping intervals of the activities', () => {
    const plan = examplePlan();
    plan.result.activities.reverse();
    const rows = activityRows(plan);
    assert.deepEqual(
      rows.map(({ pizzaId }) => pizzaId),
      plan.result.dispatchSequence
    );
    assert.deepEqual(
      rows.map(({ position }) => position),
      [1, 2, 3, 4, 5]
    );
    for (const { position, deliveryMarker, special, ...activity } of rows) {
      assert.ok(position && deliveryMarker && !special);
      assert.ok(
        plan.result.activities.some(
          (sent) => JSON.stringify(sent) === JSON.stringify(activity)
        )
      );
    }
  });

  it('does not fail without a snapshot or a result', () => {
    const { result } = examplePlan();
    assert.equal(tableRows({ result })[0].orderId, null);
    assert.deepEqual(tableRows({}), []);
    assert.deepEqual(activityRows(null), []);
    assert.deepEqual(objectiveRows(undefined), []);
  });
});

describe('plan details: diagnostics (WEB11)', () => {
  it('separates orders left out, other warnings, errors and blocked work', () => {
    const blocked = [
      {
        pizzaId: 'p1',
        groupId: 'g1',
        activity: 'cooking',
        reason: 'no_oven_available',
      },
    ];
    assert.deepEqual(
      diagnosticsOf({
        diagnostics: {
          feasible: false,
          errors: ['bad', { code: 'worse' }],
          blocked,
          warnings: [
            { code: 'queue_truncated', maxOrders: 200 },
            { code: 'order_left_out', groupId: 'g1' },
          ],
        },
      }),
      {
        leftOut: [{ code: 'order_left_out', groupId: 'g1' }],
        warnings: [{ code: 'queue_truncated', maxOrders: 200 }],
        errors: ['bad', 'worse'],
        blocked,
      }
    );
  });

  it('explains every code of the AI service and of the back end in every language', () => {
    const warnings = [
      'activity_overrun',
      'available_from',
      'capacity_reduced',
      'exhaustive_timed_out',
      'fixed_on_unavailable_resource',
      'queue_truncated',
      'unavailable',
      'unavailable_during',
    ];
    const reasons = ['no_employee_available', 'no_oven_available'];
    for (const [language, { ai }] of Object.entries(messages)) {
      for (const code of warnings)
        assert.ok(ai.prep.warnings[code], `${language}: ${code}`);
      for (const reason of reasons)
        assert.ok(ai.prep.details.blocked[reason], `${language}: ${reason}`);
      for (const { key } of objectiveRows(examplePlan().result))
        assert.ok(ai.prep.details[key], `${language}: ${key}`);
    }
  });
});
