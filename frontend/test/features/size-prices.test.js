import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toSizePriceDrafts,
  toSizePrices,
  validateSizePriceDrafts,
} from '../../src/features/predefined-pizzas/size-prices.js';

test('drafts start from the pizza size prices', () => {
  assert.deepEqual(
    toSizePriceDrafts({
      sizePrices: [
        { pizzaSizeId: 's', price: 7.2 },
        { pizzaSizeId: 'm', price: 10 },
      ],
    }),
    { s: '7.2', m: '10' }
  );
  assert.deepEqual(toSizePriceDrafts(undefined), {});
});

test('only the filled prices of the chosen sizes are sent, comma accepted', () => {
  assert.deepEqual(
    toSizePrices({ s: '7,20', m: ' ', f: '14.5', x: '3' }, ['s', 'm', 'f']),
    [
      { pizzaSizeId: 's', price: 7.2 },
      { pizzaSizeId: 'f', price: 14.5 },
    ]
  );
});

test('invalid prices are reported per size; empty means sum of components', () => {
  assert.deepEqual(
    validateSizePriceDrafts(
      { a: 'abc', b: '-1', c: '1.234', d: '', e: '9.99' },
      ['a', 'b', 'c', 'd', 'e']
    ),
    {
      a: { type: 'number.base' },
      b: { type: 'number.min', limit: 0 },
      c: { type: 'number.precision', limit: 2 },
    }
  );
  assert.deepEqual(validateSizePriceDrafts({ z: 'abc' }, []), {});
});
