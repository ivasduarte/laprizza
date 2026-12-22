import test from 'node:test';
import assert from 'node:assert/strict';
import { isSpicy } from '../../src/features/catalogue/spicy.js';

test('a description that says "picante" or "spicy" marks the product as spicy', () => {
  assert.equal(
    isSpicy(
      'Molho de tomate, queijo mozzarella, chouriço, pimento e molho picante.'
    ),
    true
  );
  assert.equal(isSpicy('PICANTE'), true);
  assert.equal(isSpicy('A spicy pepperoni pizza'), true);
});

test('other descriptions, or none, are not spicy', () => {
  assert.equal(isSpicy('Molho de tomate, queijo mozzarella e orégãos.'), false);
  assert.equal(isSpicy('Picanha grelhada'), false);
  assert.equal(isSpicy(''), false);
  assert.equal(isSpicy(undefined), false);
  assert.equal(isSpicy(null), false);
});
