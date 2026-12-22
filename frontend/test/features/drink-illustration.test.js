import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drinkTone } from '../../src/shared/ui/drink-tone.js';
import { isDrinkCategory } from '../../src/features/catalogue/product-photos.js';

test('isDrinkCategory recognises the drinks category in PT and EN', () => {
  assert.equal(isDrinkCategory('Bebidas'), true);
  assert.equal(isDrinkCategory(' bebidas '), true);
  assert.equal(isDrinkCategory('Drinks'), true);
  assert.equal(isDrinkCategory('Beverages'), true);
  assert.equal(isDrinkCategory('Pizzas Clássicas'), false);
  assert.equal(isDrinkCategory('Bebidas 514485'), false);
  assert.equal(isDrinkCategory(undefined), false);
});

test('drinkTone picks the liquid colour from the name', () => {
  assert.equal(drinkTone('Refrigerante de Cola Lata'), 'cola');
  assert.equal(drinkTone('Refrigerante de Laranja Lata'), 'orange');
  assert.equal(drinkTone('Spritz de Laranja'), 'orange');
  assert.equal(drinkTone('Cerveja Lager 0,33L'), 'amber');
  assert.equal(drinkTone('Chá Frio Lata'), 'amber');
  assert.equal(drinkTone('Néctar de Fruta 20cl'), 'amber');
  assert.equal(drinkTone('Sangria de Maracujá 1L'), 'red');
  assert.equal(drinkTone('Vinho do Porto Tónico'), 'red');
  assert.equal(drinkTone('Refrigerante de Lima-Limão Lata'), 'lime');
});
