import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ProblemCode,
  validatePlan,
} from '../../src/features/visualization3d/playback/plan-validator.js';
import { sharedExample, waitingExample } from '../support/schedule-example.js';

// The planning example shared by the back end, AI and viewer (WEB11).
const example = waitingExample();
const resources = example.snapshot.kitchenConfiguration.operationalResources;

const plan = (change = () => {}) => {
  const copy = structuredClone(example.result);
  change(copy);
  return copy;
};
const codes = (outcome) => outcome.problems.map((problem) => problem.code);
const pizza = (copy, id) => copy.activities.find((a) => a.pizzaId === id);

describe('plan validator (VIS08)', () => {
  it('accepts the shared planning example', () => {
    const outcome = validatePlan(plan(), {
      resources,
      knownPizzaIds: new Set(example.snapshot.queue.pizzas.map((p) => p.id)),
      expectedVersions: {
        kitchenConfigurationId: 'kc-demo',
        resourceConfigVersion: 3,
      },
    });
    assert.deepEqual(outcome, { ok: true, problems: [] });
  });

  it('accepts the complete example, with an order already started (WEB11)', () => {
    const { result, snapshot } = sharedExample();
    const outcome = validatePlan(result, {
      resources,
      knownPizzaIds: new Set(snapshot.queue.pizzas.map((p) => p.id)),
    });
    assert.deepEqual(outcome, { ok: true, problems: [] });
  });

  it('rejects something that is not a plan', () => {
    for (const value of [null, undefined, 'plan', {}, { activities: 'x' }]) {
      assert.deepEqual(codes(validatePlan(value, { resources })), [
        ProblemCode.NOT_A_PLAN,
      ]);
    }
  });

  it('rejects an unsupported contract version, status or time unit', () => {
    const outcome = validatePlan(
      plan((p) => {
        p.contractVersion = '2.0';
        p.status = 'invalid_data';
        p.timeUnit = 'minutes';
      }),
      { resources }
    );
    assert.deepEqual(codes(outcome), [
      ProblemCode.UNSUPPORTED_VERSION,
      ProblemCode.NOT_OK_STATUS,
      ProblemCode.UNSUPPORTED_TIME_UNIT,
    ]);
  });

  it('requires an absolute plan origin with timezone', () => {
    for (const origin of ['2026-12-10T10:00:00', 'yesterday', 42, undefined]) {
      const outcome = validatePlan(
        plan((p) => (p.planOrigin = origin)),
        { resources }
      );
      assert.deepEqual(codes(outcome), [ProblemCode.INVALID_PLAN_ORIGIN]);
    }
  });

  it('shows the AI diagnostics of an infeasible plan', () => {
    const outcome = validatePlan(
      plan((p) => {
        p.diagnostics = {
          feasible: false,
          errors: ['oven-1 unavailable'],
          warnings: [],
        };
      }),
      { resources }
    );
    assert.deepEqual(codes(outcome), [ProblemCode.INFEASIBLE]);
    assert.match(outcome.problems[0].message, /oven-1 unavailable/);
  });

  it('blocks a plan bound to another kitchen configuration version', () => {
    const outcome = validatePlan(plan(), {
      resources,
      expectedVersions: {
        kitchenConfigurationId: 'kc-demo',
        resourceConfigVersion: 4,
      },
    });
    assert.deepEqual(codes(outcome), [ProblemCode.VERSION_MISMATCH]);
  });

  it('rejects non-positive durations and inconsistent end offsets', () => {
    const zero = plan((p) => {
      pizza(p, 'ord-0001-0-0').assembly.duration = 0;
    });
    const wrongEnd = plan((p) => {
      pizza(p, 'ord-0001-0-0').cooking.endOffset = 999;
    });
    for (const value of [zero, wrongEnd]) {
      assert.ok(
        codes(validatePlan(value, { resources })).includes(
          ProblemCode.INVALID_INTERVAL
        )
      );
    }
  });

  it('rejects a missing activity or an unknown activity state', () => {
    const missing = plan((p) => delete pizza(p, 'ord-0002-0-0').cooking);
    const state = plan(
      (p) => (pizza(p, 'ord-0002-0-0').assembly.state = 'done')
    );
    assert.ok(
      codes(validatePlan(missing, { resources })).includes(
        ProblemCode.INVALID_ACTIVITY
      )
    );
    assert.ok(
      codes(validatePlan(state, { resources })).includes(
        ProblemCode.INVALID_INTERVAL
      )
    );
  });

  it('accepts work started before the plan origin, with negative offsets (WEB11)', () => {
    const outcome = validatePlan(
      plan((p) => {
        // In progress; the release is rounded up and the start down.
        const first = pizza(p, 'ord-0001-0-0');
        first.releaseOffset = -29;
        Object.assign(first.assembly, {
          startOffset: -30,
          endOffset: 25,
          state: 'in_progress',
        });
        // Completed on the same employee: the rounded offsets overlap by 1 s.
        const second = pizza(p, 'ord-0001-1-0');
        second.releaseOffset = -100;
        Object.assign(second.assembly, {
          employeeId: 'emp-1',
          startOffset: -92,
          endOffset: -29,
          state: 'completed',
        });
        Object.assign(second.cooking, {
          startOffset: -29,
          endOffset: 61,
          state: 'in_progress',
        });
      }),
      { resources }
    );
    assert.deepEqual(outcome, { ok: true, problems: [] });
  });

  it('rejects planned work before the plan origin', () => {
    const outcome = validatePlan(
      plan((p) => {
        const first = pizza(p, 'ord-0001-0-0');
        first.releaseOffset = -40;
        Object.assign(first.assembly, { startOffset: -30, endOffset: 25 });
      }),
      { resources }
    );
    assert.deepEqual(codes(outcome), [ProblemCode.INVALID_INTERVAL]);
  });

  it('rejects planned work on a resource still used by started work', () => {
    const outcome = validatePlan(
      plan((p) => {
        Object.assign(pizza(p, 'ord-0001-0-0').assembly, {
          startOffset: -5,
          endOffset: 56, // emp-1 is planned again at 55
          duration: 61,
          state: 'in_progress',
        });
        Object.assign(pizza(p, 'ord-0001-0-0').cooking, {
          startOffset: 56,
          endOffset: 136,
        });
      }),
      { resources }
    );
    assert.deepEqual(codes(outcome), [ProblemCode.RESOURCE_CONFLICT]);
  });

  it('rejects cooking before assembly ends and assembly before release', () => {
    const outcome = validatePlan(
      plan((p) => {
        const first = pizza(p, 'ord-0001-0-0');
        Object.assign(first.cooking, { startOffset: 50, endOffset: 130 });
        const later = pizza(p, 'ord-0002-0-0');
        later.releaseOffset = 60;
      }),
      { resources }
    );
    assert.deepEqual(codes(outcome), [
      ProblemCode.COOKING_BEFORE_ASSEMBLY,
      ProblemCode.BEFORE_RELEASE,
    ]);
  });

  it('rejects unknown resources, wrong resource types and slots beyond capacity', () => {
    const outcome = validatePlan(
      plan((p) => {
        pizza(p, 'ord-0001-0-0').assembly.employeeId = 'emp-9';
        pizza(p, 'ord-0001-1-0').cooking.ovenId = 'emp-2';
        pizza(p, 'ord-0002-0-0').cooking.slot = 2; // oven-2 has one slot
      }),
      { resources }
    );
    assert.deepEqual(codes(outcome), [
      ProblemCode.UNKNOWN_RESOURCE,
      ProblemCode.WRONG_RESOURCE_TYPE,
      ProblemCode.INVALID_SLOT,
    ]);
  });

  it('rejects a pizza planned twice or not known to the viewer', () => {
    const duplicated = plan((p) =>
      p.activities.push(structuredClone(p.activities[0]))
    );
    assert.ok(
      codes(validatePlan(duplicated, { resources })).includes(
        ProblemCode.DUPLICATE_PIZZA
      )
    );
    const unknown = validatePlan(plan(), {
      resources,
      knownPizzaIds: new Set(['ord-0001-0-0']),
    });
    assert.deepEqual(codes(unknown), [
      ProblemCode.UNKNOWN_PIZZA,
      ProblemCode.UNKNOWN_PIZZA,
    ]);
  });

  it('tells a pizza the viewer rejected apart from one it never received', () => {
    const { problems } = validatePlan(plan(), {
      resources,
      knownPizzaIds: new Set(['ord-0001-0-0']),
      rejectedPizzas: new Map([['ord-0001-1-0', 'INVALID_COMPONENTS']]),
    });
    assert.deepEqual(
      problems.map(({ code, pizzaId, reason }) => [code, pizzaId, reason]),
      [
        [ProblemCode.REJECTED_PIZZA, 'ord-0001-1-0', 'INVALID_COMPONENTS'],
        [ProblemCode.UNKNOWN_PIZZA, 'ord-0002-0-0', undefined],
      ]
    );
  });

  it('requires the dispatch sequence to list every planned pizza once', () => {
    for (const sequence of [
      ['ord-0001-0-0', 'ord-0001-1-0'],
      ['ord-0001-0-0', 'ord-0001-0-0', 'ord-0002-0-0'],
      ['ord-0001-0-0', 'ord-0001-1-0', 'ord-9999-0-0'],
      undefined,
    ]) {
      const outcome = validatePlan(
        plan((p) => (p.dispatchSequence = sequence)),
        { resources }
      );
      assert.deepEqual(codes(outcome), [ProblemCode.DISPATCH_MISMATCH]);
    }
  });

  it('rejects an employee or oven slot used by two pizzas at once', () => {
    const slot = plan((p) => {
      // oven-1 slot 1 already holds ord-0001-0-0 from 55 to 135.
      pizza(p, 'ord-0001-1-0').cooking.slot = 1;
    });
    assert.deepEqual(codes(validatePlan(slot, { resources })), [
      ProblemCode.RESOURCE_CONFLICT,
    ]);
    const employee = plan((p) => {
      // emp-1 assembles ord-0001-0-0 (0-55) and ord-0002-0-0 (55-96).
      pizza(p, 'ord-0001-1-0').assembly.employeeId = 'emp-1';
    });
    assert.deepEqual(codes(validatePlan(employee, { resources })), [
      ProblemCode.RESOURCE_CONFLICT,
      ProblemCode.RESOURCE_CONFLICT,
    ]);
  });

  it('detects an overlap with a long interval that is not the previous one', () => {
    // emp-2 assembles ord-0001-1-0 from 0 to 63; two short assemblies fall
    // inside it without overlapping each other.
    const outcome = validatePlan(
      plan((p) => {
        Object.assign(pizza(p, 'ord-0001-0-0').assembly, {
          employeeId: 'emp-2',
          startOffset: 5,
          endOffset: 15,
          duration: 10,
        });
        Object.assign(pizza(p, 'ord-0002-0-0').assembly, {
          employeeId: 'emp-2',
          startOffset: 20,
          endOffset: 30,
          duration: 10,
        });
      }),
      { resources }
    );
    assert.deepEqual(codes(outcome), [
      ProblemCode.RESOURCE_CONFLICT,
      ProblemCode.RESOURCE_CONFLICT,
    ]);
  });

  it('allows parallel work and a slot reused the instant it is freed', () => {
    const outcome = validatePlan(
      plan((p) => {
        // ord-0002-0-0 moves to oven-1 slot 1 right when ord-0001-0-0 leaves it.
        Object.assign(pizza(p, 'ord-0002-0-0').cooking, {
          ovenId: 'oven-1',
          slot: 1,
          startOffset: 135,
          endOffset: 195,
        });
      }),
      { resources }
    );
    assert.deepEqual(outcome.problems, []);
  });

  it('reports every problem instead of stopping at the first', () => {
    const outcome = validatePlan(
      plan((p) => {
        p.contractVersion = '0.9';
        pizza(p, 'ord-0001-0-0').assembly.employeeId = 'emp-9';
      }),
      { resources }
    );
    assert.equal(outcome.problems.length, 2);
  });
});
