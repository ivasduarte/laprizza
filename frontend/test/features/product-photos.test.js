import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  componentTypePhoto,
  photoKey,
  photoPosition,
  productPhoto,
} from '../../src/features/catalogue/product-photos.js';
import { restaurantInfo } from '../../src/features/home/restaurant-info.js';

const publicFile = (url) =>
  fileURLToPath(new URL(`../../public${url}`, import.meta.url));

test('photoKey ignores case, accents, spaces, a leading [tag] and "Pizza (de)"', () => {
  assert.equal(photoKey('  Prosciutto   e FUNGHI '), 'prosciutto e funghi');
  assert.equal(photoKey('Margherità'), 'margherita');
  assert.equal(photoKey(undefined), '');
  assert.equal(photoKey('[Demo] Funghi Simples'), 'funghi simples');
  assert.equal(photoKey('Calzone [Demo]'), 'calzone [demo]');
  assert.equal(photoKey('Pizza de Chouriço'), 'chourico');
  assert.equal(photoKey('Pizza 4 Estações'), '4 estacoes');
});

test('the 18 menu pizzas, with or without "Pizza", have a photo', () => {
  const classics = {
    'Pizza Margherita': 'margherita',
    'Pizza Funghi': 'funghi',
    'Pizza Prosciutto': 'prosciutto',
    'Pizza Prosciutto c/ Cogumelos': 'prosciutto-cogumelos',
    'Pizza Pepperoni': 'pepperoni',
    'Pizza Bolonhesa': 'bolonhesa',
    'Pizza de Atum': 'atum',
    'Pizza de Chouriço': 'chourico',
    'Pizza 4 Estações': '4-estacoes',
    'Pizza Vegetariana': 'vegetariana',
    'Pizza da Casa': 'casa',
    'Pizza à Chef': 'chef',
    'Pizza Diabo': 'diabo',
    'Pizza Ibérica': 'iberica',
    'Pizza do Mar': 'mar',
    'Pizza Maluca': 'maluca',
    'Pizza Calzone (Fechada)': 'calzone',
    'Pizza ao Gosto': 'gosto',
  };
  for (const [name, file] of Object.entries(classics)) {
    assert.equal(productPhoto(name), `/images/${file}.webp`, name);
  }
  assert.equal(productPhoto('Atum'), '/images/atum.webp');
});

test('the calzone and the tall drinks are cropped off-centre, the rest centred', () => {
  assert.equal(
    photoPosition(productPhoto('Pizza Calzone (Fechada)')),
    'center 75%'
  );
  assert.equal(
    photoPosition(productPhoto('Cerveja Lager 0,33L')),
    'center 25%'
  );
  assert.equal(photoPosition(productPhoto('Pizza Diabo')), null);
  assert.equal(photoPosition(productPhoto('Água Tónica 25cl')), null);
  assert.equal(photoPosition(productPhoto('Serradura')), null);
});

test('the 4 starters have a photo', () => {
  const starters = {
    'Pão de Alho': 'pao-alho',
    'Pão de Alho e Bacon': 'pao-alho-bacon',
    'Pão de Atum e Camarão': 'pao-atum-camarao',
    'Pão c/ Chouriço e Queijo': 'pao-chourico-queijo',
    'Pão com Chouriço e Queijo': 'pao-chourico-queijo',
  };
  for (const [name, file] of Object.entries(starters)) {
    assert.equal(productPhoto(name), `/images/${file}.webp`, name);
  }
});

test('the demo pizzas keep their photo; others fall back to null', () => {
  assert.equal(productPhoto('[Demo] Margherita'), '/images/margherita.webp');
  assert.equal(productPhoto('[Demo] Funghi Simples'), '/images/funghi.webp');
  assert.equal(
    productPhoto('[Demo] Prosciutto e Funghi'),
    '/images/prosciutto-cogumelos.webp'
  );
  assert.equal(productPhoto('Diavola'), null);
  assert.equal(productPhoto('Água 110093'), null);
  assert.equal(productPhoto('constructor'), null);
});

test('every configured photo exists in public/', () => {
  const names = [
    'Margherita',
    'Funghi',
    'Prosciutto',
    'Prosciutto c/ Cogumelos',
    'Pepperoni',
    'Bolonhesa',
    'Atum',
    'Chouriço',
    '4 Estações',
    'Vegetariana',
    'Casa',
    'Chef',
    'Diabo',
    'Ibérica',
    'Mar',
    'Maluca',
    'Calzone',
    'Ao Gosto',
    'Água Mineral sem Gás 0,5L',
    'Água Mineral com Gás 25cl',
    'Água com Gás de Limão 25cl',
    'Água com Gás de Maracujá 25cl',
    'Água Tónica 25cl',
  ];
  const urls = [...names.map(productPhoto), restaurantInfo.heroPhoto.src];
  for (const url of urls) assert.ok(existsSync(publicFile(url)), url);
});

test('drinks share a photo across volumes; drinks without one keep the illustration', () => {
  assert.equal(productPhoto('Água Mineral sem Gás 0,5L'), '/images/agua.webp');
  assert.equal(productPhoto('Água Mineral sem Gás 1,5L'), '/images/agua.webp');
  assert.equal(
    productPhoto('Água Mineral com Gás 25cl'),
    '/images/agua-gas.webp'
  );
  assert.equal(
    productPhoto('Água Mineral com Gás 0,5L'),
    '/images/agua-gas.webp'
  );
  assert.equal(
    productPhoto('Água com Gás de Limão 25cl'),
    '/images/agua-gas-limao.webp'
  );
  assert.equal(
    productPhoto('Água com Gás de Maracujá 0,5L'),
    '/images/agua-gas-maracuja.webp'
  );
  assert.equal(productPhoto('Água Tónica 25cl'), '/images/agua-tonica.webp');
  assert.equal(productPhoto('Refrigerante de Cola Lata'), '/images/cola.webp');
  assert.equal(productPhoto('Refrigerante de Cola 1L'), '/images/cola.webp');
  assert.equal(productPhoto('Refrigerante de Pêssego Lata'), null);
});

// The menu as the seed (backend/seed/menu.json) creates it.
const MENU_DRINKS = {
  'Refrigerante de Cola sem Açúcar Lata': 'cola-sem-acucar',
  'Refrigerante de Laranja Lata': 'laranja',
  'Refrigerante de Lima-Limão Lata': 'lima-limao',
  'Refrigerante de Guaraná Lata': 'guarana',
  'Chá Frio Lata': 'cha-frio',
  'Néctar de Fruta 20cl': 'nectar-fruta',
  'Cerveja Lager 0,33L': 'cerveja-lager',
  'Cerveja sem Álcool 0,33L': 'cerveja-sem-alcool',
  'Sidra de Maçã 0,33L': 'sidra-maca',
  'Cerveja de Trigo Clara 50cl': 'cerveja-trigo-clara',
  'Cerveja de Trigo Escura 50cl': 'cerveja-trigo-escura',
  'Cerveja Artesanal Forte 33cl': 'cerveja-artesanal-forte',
  'Sangria de Maracujá 1L': 'sangria-maracuja',
  'Spritz de Laranja': 'spritz-laranja',
  'Vinho do Porto Tónico': 'vinho-porto-tonico',
  // Added on 22/12.
  'Refrigerante de Cola sem Açúcar 1L': 'cola-sem-acucar',
  'Refrigerante de Laranja 1L': 'laranja',
  'Refrigerante de Lima-Limão 1L': 'lima-limao',
  'Chá Frio 1,5L': 'cha-frio',
  Fino: 'cerveja-pressao',
  Príncipe: 'cerveja-pressao',
  Caneca: 'cerveja-pressao',
  'Sangria de Maracujá Copo': 'sangria-maracuja',
  'Sangria de Maracujá 2,5L': 'sangria-maracuja',
  'Sangria de Espumante de Morango Copo': 'sangria-espumante-morango',
  'Sangria de Espumante de Morango 1L': 'sangria-espumante-morango',
  'Sangria de Espumante de Morango 2,5L': 'sangria-espumante-morango',
};
const MENU_DESSERTS = {
  'Petit Gateau c/ Bola de Gelado': 'petit-gateau',
  'Mousse de Chocolate': 'mousse-chocolate',
  'Mousse de Oreo': 'mousse-oreo',
  'Cheesecake de Frutos Vermelhos': 'cheesecake-frutos-vermelhos',
  'Cheesecake de Maracujá': 'cheesecake-maracuja',
  'Bolo de Bolacha': 'bolo-bolacha',
  'Natas do Céu': 'natas-ceu',
  Serradura: 'serradura',
};

test('the other menu drinks and the 8 desserts have a photo that exists', () => {
  for (const [name, file] of Object.entries({
    ...MENU_DRINKS,
    ...MENU_DESSERTS,
  })) {
    assert.equal(productPhoto(name), `/images/${file}.webp`, name);
    assert.ok(existsSync(publicFile(productPhoto(name))), name);
  }
});

test('each pizza component type has a group photo, in Portuguese or English', () => {
  const types = {
    Massa: 'massa',
    'Base Dough': 'massa',
    Molho: 'molho',
    'Base Sauce': 'molho',
    Queijo: 'queijo',
    Cheese: 'queijo',
    'Ingredientes extra': 'ingredientes',
    Topping: 'ingredientes',
  };
  for (const [name, file] of Object.entries(types)) {
    assert.equal(
      componentTypePhoto(name),
      `/images/componente-${file}.webp`,
      name
    );
    assert.ok(existsSync(publicFile(componentTypePhoto(name))), name);
  }
  assert.equal(componentTypePhoto('Sobremesa'), null);
});
