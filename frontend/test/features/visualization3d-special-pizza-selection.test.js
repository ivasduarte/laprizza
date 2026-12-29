import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  CARDINALITY,
  IngredientRole,
  SelectionProblemCode,
  clearSelection,
  componentIdsOf,
  prefillSelection,
  selectSize,
  toggleIngredient,
  validateSelection,
} from '../../src/features/visualization3d/plan/special-pizza-selection.js';
import { toSimulationRequest } from '../../src/features/visualization3d/plan/special-pizza.js';

const { DOUGH, SAUCE, CHEESE, TOPPING } = IngredientRole;
const INGREDIENTS = {
  classic: DOUGH,
  thin: DOUGH,
  tomato: SAUCE,
  pesto: SAUCE,
  mozzarella: CHEESE,
  cheddar: CHEESE,
  ham: TOPPING,
  olives: TOPPING,
  basil: TOPPING,
};
const ingredient = (id) => ({ id, role: INGREDIENTS[id] });
const choose = (...ids) =>
  ids.reduce(
    (selection, id) => toggleIngredient(selection, ingredient(id)),
    clearSelection()
  );
/** Catalogue lookup that S2 will provide. */
const mockFind = () =>
  mock.fn((id) => (INGREDIENTS[id] ? ingredient(id) : undefined));
const pizzaOf = (...defaultComponentIds) => ({
  productId: 'p1',
  defaultComponentIds,
  sizes: [{ sizeId: 'm' }, { sizeId: 'l' }],
});

describe('special pizza selection (VIS09)', () => {
  it('has the cardinality of the default component types', () => {
    assert.deepEqual(CARDINALITY, {
      DOUGH: { min: 1, max: 1 },
      SAUCE: { min: 0, max: 1 },
      CHEESE: { min: 0, max: 1 },
      TOPPING: { min: 0, max: null },
    });
  });

  it('starts empty, which is not a valid pizza', () => {
    assert.deepEqual(validateSelection(clearSelection()), [
      { code: SelectionProblemCode.SIZE_REQUIRED },
      { code: SelectionProblemCode.TOO_FEW, role: DOUGH, min: 1, count: 0 },
    ]);
  });

  it('accepts a size and a dough alone, and a pizza with everything', () => {
    assert.deepEqual(validateSelection(selectSize(choose('thin'), 'm')), []);
    const all = choose(...Object.keys(INGREDIENTS));
    assert.deepEqual(validateSelection(selectSize(all, 'm')), []);
  });

  it('rejects a pizza without dough or without size', () => {
    const codes = (selection) =>
      validateSelection(selection).map(({ code }) => code);
    assert.deepEqual(codes(selectSize(choose('tomato', 'ham'), 'm')), [
      SelectionProblemCode.TOO_FEW,
    ]);
    assert.deepEqual(codes(choose('thin')), [
      SelectionProblemCode.SIZE_REQUIRED,
    ]);
    assert.deepEqual(codes(selectSize(selectSize(choose('thin'), 'm'), '')), [
      SelectionProblemCode.SIZE_REQUIRED,
    ]);
  });

  it('replaces the dough, sauce and cheese, and adds up the toppings', () => {
    const selection = choose(
      'classic',
      'thin',
      'tomato',
      'pesto',
      'mozzarella',
      'cheddar',
      'ham',
      'olives',
      'basil'
    );
    assert.equal(selection.dough, 'thin');
    assert.equal(selection.sauce, 'pesto');
    assert.equal(selection.cheese, 'cheddar');
    assert.deepEqual(selection.toppings, ['ham', 'olives', 'basil']);
  });

  it('removes a chosen ingredient when it is pressed again', () => {
    for (const id of ['thin', 'tomato', 'mozzarella', 'ham'])
      assert.deepEqual(choose(id, id), clearSelection());
    assert.deepEqual(choose('ham', 'olives', 'ham').toppings, ['olives']);
  });

  it('refuses an ingredient the kitchen cannot prepare', () => {
    for (const invalid of [
      { id: 'dip', role: 'DIP' },
      { id: 'dip' },
      { role: DOUGH },
      undefined,
    ])
      assert.throws(
        () => toggleIngredient(clearSelection(), invalid),
        RangeError
      );
  });

  it('never changes a previous selection', () => {
    const before = choose('thin', 'ham');
    toggleIngredient(before, ingredient('olives'));
    selectSize(before, 'm');
    assert.deepEqual(before, choose('thin', 'ham'));
    assert.throws(() => before.toppings.push('olives'), TypeError);
    assert.throws(() => {
      before.dough = 'classic';
    }, TypeError);
  });

  it('gives the ingredients of the simulation request in assembly order', () => {
    const componentIds = componentIdsOf(
      choose('ham', 'mozzarella', 'tomato', 'thin', 'basil')
    );
    assert.deepEqual(componentIds, [
      'thin',
      'tomato',
      'mozzarella',
      'ham',
      'basil',
    ]);
    const { pizza } = toSimulationRequest({
      pizzaProductId: 'p1',
      sizeId: 'm',
      componentIds,
    });
    assert.deepEqual(pizza.componentIds, componentIds);
    assert.deepEqual(componentIdsOf(clearSelection()), []);
  });
});

describe('special pizza pre-filled from a predefined pizza (VIS09)', () => {
  it('takes the recipe, looking up each ingredient once', () => {
    const findIngredient = mockFind();
    const { ok, selection } = prefillSelection(
      pizzaOf('ham', 'thin', 'tomato', 'mozzarella', 'olives'),
      { findIngredient, sizeId: 'l' }
    );
    assert.equal(ok, true);
    assert.deepEqual(selection, {
      pizzaProductId: 'p1',
      sizeId: 'l',
      dough: 'thin',
      sauce: 'tomato',
      cheese: 'mozzarella',
      toppings: ['ham', 'olives'],
    });
    assert.deepEqual(validateSelection(selection), []);
    assert.deepEqual(
      findIngredient.mock.calls.map((call) => call.arguments),
      [['ham'], ['thin'], ['tomato'], ['mozzarella'], ['olives']]
    );
  });

  it('asks for the size again when the pizza is not offered in it', () => {
    for (const sizeId of ['xl', null, undefined]) {
      const { selection } = prefillSelection(pizzaOf('thin'), {
        findIngredient: mockFind(),
        sizeId,
      });
      assert.equal(selection.sizeId, null);
      assert.deepEqual(validateSelection(selection), [
        { code: SelectionProblemCode.SIZE_REQUIRED },
      ]);
    }
  });

  it('can be changed and cleared like any other selection', () => {
    const { selection } = prefillSelection(pizzaOf('thin', 'ham'), {
      findIngredient: mockFind(),
      sizeId: 'm',
    });
    const changed = toggleIngredient(selection, ingredient('ham'));
    assert.equal(changed.pizzaProductId, 'p1');
    assert.deepEqual(componentIdsOf(changed), ['thin']);
    assert.deepEqual(componentIdsOf(clearSelection()), []);
    assert.equal(clearSelection().pizzaProductId, null);
  });

  it('refuses a recipe that breaks the rules, with every problem', () => {
    const result = prefillSelection(
      pizzaOf('tomato', 'pesto', 'ham', 'ham', 'dip'),
      { findIngredient: mockFind(), sizeId: 'm' }
    );
    assert.deepEqual(result, {
      ok: false,
      problems: [
        { code: SelectionProblemCode.DUPLICATE_INGREDIENT, ids: ['ham'] },
        { code: SelectionProblemCode.UNKNOWN_INGREDIENT, ids: ['dip'] },
        { code: SelectionProblemCode.TOO_FEW, role: DOUGH, min: 1, count: 0 },
        {
          code: SelectionProblemCode.TOO_MANY,
          role: SAUCE,
          max: 1,
          count: 2,
          ids: ['tomato', 'pesto'],
        },
      ],
    });
  });

  it('refuses two doughs and two cheeses, but not many toppings', () => {
    const tooMany = (...ids) => {
      const { problems = [] } = prefillSelection(pizzaOf(...ids), {
        findIngredient: mockFind(),
      });
      return problems.map(({ code, role }) => [code, role]);
    };
    assert.deepEqual(tooMany('thin', 'classic', 'mozzarella', 'cheddar'), [
      [SelectionProblemCode.TOO_MANY, DOUGH],
      [SelectionProblemCode.TOO_MANY, CHEESE],
    ]);
    assert.deepEqual(tooMany('thin', 'ham', 'olives', 'basil'), []);
  });
});
