import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DeliveryType,
  ItemKind,
  MAX_QUANTITY_PER_ITEM,
  addItem,
  componentSelectionProblems,
  emptyDraft,
  estimateUnitPrice,
  newIdempotencyKey,
  quoteMatches,
  removeItem,
  setDelivery,
  submissionFieldErrors,
  toOrderCommand,
  toQuoteCommand,
  updateQuantity,
  validateDraft,
} from '../../src/features/orders/order-draft.js';

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const MENU = {
  pizzas: [
    {
      productId: 'p1',
      name: 'Margherita',
      defaultComponentIds: ['dough', 'cheese'],
      sizes: [
        { sizeId: 'm', name: 'Medium', price: 5.25 },
        { sizeId: 'l', name: 'Large', price: null },
      ],
    },
  ],
  componentTypes: [
    {
      id: 't-dough',
      name: 'Dough',
      assemblyOrder: 1,
      minQuantity: 1,
      maxQuantity: 1,
    },
    {
      id: 't-top',
      name: 'Topping',
      assemblyOrder: 2,
      minQuantity: 0,
      maxQuantity: null,
    },
  ],
  components: [
    {
      id: 'dough',
      name: 'Dough',
      typeId: 't-dough',
      prices: [
        { sizeId: 'm', price: 3 },
        { sizeId: 'l', price: 4 },
      ],
    },
    {
      id: 'thin',
      name: 'Thin dough',
      typeId: 't-dough',
      prices: [{ sizeId: 'm', price: 3.1 }],
    },
    {
      id: 'cheese',
      name: 'Cheese',
      typeId: 't-top',
      prices: [{ sizeId: 'm', price: 2.25 }],
    },
    {
      id: 'ham',
      name: 'Ham',
      typeId: 't-top',
      prices: [{ sizeId: 'm', price: 1.1 }],
    },
  ],
};

const predefined = (quantity = 1) => ({
  kind: ItemKind.PREDEFINED,
  pizzaProductId: 'p1',
  sizeId: 'm',
  quantity,
});
const personalized = (componentIds, quantity = 1) => ({
  kind: ItemKind.PERSONALIZED,
  pizzaProductId: 'p1',
  sizeId: 'm',
  componentIds,
  quantity,
});
const draftWith = (...items) =>
  items.reduce(
    (draft, item) => addItem(draft, item),
    emptyDraft(() => 'key-1')
  );

describe('Order draft (WEB08)', () => {
  it('generates a UUID v4 Idempotency-Key, also without crypto.randomUUID (HTTP staging)', () => {
    assert.match(newIdempotencyKey(), UUID_V4);
    const insecure = {
      getRandomValues: (bytes) => bytes.fill(255),
    };
    assert.match(newIdempotencyKey(insecure), UUID_V4);
  });

  it('starts as a table delivery without marker and with its own key', () => {
    const draft = emptyDraft(() => 'k');
    assert.deepEqual(draft, {
      key: 'k',
      delivery: { type: DeliveryType.TABLE, marker: '' },
      items: [],
    });
  });

  it('merges identical lines and caps quantities at the API limit', () => {
    const draft = draftWith(
      predefined(15),
      predefined(10),
      personalized(['dough', 'ham'])
    );
    assert.equal(draft.items.length, 2);
    assert.equal(draft.items[0].quantity, MAX_QUANTITY_PER_ITEM);
    const sameComponents = addItem(draft, personalized(['ham', 'dough'], 2));
    assert.equal(sameComponents.items[1].quantity, 3);
  });

  it('updates and removes lines without mutating the previous draft', () => {
    const draft = draftWith(predefined(), personalized(['dough']));
    const changed = updateQuantity(draft, 0, '0');
    assert.equal(changed.items[0].quantity, 1);
    assert.equal(draft.items[0].quantity, 1);
    assert.deepEqual(
      removeItem(draft, 0).items.map((i) => i.kind),
      [ItemKind.PERSONALIZED]
    );
    assert.equal(draft.items.length, 2);
  });

  it('builds the API bodies: componentIds only for personalized pizzas, marker only for tables', () => {
    const draft = setDelivery(
      draftWith(predefined(2), personalized(['dough'])),
      {
        marker: 'M07',
      }
    );
    assert.deepEqual(toOrderCommand(draft), {
      delivery: { type: 'TABLE', marker: 'M07' },
      items: [
        { kind: 'PREDEFINED', pizzaProductId: 'p1', sizeId: 'm', quantity: 2 },
        {
          kind: 'PERSONALIZED',
          pizzaProductId: 'p1',
          sizeId: 'm',
          quantity: 1,
          componentIds: ['dough'],
        },
      ],
    });
    const away = setDelivery(draft, { type: DeliveryType.NON_TABLE });
    assert.deepEqual(toOrderCommand(away).delivery, { type: 'NON_TABLE' });
    assert.equal('delivery' in toQuoteCommand(draft), false);
  });

  it('a quote is current only for the same pizzas (the delivery does not change it)', () => {
    const draft = draftWith(predefined());
    const quoted = toQuoteCommand(draft);
    assert.equal(
      quoteMatches(quoted, setDelivery(draft, { marker: 'M02' })),
      true
    );
    assert.equal(quoteMatches(quoted, updateQuantity(draft, 0, 2)), false);
    assert.equal(quoteMatches(null, draft), false);
  });

  it('validates the marker like the API: M01..M99, uppercase, no trimming', () => {
    const withMarker = (marker) =>
      validateDraft(setDelivery(draftWith(predefined()), { marker }))[
        'delivery.marker'
      ];
    assert.deepEqual(withMarker(''), { type: 'any.required' });
    for (const bad of ['M00', 'm07', 'M7', 'M100', ' M07', 'X07']) {
      assert.deepEqual(withMarker(bad), { type: 'markerInvalid' }, bad);
    }
    for (const good of ['M01', 'M07', 'M10', 'M99']) {
      assert.equal(withMarker(good), undefined, good);
    }
    const away = setDelivery(draftWith(predefined()), {
      type: 'NON_TABLE',
      marker: 'bad',
    });
    assert.deepEqual(validateDraft(away), {});
  });

  it('requires pizzas and limits their number', () => {
    assert.deepEqual(validateDraft(emptyDraft(() => 'k')).items, {
      type: 'itemsRequired',
    });
    const many = {
      ...emptyDraft(() => 'k'),
      items: [predefined(20), predefined(20), predefined(11)],
    };
    assert.equal(validateDraft(many).items.type, 'tooManyPizzas');
  });

  it('checks a personalized choice against the type limits and the size prices', () => {
    assert.equal(
      componentSelectionProblems(['dough', 'ham'], 'm', MENU).valid,
      true
    );
    const noDough = componentSelectionProblems(['ham'], 'm', MENU);
    assert.deepEqual(
      noDough.outOfRange.map((p) => [p.type.id, p.count, p.min]),
      [['t-dough', 0, 1]]
    );
    const twoDoughs = componentSelectionProblems(['dough', 'thin'], 'm', MENU);
    assert.equal(twoDoughs.outOfRange[0].max, 1);
    const unpriced = componentSelectionProblems(['dough', 'ham'], 'l', MENU);
    assert.deepEqual(
      unpriced.unpriced.map((c) => c.id),
      ['ham']
    );
    assert.equal(componentSelectionProblems([], 'm', MENU).valid, false);
  });

  it('estimates prices from the menu, or null when the size has no price', () => {
    assert.equal(estimateUnitPrice(predefined(), MENU), 5.25);
    assert.equal(
      estimateUnitPrice({ ...predefined(), sizeId: 'l' }, MENU),
      null
    );
    assert.equal(
      estimateUnitPrice(personalized(['thin', 'cheese', 'ham']), MENU),
      6.45
    );
    assert.equal(
      estimateUnitPrice({ ...predefined(), pizzaProductId: 'x' }, MENU),
      null
    );
  });

  it('maps a rejected submission to field errors (marker in use on the marker field)', () => {
    assert.deepEqual(
      submissionFieldErrors({ code: 'ORDER_MARKER_IN_USE', fieldErrors: [] }),
      { 'delivery.marker': { type: 'markerInUse' } }
    );
    assert.deepEqual(
      submissionFieldErrors({
        code: 'VALIDATION_ERROR',
        fieldErrors: [
          { field: 'items.0.sizeId', type: 'sizeNotAllowed' },
          { field: 'items', type: 'array.max', limit: 20 },
        ],
      }),
      {
        'items.0.sizeId': { type: 'sizeNotAllowed' },
        items: { type: 'array.max', limit: 20 },
      }
    );
    assert.deepEqual(submissionFieldErrors(null), {});
  });
});
