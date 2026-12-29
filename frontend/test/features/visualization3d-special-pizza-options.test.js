import { afterEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  OptionsView,
  optionsView,
  toSpecialPizzaOptions,
} from '../../src/features/visualization3d/plan/special-pizza-options.js';
import {
  prefillSelection,
  validateSelection,
} from '../../src/features/visualization3d/plan/special-pizza-selection.js';
import { plansApi } from '../../src/features/visualization3d/plan/plan-api.js';
import { messages } from '../../src/shared/i18n/message.js';

const GLUTEN = { id: 'a1', name: 'Gluten' };
const component = (id, typeId, sizeIds = ['m', 'l'], allergens = []) => ({
  id,
  name: `Name of ${id}`,
  typeId,
  allergens,
  prices: sizeIds.map((sizeId) => ({ sizeId, price: 1, stockUnits: 2 })),
});
const type = (id, preparationRole) => ({
  id,
  name: `Type ${id}`,
  preparationRole,
});
const menuOf = (changes = {}) => ({
  pizzas: [
    {
      productId: 'p1',
      name: 'Margherita',
      defaultComponentIds: ['thin', 'tomato'],
      sizes: [
        { sizeId: 'm', name: 'Medium' },
        { sizeId: 'l', name: 'Large' },
      ],
    },
    { productId: 'p2', sizes: [{ sizeId: 'm', name: 'Medium' }] },
    { productId: 'p3', sizes: [] },
  ],
  componentTypes: [
    type('t1', 'DOUGH'),
    type('t2', 'SAUCE'),
    type('t4', 'TOPPING'),
    type('t9', null),
  ],
  components: [
    component('ham', 't4', ['m']),
    component('mayo', 't9'),
    component('thin', 't1', ['m', 'l'], [GLUTEN]),
    component('tomato', 't2'),
  ],
  ...changes,
});
const idsOf = (list) => list.map(({ id }) => id);

describe('special pizza options (VIS09)', () => {
  it('has each size once and only the pizzas with a size', () => {
    const { sizes, pizzas } = toSpecialPizzaOptions(menuOf());
    assert.deepEqual(sizes, [
      { id: 'm', name: 'Medium' },
      { id: 'l', name: 'Large' },
    ]);
    assert.deepEqual(
      pizzas.map(({ productId }) => productId),
      ['p1', 'p2']
    );
  });

  it('gives each ingredient its role, sizes and allergens, in assembly order', () => {
    const { ingredients } = toSpecialPizzaOptions(menuOf());
    assert.deepEqual(idsOf(ingredients), ['thin', 'tomato', 'ham']);
    assert.deepEqual(ingredients[0], {
      id: 'thin',
      name: 'Name of thin',
      role: 'DOUGH',
      typeName: 'Type t1',
      allergens: [GLUTEN],
      sizeIds: ['m', 'l'],
      stockUnits: { m: 2, l: 2 },
    });
    assert.deepEqual(ingredients[2].sizeIds, ['m']);
  });

  it('says why an ingredient is not offered', () => {
    const { excluded } = toSpecialPizzaOptions(
      menuOf({
        pizzas: [
          {
            productId: 'p1',
            sizes: [{ sizeId: 'm', name: 'Medium' }],
            unavailableComponents: [{ id: 'old', name: 'Old sauce' }],
          },
        ],
        components: [component('mayo', 't9'), component('new', 't4', [])],
      })
    );
    assert.deepEqual(excluded, [
      { id: 'old', name: 'Old sauce', reason: 'UNAVAILABLE' },
      { id: 'mayo', name: 'Name of mayo', reason: 'NO_PREPARATION_ROLE' },
      { id: 'new', name: 'Name of new', reason: 'NO_SIZE' },
    ]);
  });

  it('leaves out what the kitchen does not support', () => {
    const offered = (components) =>
      idsOf(toSpecialPizzaOptions(menuOf({ components })).ingredients);
    assert.deepEqual(offered([component('mayo', 't9')]), []);
    assert.deepEqual(offered([component('lost', 'no-such-type')]), []);
    assert.deepEqual(offered([component('new', 't4', [])]), []);
  });

  it('never invents options', () => {
    const nothing = { sizes: [], ingredients: [], excluded: [], pizzas: [] };
    assert.deepEqual(toSpecialPizzaOptions(undefined), nothing);
    assert.deepEqual(toSpecialPizzaOptions({}), nothing);
  });

  it('is the catalogue of the selection model', () => {
    const { ingredients, pizzas } = toSpecialPizzaOptions(menuOf());
    const { ok, selection } = prefillSelection(pizzas[0], {
      findIngredient: (id) => ingredients.find((option) => option.id === id),
      sizeId: 'm',
    });
    assert.equal(ok, true);
    assert.deepEqual(validateSelection(selection), []);
  });
});

describe('special pizza options: what is shown (VIS09)', () => {
  const options = toSpecialPizzaOptions(menuOf());
  const error = new Error('down');

  it('loads, fails or is ready', () => {
    assert.equal(optionsView({}), OptionsView.LOADING);
    assert.equal(optionsView({ error }), OptionsView.FAILED);
    assert.equal(optionsView({ options }), OptionsView.READY);
  });

  it('keeps the options that were read when a later read fails', () => {
    assert.equal(optionsView({ options, error }), OptionsView.READY);
  });

  it('is empty without a size or a dough', () => {
    const view = (changes) =>
      optionsView({ options: toSpecialPizzaOptions(menuOf(changes)) });
    assert.equal(view({ pizzas: [] }), OptionsView.EMPTY);
    assert.equal(
      view({ components: [component('ham', 't4')] }),
      OptionsView.EMPTY
    );
  });

  it('has its texts in every language', () => {
    for (const [language, { viewerPlan }] of Object.entries(messages))
      for (const key of ['empty', 'failed', 'outdated'])
        assert.ok(viewerPlan.special.options[key], `${language}: ${key}`);
  });
});

describe('special pizza options: request (VIS09)', () => {
  afterEach(() => mock.restoreAll());

  it('reads the menu once, without writing anything', async () => {
    const send = mock.method(globalThis, 'fetch', async () =>
      Response.json(menuOf())
    );
    assert.deepEqual(await plansApi.menu(), menuOf());
    assert.equal(send.mock.callCount(), 1);
    const [url, init] = send.mock.calls[0].arguments;
    assert.match(String(url), /\/orders\/menu$/);
    assert.equal(init?.method ?? 'GET', 'GET');
  });

  it('passes a failure on, with no options in its place', async () => {
    mock.method(globalThis, 'fetch', async () =>
      Response.json({ error: { code: 'INTERNAL' } }, { status: 500 })
    );
    await assert.rejects(plansApi.menu(), { status: 500 });
  });
});
