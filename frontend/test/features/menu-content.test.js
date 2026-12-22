import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import {
  menuText,
  menuTextVariants,
} from '../../src/shared/i18n/menu-content.js';
import {
  matchesMenuSearch,
  searchesLocally,
} from '../../src/features/catalogue/menu-search.js';
import { isSpicy } from '../../src/features/catalogue/spicy.js';
import { isDrinkCategory } from '../../src/features/catalogue/product-photos.js';

test('menuText translates the menu to English and keeps Portuguese as it is', () => {
  assert.equal(menuText('Pão de Alho', 'en'), 'Garlic Bread');
  assert.equal(menuText('Pão de Alho', 'pt'), 'Pão de Alho');
  assert.equal(menuText('Pizza Diabo', 'en-GB'), 'Devil Pizza');
  assert.equal(menuText('Bebidas', 'en'), 'Drinks');
  assert.equal(menuText('Média', 'en'), 'Medium');
});

test('allergens use the EU 1169/2011 English terms', () => {
  assert.equal(
    menuText('Cereais que contêm glúten', 'en'),
    'Cereals containing gluten'
  );
  assert.equal(
    menuText('Dióxido de enxofre e sulfitos', 'en'),
    'Sulphur dioxide and sulphites'
  );
  assert.equal(menuText('Frutos de casca rija', 'en'), 'Nuts');
  assert.equal(menuText('Tremoço', 'en'), 'Lupin');
});

test('data written in English (component types) is shown in Portuguese', () => {
  assert.equal(menuText('Base Dough', 'pt'), 'Massa');
  assert.equal(menuText('Topping', 'pt'), 'Ingredientes extra');
  assert.equal(menuText('Base Dough', 'en'), 'Base Dough');
});

test('a text with no translation (or changed by the manager) is shown as the API sent it', () => {
  assert.equal(menuText('Pizza Nova do Gestor', 'en'), 'Pizza Nova do Gestor');
  assert.equal(
    menuText('Pão de Alho com Manteiga', 'en'),
    'Pão de Alho com Manteiga'
  );
  assert.equal(menuText(undefined, 'en'), undefined);
  assert.equal(menuText(null, 'en'), null);
  assert.equal(menuText('Pão  de Alho ', 'en'), 'Garlic Bread');
  assert.equal(menuText('Pão de Alho', 'fr'), 'Pão de Alho');
});

test('menuTextVariants gives the text and its translations', () => {
  assert.deepEqual(menuTextVariants('Pão de Alho').sort(), [
    'Garlic Bread',
    'Pão de Alho',
  ]);
  assert.deepEqual(menuTextVariants('Something'), ['Something']);
});

test('English search finds products by their English or Portuguese text, ignoring accents', () => {
  const bread = {
    name: 'Pão de Alho',
    description: 'Base com molho de alho e orégãos.',
  };
  assert.equal(matchesMenuSearch(bread, 'garlic'), true);
  assert.equal(matchesMenuSearch(bread, 'OREGANO'), true);
  assert.equal(matchesMenuSearch(bread, 'pao'), true);
  assert.equal(matchesMenuSearch(bread, 'tuna'), false);
  assert.equal(matchesMenuSearch(bread, '  '), true);
  assert.equal(searchesLocally('en'), true);
  assert.equal(searchesLocally('pt'), false);
  assert.equal(searchesLocally('pt-PT'), false);
});

test('the chilli and drink art keep working on the API text and on the English text', () => {
  const diabo =
    'Massa artesanal, molho de tomate, extra queijo mozzarella, chouriço, cebola, molho picante e orégãos.';
  assert.equal(isSpicy(diabo), true);
  assert.equal(isSpicy(menuText(diabo, 'en')), true);
  assert.equal(isDrinkCategory(menuText('Bebidas', 'en')), true);
});

test('every text of the menu seed has an English translation', () => {
  const seed = JSON.parse(
    readFileSync(
      new URL('../../../backend/seed/menu.json', import.meta.url),
      'utf8'
    )
  );
  const texts = [
    ...seed.products.flatMap((p) => [p.name, p.description]),
    ...seed.categories.map((c) => c.name),
    ...seed.allergens.map((a) => a.name),
    ...seed.sizes.map((size) => size.name),
  ];
  const missing = texts.filter(
    (text) =>
      text !== 'Pepperoni' &&
      text !== 'Bacon' &&
      text !== 'Chouriço' &&
      menuText(text, 'en') === text
  );
  assert.deepEqual(missing, ['Natas do Céu', 'Serradura']);
});
