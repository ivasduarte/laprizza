import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  EXCLUDE_PARAM,
  allergenOptions,
  excludeAllergens,
  parseExcluded,
  toggleExcluded,
} from '../../src/features/catalogue/allergen-filter.js';
import {
  addedAllergens,
  assemblyLayers,
  builderSteps,
  selectionAllergens,
  stepStatus,
} from '../../src/features/orders/pizza-builder-model.js';
import {
  FAVORITES_STORAGE_KEY,
  MAX_FAVORITES,
  createFavoriteStore,
  favoriteIsAvailable,
} from '../../src/features/orders/favorite-pizzas.js';
import {
  ItemKind,
  estimatedTotal,
} from '../../src/features/orders/order-draft.js';
import {
  SIGNATURE_COUNT,
  closedDays,
  dayRangeLabel,
  mapUrl,
  restaurantInfo,
  SIGNATURE_NAMES,
  signatureItems,
  telHref,
} from '../../src/features/home/restaurant-info.js';

const GLUTEN = { id: 'a-gluten', name: 'Gluten' };
const MILK = { id: 'a-milk', name: 'Milk' };
const NUTS = { id: 'a-nuts', name: 'Nuts' };

const MENU = {
  pizzas: [
    {
      productId: 'p1',
      name: 'Margherita',
      defaultComponentIds: ['dough', 'mozzarella'],
      sizes: [
        { sizeId: 'm', name: 'Medium', price: 8.5 },
        { sizeId: 'l', name: 'Large', price: null },
      ],
    },
  ],
  componentTypes: [
    {
      id: 't-top',
      name: 'Toppings',
      assemblyOrder: 3,
      minQuantity: 0,
      maxQuantity: 2,
    },
    {
      id: 't-dough',
      name: 'Dough',
      assemblyOrder: 1,
      minQuantity: 1,
      maxQuantity: 1,
    },
    {
      id: 't-empty',
      name: 'Sauce',
      assemblyOrder: 2,
      minQuantity: 0,
      maxQuantity: null,
    },
  ],
  components: [
    {
      id: 'dough',
      name: 'Classic dough',
      typeId: 't-dough',
      allergens: [GLUTEN],
      prices: [{ sizeId: 'm', price: 3 }],
    },
    {
      id: 'mozzarella',
      name: 'Mozzarella',
      typeId: 't-top',
      allergens: [MILK],
      prices: [{ sizeId: 'm', price: 1.1 }],
    },
    {
      id: 'pesto',
      name: 'Pesto',
      typeId: 't-top',
      allergens: [NUTS, MILK],
      prices: [{ sizeId: 'm', price: 1.2 }],
    },
    {
      id: 'olives',
      name: 'Olives',
      typeId: 't-top',
      allergens: [],
      prices: [],
    },
  ],
};

/** In-memory Storage double (getItem/setItem are node:test mocks). */
function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: mock.fn((key) => (data.has(key) ? data.get(key) : null)),
    setItem: mock.fn((key, value) => data.set(key, String(value))),
  };
}

describe('Catalogue allergen filter', () => {
  const items = [
    { id: '1', name: 'Margherita', allergens: [GLUTEN, MILK] },
    { id: '2', name: 'Marinara', allergens: [GLUTEN] },
    { id: '3', name: 'Salad', allergens: [] },
    { id: '4', name: 'Pesto', allergens: [NUTS, MILK] },
  ];

  it('lists each allergen once, sorted by name', () => {
    assert.deepEqual(allergenOptions(items), [GLUTEN, MILK, NUTS]);
    assert.deepEqual(allergenOptions(undefined), []);
  });

  it('hides every item that contains any excluded allergen', () => {
    assert.deepEqual(
      excludeAllergens(items, ['a-gluten', 'a-nuts']).map((i) => i.id),
      ['3']
    );
    assert.deepEqual(
      excludeAllergens(items, ['a-milk']).map((i) => i.id),
      ['2', '3']
    );
  });

  it('keeps every item when nothing is excluded (and does not mutate the input)', () => {
    const result = excludeAllergens(items, []);
    assert.deepEqual(result, items);
    assert.notEqual(result, items);
  });

  it('reads the URL list without empty or repeated ids, and toggles one id', () => {
    assert.equal(EXCLUDE_PARAM, 'exclude');
    assert.deepEqual(parseExcluded('a, b,,a'), ['a', 'b']);
    assert.deepEqual(parseExcluded(null), []);
    assert.deepEqual(toggleExcluded(['a'], 'b'), ['a', 'b']);
    assert.deepEqual(toggleExcluded(['a', 'b'], 'a'), ['b']);
  });
});

describe('Pizza builder model', () => {
  it('has one step per component type with components, in assembly order', () => {
    assert.deepEqual(
      builderSteps(MENU).map((step) => step.type.id),
      ['t-dough', 't-top']
    );
  });

  it('reports the count of a step against its min and max', () => {
    const [dough, toppings] = builderSteps(MENU);
    assert.deepEqual(stepStatus(dough, []), {
      count: 0,
      min: 1,
      max: 1,
      ok: false,
    });
    assert.equal(stepStatus(dough, ['dough']).ok, true);
    assert.equal(
      stepStatus(toppings, ['mozzarella', 'pesto', 'olives']).ok,
      false
    );
  });

  it('collects the running allergens and the ones a change added', () => {
    assert.deepEqual(selectionAllergens(['dough', 'mozzarella'], MENU), [
      GLUTEN,
      MILK,
    ]);
    assert.deepEqual(
      addedAllergens(
        ['dough', 'mozzarella'],
        ['dough', 'mozzarella', 'pesto'],
        MENU
      ),
      [NUTS]
    );
    assert.deepEqual(addedAllergens(['pesto'], ['mozzarella'], MENU), []);
  });

  it('stacks the chosen components by type, base first', () => {
    const layers = assemblyLayers(['mozzarella', 'dough'], MENU);
    assert.deepEqual(
      layers.map((layer) => [layer.type.id, layer.components.map((c) => c.id)]),
      [
        ['t-dough', ['dough']],
        ['t-top', ['mozzarella']],
      ]
    );
  });
});

describe('Favourite custom pizzas', () => {
  const pizza = {
    name: 'Margherita',
    pizzaProductId: 'p1',
    sizeId: 'm',
    componentIds: ['dough', 'mozzarella'],
  };

  it('keeps favourites per account and notifies subscribers', () => {
    const storage = memoryStorage();
    let ids = 0;
    const store = createFavoriteStore(storage, () => `f${++ids}`);
    const listener = mock.fn();
    const unsubscribe = store.subscribe(listener);

    store.save('user-1', pizza);
    assert.equal(listener.mock.callCount(), 1);
    assert.deepEqual(store.list('user-1'), [{ id: 'f1', ...pizza }]);
    assert.deepEqual(store.list('user-2'), []);
    assert.deepEqual(store.list(null), []);
    assert.equal(
      storage.setItem.mock.calls[0].arguments[0],
      FAVORITES_STORAGE_KEY
    );

    unsubscribe();
    store.remove('user-1', 'f1');
    assert.equal(listener.mock.callCount(), 1);
    assert.deepEqual(store.list('user-1'), []);
  });

  it('does not save the same pizza twice (component order ignored) and caps the list', () => {
    let ids = 0;
    const store = createFavoriteStore(memoryStorage(), () => `f${++ids}`);
    store.save('u', pizza);
    store.save('u', { ...pizza, componentIds: ['mozzarella', 'dough'] });
    assert.equal(store.list('u').length, 1);
    for (let i = 0; i < MAX_FAVORITES + 3; i += 1) {
      store.save('u', { ...pizza, componentIds: ['dough', `extra-${i}`] });
    }
    assert.equal(store.list('u').length, MAX_FAVORITES);
    assert.deepEqual(store.list('u')[0].componentIds, [
      'dough',
      `extra-${MAX_FAVORITES + 2}`,
    ]);
  });

  it('ignores corrupted or malformed storage instead of failing', () => {
    assert.deepEqual(
      createFavoriteStore(
        memoryStorage({ [FAVORITES_STORAGE_KEY]: '{oops' })
      ).list('u'),
      []
    );
    const store = createFavoriteStore(
      memoryStorage({
        [FAVORITES_STORAGE_KEY]: JSON.stringify({
          u: [{ id: 1 }, { id: 'ok', ...pizza }],
        }),
      })
    );
    assert.deepEqual(
      store.list('u').map((f) => f.id),
      ['ok']
    );
  });

  it('still works when the storage refuses to write', () => {
    const storage = memoryStorage();
    storage.setItem.mock.mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    const store = createFavoriteStore(storage);
    assert.doesNotThrow(() => store.save('u', pizza));
  });

  it('is available only while the pizza, the size and the components are on the menu', () => {
    assert.equal(favoriteIsAvailable({ id: 'f', ...pizza }, MENU), true);
    assert.equal(
      favoriteIsAvailable(
        { id: 'f', ...pizza, componentIds: ['dough', 'olives'] },
        MENU
      ),
      false
    );
    assert.equal(
      favoriteIsAvailable({ id: 'f', ...pizza, sizeId: 'xl' }, MENU),
      false
    );
    assert.equal(
      favoriteIsAvailable({ id: 'f', ...pizza, pizzaProductId: 'gone' }, MENU),
      false
    );
  });
});

describe('Cart estimated total', () => {
  it('adds the lines in cents and gives up when a line has no price', () => {
    const draft = {
      items: [
        {
          kind: ItemKind.PREDEFINED,
          pizzaProductId: 'p1',
          sizeId: 'm',
          quantity: 3,
        },
        {
          kind: ItemKind.PERSONALIZED,
          pizzaProductId: 'p1',
          sizeId: 'm',
          componentIds: ['dough', 'mozzarella'],
          quantity: 1,
        },
      ],
    };
    assert.equal(estimatedTotal(draft, MENU), 29.6);
    assert.equal(estimatedTotal({ items: [] }, MENU), 0);
    assert.equal(
      estimatedTotal(
        {
          items: [
            {
              kind: ItemKind.PREDEFINED,
              pizzaProductId: 'p1',
              sizeId: 'l',
              quantity: 1,
            },
          ],
        },
        MENU
      ),
      null
    );
  });
});

describe('Public landing data', () => {
  it('picks the first catalogue items by name when no favourite is on the menu', () => {
    const items = ['Diavola', 'Calzone', 'Margherita', 'Bianca', 'Quattro'].map(
      (name, i) => ({ id: String(i), name })
    );
    assert.deepEqual(
      signatureItems(items).map((item) => item.name),
      ['Bianca', 'Calzone', 'Diavola', 'Margherita']
    );
    assert.equal(SIGNATURE_COUNT, 4);
    assert.deepEqual(signatureItems([{ id: '', name: 'x' }, null]), []);
  });

  it('puts the house favourites first, then the products with a photo', () => {
    const items = [
      'Água Tónica 25cl',
      'Pizza Diabo',
      'Bolo de Bolacha',
      'Pizza Funghi',
      'Pizza da Casa',
    ].map((name, i) => ({ id: String(i), name }));
    assert.deepEqual(
      signatureItems(items, {
        hasPhoto: (name) => name.startsWith('Pizza') || name.startsWith('Água'),
      }).map((item) => item.name),
      ['Pizza da Casa', 'Pizza Diabo', 'Água Tónica 25cl', 'Pizza Funghi']
    );
    assert.deepEqual(SIGNATURE_NAMES, [
      'Pizza da Casa',
      'Pizza Margherita',
      'Pizza Diabo',
      'Pizza Ibérica',
    ]);
  });

  it('formats the opening days and finds the closed ones', () => {
    assert.equal(dayRangeLabel([5, 2, 3, 4], 'en'), 'Tuesday – Friday');
    assert.equal(dayRangeLabel([6, 7], 'en'), 'Saturday and Sunday');
    assert.equal(dayRangeLabel([1], 'pt'), 'segunda-feira');
    assert.deepEqual(closedDays(restaurantInfo.openingHours), [1]);
  });

  it('builds the phone and map links from the configured details', () => {
    assert.equal(telHref('+351 220 000 000'), 'tel:+351220000000');
    assert.match(
      mapUrl(restaurantInfo.address),
      /^https:\/\/www\.openstreetmap\.org\/search\?query=/
    );
    assert.ok(
      mapUrl(restaurantInfo.address).includes(
        encodeURIComponent(restaurantInfo.address.city)
      )
    );
  });
});
