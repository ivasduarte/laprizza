import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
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

test('only the calzone photo is positioned off-centre', () => {
  assert.equal(
    photoPosition(productPhoto('Pizza Calzone (Fechada)')),
    'center 75%'
  );
  assert.equal(photoPosition(productPhoto('Pizza Diabo')), null);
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
  assert.equal(productPhoto('Refrigerante de Cola Lata'), null);
  assert.equal(productPhoto('Cerveja Lager 0,33L'), null);
});
