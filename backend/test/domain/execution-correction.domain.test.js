import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { correctExecution } from '../../src/domain/preparation-execution/execution-correction.domain.js';
import { at, executionOf, pizzaId, plan } from '../support/execution-history-fixtures.js';

const completed = () => ({ ...executionOf(1, 'COMPLETED'), workItemId: pizzaId(1) });
const correct = (corrections, overrides) =>
  correctExecution({
    execution: completed(),
    enqueuedAt: at(-60),
    assemblyPlan: plan(),
    cookingPlan: plan(),
    corrections,
    reason: ' Recorded late ',
    ...overrides,
  });
const codeOf = (corrections, overrides) => {
  try {
    correct(corrections, overrides);
    return null;
  } catch (err) {
    return err.code;
  }
};

describe('BCK18 correction of a completed execution', () => {
  it('keeps the old and new values and calculates the differences again', () => {
    const { reason, changes, values } = correct({ cooking: { endedAt: at(135) } });
    assert.equal(reason, 'Recorded late');
    assert.deepEqual(changes, [{ field: 'cooking.endedAt', from: at(140), to: at(135) }]);
    assert.deepEqual(values, {
      'cooking.endedAt': at(135),
      'cooking.differences': {
        startDelaySeconds: 0,
        endDelaySeconds: 0,
        plannedDurationSeconds: 80,
        actualDurationSeconds: 80,
        resources: [],
      },
    });
  });

  it('corrects the resources really used', () => {
    const { changes, values } = correct({
      assembly: { employeeId: 'emp-2' },
      cooking: { slot: 2 },
    });
    assert.deepEqual(
      changes.map(({ field, from, to }) => [field, from, to]),
      [
        ['assembly.employeeId', 'emp-1', 'emp-2'],
        ['cooking.slot', 1, 2],
      ],
    );
    assert.deepEqual([values.employeeId, values['cooking.slot']], ['emp-2', 2]);
    assert.deepEqual(values['assembly.differences'].resources, ['DIFFERENT_EMPLOYEE']);
    assert.deepEqual(values['cooking.differences'].resources, ['DIFFERENT_SLOT']);
  });

  it('stores only what changed: an equal value is not a change', () => {
    const { changes, values } = correct({
      assembly: { employeeId: 'emp-1', startedAt: at(5) },
      cooking: { startedAt: at(55) },
    });
    assert.deepEqual(
      changes.map(({ field }) => field),
      ['assembly.startedAt'],
    );
    assert.deepEqual(Object.keys(values), ['startedAt', 'assembly.differences']);
    assert.equal(codeOf({ cooking: { endedAt: at(140), slot: 1 } }), 'CORRECTION_WITHOUT_CHANGES');
  });

  it('needs a completed pizza and a reason', () => {
    const corrections = { cooking: { endedAt: at(135) } };
    const open = { ...executionOf(1, 'COOKED'), workItemId: pizzaId(1) };
    assert.equal(codeOf(corrections, { execution: open }), 'PIZZA_NOT_COMPLETED');
    for (const reason of ['  ', undefined, null]) {
      assert.equal(codeOf(corrections, { reason }), 'CORRECTION_REASON_REQUIRED');
    }
  });

  it('keeps the order submission <= assembly < end <= cooking < end <= completion', () => {
    for (const corrections of [
      { assembly: { startedAt: at(-61) } },
      { assembly: { endedAt: at(0) } },
      { assembly: { endedAt: at(56) } },
      { cooking: { startedAt: at(54) } },
      { cooking: { startedAt: at(140) } },
      { cooking: { endedAt: at(151) } },
    ]) {
      assert.equal(codeOf(corrections), 'INVALID_CHRONOLOGY', JSON.stringify(corrections));
    }
    for (const corrections of [
      { assembly: { startedAt: at(-60) } },
      { cooking: { endedAt: at(150) } },
      // Valid together, although each one alone would not be.
      { assembly: { endedAt: at(60) }, cooking: { startedAt: at(60) } },
    ]) {
      assert.equal(codeOf(corrections), null, JSON.stringify(corrections));
    }
  });

  it('refuses a resource that the kitchen of the plan does not have', () => {
    assert.equal(codeOf({ assembly: { employeeId: 'oven-1' } }), 'EMPLOYEE_NOT_FOUND');
    assert.equal(codeOf({ cooking: { ovenId: 'emp-1' } }), 'OVEN_NOT_FOUND');
    assert.equal(codeOf({ cooking: { slot: 3 } }), 'OVEN_SLOT_NOT_FOUND');
  });

  it('never changes the execution it reads', () => {
    const execution = completed();
    correct({ cooking: { endedAt: at(135) } }, { execution });
    assert.deepEqual(execution, completed());
  });
});
