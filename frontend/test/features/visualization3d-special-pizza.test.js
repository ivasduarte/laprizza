import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  simulablePizzas,
  simulationFailure,
  specialActivity,
  toSimulationRequest,
} from '../../src/features/visualization3d/plan/special-pizza.js';
import {
  kitchenOf,
  planNotes,
  toViewerInput,
} from '../../src/features/visualization3d/plan/plan-model.js';
import {
  activityRows,
  tableRows,
} from '../../src/features/ai/preparation/plan-details-model.js';
import { messages } from '../../src/shared/i18n/message.js';
import { sharedExample } from '../support/schedule-example.js';

/** Answer of POST /preparation-plans/special-pizza-simulations, from the shared example. */
const simulated = () => {
  const { snapshot, result } = sharedExample();
  return {
    simulated: true,
    feasible: true,
    inputVersions: { ...result.versions, layoutVersion: 1 },
    specialPizza: { pizzaId: 'ord-0002-0-0', groupId: 'grp-t02' },
    queue: snapshot.queue,
    result,
  };
};
const apiError = (status, code, details = null) => ({
  name: 'ApiError',
  status,
  code,
  details,
});

describe('special pizza request (WEB11)', () => {
  it('sends a menu pizza, or the ingredients chosen in the viewer (VIS09)', () => {
    const ids = { pizzaProductId: 'p1', sizeId: 's1' };
    assert.deepEqual(toSimulationRequest(ids), {
      pizza: { kind: 'PREDEFINED', ...ids },
    });
    assert.deepEqual(toSimulationRequest({ ...ids, componentIds: ['c1'] }), {
      pizza: { kind: 'PERSONALIZED', ...ids, componentIds: ['c1'] },
    });
  });

  it('offers only pizzas with a size', () => {
    const pizzas = [
      { productId: 'a', sizes: [{ sizeId: 's' }] },
      { productId: 'b', sizes: [] },
    ];
    assert.deepEqual(simulablePizzas({ pizzas }), [pizzas[0]]);
    assert.deepEqual(simulablePizzas(undefined), []);
  });
});

describe('special pizza plan (WEB11)', () => {
  it('keeps the simulation mark and the special pizza up to the viewer', () => {
    const plan = simulated();
    const input = toViewerInput(plan);
    assert.equal(input.result, plan.result);
    assert.equal(input.result.simulation, true);
    assert.deepEqual(
      input.pizzas.filter(({ special }) => special).map(({ id }) => id),
      ['ord-0002-0-0']
    );
    assert.equal(kitchenOf(plan), 'kc-demo');
    assert.deepEqual(planNotes(plan, null), []);
  });

  it('says where the AI placed it, without recalculating', () => {
    const { position, cooking } = specialActivity(simulated());
    assert.equal(position, 5);
    assert.deepEqual(
      [cooking.ovenId, cooking.slot, cooking.duration],
      ['oven-2', 1, 60]
    );
    const blocked = simulated();
    blocked.result.activities.pop();
    assert.equal(specialActivity(blocked), null);
  });

  it('marks its rows in the details, and none in an operational plan', () => {
    const plan = simulated();
    const special = (rows) => rows.filter((row) => row.special).length;
    assert.equal(special(tableRows(plan)), 1);
    assert.equal(special(activityRows(plan)), 1);
    delete plan.specialPizza;
    assert.equal(special(tableRows(plan)), 0);
    assert.equal(special(activityRows(plan)), 0);
  });
});

describe('special pizza failures (WEB11)', () => {
  const cases = [
    [apiError(409, 'KITCHEN_CONFIGURATION_NOT_ACTIVE'), 'noKitchen', false],
    [
      apiError(422, 'SPECIAL_PIZZA_NOT_PLANNABLE', { componentTypes: ['Dip'] }),
      'notPlannable',
      false,
    ],
    [
      apiError(422, 'AI_INVALID_DATA', {
        kind: 'snapshot',
        problems: [
          {
            code: 'pizza_timing',
            arguments: [
              'special-1',
              { code: 'missing_size_rule', arguments: ['s-l'] },
            ],
          },
        ],
      }),
      'sizeWithoutRule',
      false,
    ],
    [apiError(422, 'AI_INVALID_DATA', { problems: [] }), 'invalidData', false],
    [apiError(400, 'VALIDATION_ERROR', []), 'invalidInput', false],
    [apiError(503, 'SERVICE_UNAVAILABLE'), 'unavailable', true],
    [{ ...apiError(0, 'TIMEOUT'), outcomeUnknown: true }, 'unavailable', true],
    [apiError(403, 'FORBIDDEN'), 'forbidden', false],
    [new Error('boom'), 'unknown', true],
  ];

  it('explains each one, and only offers to repeat what may work', () => {
    for (const [error, reason, retryable] of cases) {
      const failure = simulationFailure(error);
      assert.deepEqual(
        [failure.reason, failure.retryable],
        [reason, retryable]
      );
    }
    assert.deepEqual(simulationFailure(cases[1][0]).subjects, ['Dip']);
  });

  it('has a text for every reason in every language', () => {
    for (const [language, { viewerPlan }] of Object.entries(messages))
      for (const [, reason] of cases)
        assert.ok(viewerPlan.special.errors[reason], `${language}: ${reason}`);
  });
});
