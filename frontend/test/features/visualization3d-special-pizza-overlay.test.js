import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ingredientGroups,
  selectionSummary,
} from '../../src/features/visualization3d/plan/special-pizza-overlay-model.js';
import {
  SelectionProblemCode,
  clearSelection,
  selectSize,
  toggleIngredient,
} from '../../src/features/visualization3d/plan/special-pizza-selection.js';
import { messages } from '../../src/shared/i18n/message.js';

const GLUTEN = { id: 'a1', name: 'Gluten' };
const LACTOSE = { id: 'a2', name: 'Lactose' };
const option = (id, role, allergens = [], sizeIds = ['m', 'l']) => ({
  id,
  name: `Name of ${id}`,
  role,
  typeName: `Type ${role}`,
  allergens,
  sizeIds,
});
const OPTIONS = {
  sizes: [
    { id: 'm', name: 'Medium' },
    { id: 'l', name: 'Large' },
  ],
  pizzas: [],
  ingredients: [
    option('thin', 'DOUGH', [GLUTEN]),
    option('mozzarella', 'CHEESE', [LACTOSE]),
    option('ham', 'TOPPING', [], ['m']),
    option('bread', 'TOPPING', [GLUTEN]),
  ],
};
const choose = (...ids) =>
  ids.reduce(
    (selection, id) =>
      toggleIngredient(
        selection,
        OPTIONS.ingredients.find((one) => one.id === id)
      ),
    clearSelection()
  );
const itemOf = (selection, id) =>
  ingredientGroups(OPTIONS, selection)
    .flatMap(({ items }) => items)
    .find(({ ingredient }) => ingredient.id === id);

describe('special pizza overlay: ingredient buttons (VIS09)', () => {
  it('has a group per type with ingredients, in assembly order, with its limits', () => {
    assert.deepEqual(
      ingredientGroups(OPTIONS, clearSelection()).map(
        ({ typeName, min, max, items }) => [typeName, min, max, items.length]
      ),
      [
        ['Type DOUGH', 1, 1, 1],
        ['Type CHEESE', 0, 1, 1],
        ['Type TOPPING', 0, null, 2],
      ]
    );
  });

  it('marks only the chosen ingredients', () => {
    const selection = choose('thin', 'ham');
    assert.deepEqual(
      ['thin', 'mozzarella', 'ham', 'bread'].map(
        (id) => itemOf(selection, id).isSelected
      ),
      [true, false, true, false]
    );
  });

  it('cannot add what has no configuration for the size, only remove it', () => {
    assert.equal(itemOf(clearSelection(), 'ham').isDisabled, false);
    const large = selectSize(clearSelection(), 'l');
    assert.equal(itemOf(large, 'ham').isDisabled, true);
    assert.equal(itemOf(large, 'bread').isDisabled, false);
    const chosen = itemOf(selectSize(choose('ham'), 'l'), 'ham');
    assert.deepEqual([chosen.fitsSize, chosen.isDisabled], [false, false]);
  });
});

describe('special pizza overlay: summary and allergens (VIS09)', () => {
  it('follows the selection, with each allergen once', () => {
    const selection = selectSize(choose('bread', 'mozzarella', 'thin'), 'm');
    const summary = selectionSummary(OPTIONS, selection);
    assert.equal(summary.sizeName, 'Medium');
    assert.deepEqual(
      summary.ingredients.map(({ id }) => id),
      ['thin', 'mozzarella', 'bread']
    );
    assert.deepEqual(summary.allergens, [GLUTEN, LACTOSE]);

    const without = selectionSummary(
      OPTIONS,
      toggleIngredient(selection, OPTIONS.ingredients[1])
    );
    assert.deepEqual(without.allergens, [GLUTEN]);
  });

  it('is empty only with no size and no ingredient', () => {
    const isEmpty = (selection) => selectionSummary(OPTIONS, selection).isEmpty;
    assert.equal(isEmpty(clearSelection()), true);
    assert.equal(isEmpty(choose('ham')), false);
    assert.equal(isEmpty(selectSize(clearSelection(), 'm')), false);
  });

  it('counts chosen ingredients that left the options', () => {
    const later = { ...OPTIONS, ingredients: OPTIONS.ingredients.slice(0, 1) };
    const { ingredients, missing } = selectionSummary(
      later,
      choose('thin', 'ham')
    );
    assert.deepEqual([ingredients.length, missing], [1, 1]);
  });

  it('has a text for every reason to refuse a recipe, in every language', () => {
    const { SIZE_REQUIRED, ...ofRecipe } = SelectionProblemCode;
    assert.ok(SIZE_REQUIRED);
    for (const [language, { viewerPlan }] of Object.entries(messages))
      for (const code of Object.values(ofRecipe))
        assert.ok(
          viewerPlan.special.overlay.problems[code],
          `${language}: ${code}`
        );
  });
});
