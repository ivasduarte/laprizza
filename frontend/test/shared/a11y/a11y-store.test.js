import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  A11Y_STORAGE_KEY,
  DEFAULT_PREFERENCES,
  TEXT_SIZES,
  createA11yStore,
  hasCustomPreferences,
  preferenceAttributes,
  sanitizePreferences,
} from '../../../src/shared/a11y/a11y-store.js';
import { messages } from '../../../src/shared/i18n/message.js';

function createStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: mock.fn((key) => data.get(key) ?? null),
    setItem: mock.fn((key, value) => data.set(key, value)),
    removeItem: mock.fn((key) => data.delete(key)),
  };
}

function createRoot() {
  const attributes = new Map();
  return {
    attributes,
    setAttribute: mock.fn((name, value) => attributes.set(name, value)),
    removeAttribute: mock.fn((name) => attributes.delete(name)),
  };
}

describe('Accessibility preferences', () => {
  it('offers the three text sizes of the to-do (100 / 115 / 130 %)', () => {
    assert.deepEqual(TEXT_SIZES, [100, 115, 130]);
  });

  it('sanitizes stored values: unknown sizes and non-boolean flags fall back', () => {
    assert.deepEqual(sanitizePreferences(null), DEFAULT_PREFERENCES);
    assert.deepEqual(
      sanitizePreferences({
        textSize: 999,
        spacing: 'yes',
        highContrast: true,
      }),
      { ...DEFAULT_PREFERENCES, highContrast: true }
    );
    assert.equal(sanitizePreferences({ textSize: '130' }).textSize, 130);
  });

  it('maps preferences to <html> attributes, and the defaults to none', () => {
    assert.ok(
      Object.values(preferenceAttributes(DEFAULT_PREFERENCES)).every(
        (value) => value === null
      )
    );
    assert.deepEqual(
      preferenceAttributes({
        textSize: 115,
        spacing: true,
        readableFont: true,
        highContrast: true,
        reduceMotion: true,
      }),
      {
        'data-text-size': '115',
        'data-spacing': 'on',
        'data-font': 'readable',
        'data-contrast': 'high',
        'data-motion': 'reduce',
      }
    );
  });

  it('flags custom preferences (the dot on the header button)', () => {
    assert.equal(hasCustomPreferences(DEFAULT_PREFERENCES), false);
    assert.equal(
      hasCustomPreferences({ ...DEFAULT_PREFERENCES, reduceMotion: true }),
      true
    );
  });
});

describe('Accessibility store', () => {
  it('applies the stored choice on init', () => {
    const storage = createStorage({
      [A11Y_STORAGE_KEY]: JSON.stringify({ textSize: 130, highContrast: true }),
    });
    const root = createRoot();
    const store = createA11yStore({ storage, root });
    store.init();
    assert.equal(store.get().textSize, 130);
    assert.equal(root.attributes.get('data-text-size'), '130');
    assert.equal(root.attributes.get('data-contrast'), 'high');
    assert.equal(root.attributes.has('data-spacing'), false);
  });

  it('survives a corrupted stored value', () => {
    const storage = createStorage({ [A11Y_STORAGE_KEY]: '{oops' });
    const store = createA11yStore({ storage, root: createRoot() });
    assert.deepEqual(store.get(), DEFAULT_PREFERENCES);
  });

  it('set() applies, saves and notifies; reset() removes everything', () => {
    const storage = createStorage();
    const root = createRoot();
    const store = createA11yStore({ storage, root });
    const listener = mock.fn();
    store.subscribe(listener);

    store.set({ spacing: true });
    assert.equal(root.attributes.get('data-spacing'), 'on');
    assert.deepEqual(JSON.parse(storage.data.get(A11Y_STORAGE_KEY)), {
      ...DEFAULT_PREFERENCES,
      spacing: true,
    });
    assert.equal(listener.mock.callCount(), 1);

    store.reset();
    assert.equal(root.attributes.size, 0);
    assert.equal(storage.data.has(A11Y_STORAGE_KEY), false);
    assert.equal(listener.mock.callCount(), 2);
  });

  it('keeps working when storage is blocked', () => {
    const storage = {
      getItem: mock.fn(() => {
        throw new Error('blocked');
      }),
      setItem: mock.fn(() => {
        throw new Error('blocked');
      }),
      removeItem: mock.fn(),
    };
    const root = createRoot();
    const store = createA11yStore({ storage, root });
    store.set({ reduceMotion: true });
    assert.equal(root.attributes.get('data-motion'), 'reduce');
  });

  it('index.html applies the same storage key before the first paint', () => {
    const html = readFileSync(
      new URL('../../../index.html', import.meta.url),
      'utf8'
    );
    assert.ok(html.includes(`'${A11Y_STORAGE_KEY}'`));
    for (const name of Object.keys(preferenceAttributes(DEFAULT_PREFERENCES)))
      assert.ok(html.includes(`'${name}'`), name);
  });

  it('has every menu text in English and Portuguese', () => {
    const keys = [
      'open',
      'title',
      'textSize',
      'spacing',
      'spacingHint',
      'readableFont',
      'readableFontHint',
      'highContrast',
      'highContrastHint',
      'reduceMotion',
      'reduceMotionHint',
      'reset',
    ];
    for (const lang of ['en', 'pt'])
      for (const key of keys)
        assert.equal(
          typeof messages[lang].a11y[key],
          'string',
          `${lang}.${key}`
        );
  });
});
