import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FOOTER_LINK_PATHS,
  footerLinks,
} from '../../src/shared/ui/site-footer-links.js';
import { messages } from '../../src/shared/i18n/message.js';

test('the footer links the public pages the visitor can open, in a fixed order', () => {
  const visible = [
    { id: 'my-orders', path: '/my-orders' },
    { id: 'home', path: '/' },
    { id: 'catalogue', path: '/catalogue' },
  ];
  assert.deepEqual(
    footerLinks(visible).map((feature) => feature.id),
    ['catalogue', 'my-orders']
  );
  assert.deepEqual(FOOTER_LINK_PATHS, ['/catalogue', '/order', '/my-orders']);
  assert.deepEqual(footerLinks([]), []);
});

test('the AI-generated images notice exists in English and Portuguese', () => {
  assert.match(messages.en.footer.aiImages, /artificial intelligence/);
  assert.match(messages.pt.footer.aiImages, /inteligência artificial/);
});

test('the footer holds the visit details (the landing has no "Visit us" section)', () => {
  for (const language of ['en', 'pt']) {
    const { footer, landing } = messages[language];
    for (const key of ['closed', 'map', 'newTab', 'phone', 'email'])
      assert.ok(footer[key], `${language} footer.${key}`);
    assert.equal(landing.visit, undefined);
  }
});

test('the landing texts (steps and trust badges) exist in both languages', () => {
  for (const language of ['en', 'pt']) {
    const landing = messages[language].landing;
    for (const key of [
      'step1',
      'step1Text',
      'step2',
      'step2Text',
      'step3',
      'step3Text',
    ])
      assert.ok(landing.cta[key], `${language} cta.${key}`);
    for (const key of [
      'ready',
      'allergens',
      'allergensHint',
      'baked',
      'bakedHint',
    ])
      assert.ok(landing.trust[key], `${language} trust.${key}`);
  }
});
