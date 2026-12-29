import { afterEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  BomProblemCode,
  TIMING_PARAMETERS,
  kitchenTimingOf,
  nameProblems,
  resolveBom,
} from '../../src/features/visualization3d/plan/special-pizza-bom.js';
import { toSpecialPizzaOptions } from '../../src/features/visualization3d/plan/special-pizza-options.js';
import {
  clearSelection,
  prefillSelection,
  selectSize,
  toggleIngredient,
} from '../../src/features/visualization3d/plan/special-pizza-selection.js';
import { plansApi } from '../../src/features/visualization3d/plan/plan-api.js';
import { messages } from '../../src/shared/i18n/message.js';

const component = (id, typeId, units) => ({
  id,
  name: `Name of ${id}`,
  typeId,
  allergens: [],
  prices: Object.entries(units).map(([sizeId, stockUnits]) => ({
    sizeId,
    price: 1,
    stockUnits,
  })),
});
const pizza = (productId, defaultComponentIds, unavailableComponents = []) => ({
  productId,
  name: productId,
  defaultComponentIds,
  unavailableComponents,
  sizes: [
    { sizeId: 'm', name: 'Medium' },
    { sizeId: 'l', name: 'Large' },
  ],
});
const OPTIONS = toSpecialPizzaOptions({
  pizzas: [
    pizza('good', ['thin', 'tomato', 'mozzarella', 'olives']),
    pizza(
      'broken',
      ['thin', 'thick', 'old', 'gone', 'dip', 'new'],
      [
        { id: 'old', name: 'Old sauce' },
        { id: 'gone', name: null },
      ]
    ),
  ],
  componentTypes: [
    { id: 't1', name: 'Dough', preparationRole: 'DOUGH' },
    { id: 't2', name: 'Sauce', preparationRole: 'SAUCE' },
    { id: 't3', name: 'Cheese', preparationRole: 'CHEESE' },
    { id: 't4', name: 'Topping', preparationRole: 'TOPPING' },
    { id: 't9', name: 'Dip', preparationRole: null },
  ],
  components: [
    component('thin', 't1', { m: 1, l: 2 }),
    component('thick', 't1', { m: null, l: 3 }),
    component('tomato', 't2', { m: null, l: null }),
    component('mozzarella', 't3', { m: 1, l: 2 }),
    component('olives', 't4', { m: 1, l: 1 }),
    component('ham', 't4', { m: 1 }),
    component('dip', 't9', { m: 1 }),
    component('new', 't4', {}),
  ],
});

const sizeRule = (pizzaSizeId) => ({
  pizzaSizeId,
  assemblyRule: {
    doughBaseSeconds: 20,
    doughPerUnitSeconds: 5,
    sauceBaseSeconds: 0,
    saucePerDoughUnitSeconds: 3,
    perToppingOrCheeseEntrySeconds: 3,
  },
  cookingRule: {
    baseDurationSeconds: 60,
    perDoughUnitSeconds: 10,
    perToppingEntrySeconds: 5,
  },
});
const TIMING = { hasKitchen: true, sizeRules: [sizeRule('m'), sizeRule('l')] };

const choose = (sizeId, ...ids) =>
  ids.reduce(
    (selection, id) =>
      toggleIngredient(
        selection,
        OPTIONS.ingredients.find((one) => one.id === id)
      ),
    selectSize(clearSelection(), sizeId)
  );
const problemsOf = (selection, timing = TIMING, options = OPTIONS) =>
  resolveBom(options, selection, timing).problems;

describe('special pizza BOM: resolution (VIS09)', () => {
  it('has the dough units and the entries of the chosen size, in assembly order', () => {
    const { ok, bom } = resolveBom(
      OPTIONS,
      choose('l', 'olives', 'mozzarella', 'thin', 'tomato'),
      TIMING
    );
    assert.equal(ok, true);
    assert.deepEqual(
      [bom.sizeId, bom.sizeName, bom.doughUnits],
      ['l', 'Large', 2]
    );
    assert.deepEqual(
      bom.entries.map(({ id, role, stockUnits }) => [id, role, stockUnits]),
      [
        ['thin', 'DOUGH', 2],
        ['tomato', 'SAUCE', null],
        ['mozzarella', 'CHEESE', 2],
        ['olives', 'TOPPING', 1],
      ]
    );
  });

  it('follows the size', () => {
    const { bom } = resolveBom(OPTIONS, choose('m', 'thin'), TIMING);
    assert.equal(bom.doughUnits, 1);
  });

  it('is the same for a pizza of the menu', () => {
    const { selection } = prefillSelection(OPTIONS.pizzas[0], {
      findIngredient: (id) => OPTIONS.ingredients.find((one) => one.id === id),
      sizeId: 'm',
    });
    assert.equal(resolveBom(OPTIONS, selection, TIMING).bom.entries.length, 4);
    assert.deepEqual(
      problemsOf(selection, { ...TIMING, sizeRules: [sizeRule('l')] }),
      [{ code: 'TIMING_RULE_MISSING', sizeName: 'Medium' }]
    );
  });
});

describe('special pizza BOM: refused, naming the cause (VIS09)', () => {
  it('needs a size and a dough', () => {
    assert.deepEqual(problemsOf(choose(null, 'ham')), [
      { code: 'SIZE_REQUIRED' },
      { code: 'TOO_FEW', role: 'DOUGH' },
    ]);
  });

  it('names each ingredient without a configuration for the size', () => {
    assert.deepEqual(problemsOf(choose('l', 'thin', 'ham')), [
      {
        code: 'SIZE_NOT_CONFIGURED',
        id: 'ham',
        name: 'Name of ham',
        sizeName: 'Large',
      },
    ]);
  });

  it('never assumes the dough units of the size', () => {
    const [problem, ...others] = problemsOf(choose('m', 'thick'));
    assert.deepEqual(others, []);
    assert.deepEqual(
      [problem.code, problem.name, problem.sizeName],
      ['DOUGH_UNITS_MISSING', 'Name of thick', 'Medium']
    );
  });

  it('names each timing parameter that is missing or invalid; zero is valid', () => {
    const rule = sizeRule('m');
    delete rule.assemblyRule.doughPerUnitSeconds;
    rule.cookingRule.perToppingEntrySeconds = -1;
    assert.deepEqual(
      problemsOf(choose('m', 'thin'), {
        hasKitchen: true,
        sizeRules: [rule],
      }).map(({ code, parameter }) => [code, parameter]),
      [
        ['TIMING_PARAMETER_MISSING', 'assemblyRule.doughPerUnitSeconds'],
        ['TIMING_PARAMETER_MISSING', 'cookingRule.perToppingEntrySeconds'],
      ]
    );
  });

  it('is not valid before the timing is read, or without an active kitchen', () => {
    const selection = choose('m', 'thin');
    assert.deepEqual(resolveBom(OPTIONS, selection, undefined).problems, [
      { code: 'TIMING_NOT_READ' },
    ]);
    assert.deepEqual(problemsOf(selection, kitchenTimingOf(null)), [
      { code: 'NO_ACTIVE_KITCHEN' },
    ]);
  });

  it('reports what was chosen and then left the menu', () => {
    const later = {
      ...OPTIONS,
      sizes: OPTIONS.sizes.slice(0, 1),
      ingredients: OPTIONS.ingredients.filter(({ id }) => id !== 'ham'),
      excluded: [{ id: 'ham', name: 'Ham', reason: 'UNAVAILABLE' }],
    };
    assert.deepEqual(problemsOf(choose('l', 'thin', 'ham'), TIMING, later), [
      { code: 'SIZE_UNAVAILABLE' },
      { code: 'UNAVAILABLE', id: 'ham', name: 'Ham' },
    ]);
  });

  it('names every ingredient of a refused recipe, with its reason', () => {
    const { problems } = prefillSelection(OPTIONS.pizzas[1], {
      findIngredient: (id) => OPTIONS.ingredients.find((one) => one.id === id),
    });
    assert.deepEqual(nameProblems(OPTIONS, problems), [
      { code: 'UNAVAILABLE', id: 'old', name: 'Old sauce' },
      { code: 'UNAVAILABLE', id: 'gone', name: null },
      { code: 'NO_PREPARATION_ROLE', id: 'dip', name: 'Name of dip' },
      { code: 'NO_SIZE', id: 'new', name: 'Name of new' },
      {
        code: 'TOO_MANY',
        role: 'DOUGH',
        max: 1,
        names: ['Name of thin', 'Name of thick'],
      },
    ]);
  });

  it('has a text for every problem and parameter, in every language', () => {
    for (const [language, { viewerPlan }] of Object.entries(messages)) {
      const { problems, parameters } = viewerPlan.special.overlay;
      for (const code of Object.values(BomProblemCode))
        assert.ok(problems[code], `${language}: ${code}`);
      for (const parameter of TIMING_PARAMETERS)
        assert.ok(
          parameters[parameter.split('.')[1]],
          `${language}: ${parameter}`
        );
    }
  });
});

describe('special pizza BOM: timing of the active kitchen (VIS09)', () => {
  afterEach(() => mock.restoreAll());

  it('uses the highest rule version, like the back end', () => {
    const preparationRuleVersions = [
      { version: 2, sizeRules: [sizeRule('l')] },
      { version: 1, sizeRules: [sizeRule('m')] },
    ];
    assert.deepEqual(
      kitchenTimingOf({ content: { preparationRuleVersions } }),
      {
        hasKitchen: true,
        sizeRules: [sizeRule('l')],
      }
    );
    assert.deepEqual(kitchenTimingOf({ content: {} }).sizeRules, []);
  });

  it('only reads; no active kitchen is an answer, another failure is not', async () => {
    let status = 404;
    const send = mock.method(globalThis, 'fetch', async () =>
      Response.json({ error: { status } }, { status })
    );
    assert.equal(await plansApi.getActiveKitchen(), null);
    const [url, init] = send.mock.calls[0].arguments;
    assert.match(String(url), /\/kitchen-configurations\/active$/);
    assert.equal(init?.method ?? 'GET', 'GET');
    status = 500;
    await assert.rejects(plansApi.getActiveKitchen(), { status: 500 });
  });
});
