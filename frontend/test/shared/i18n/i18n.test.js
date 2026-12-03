import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import i18next from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { i18nOptions } from '../../../src/shared/i18n/i18n-options.js';
import {
  DEFAULT_LANGUAGE,
  LANGUAGES,
  LEGACY_STORAGE_KEY,
  STORAGE_KEY,
  browserLanguage,
  browserLanguageDetector,
  clearLegacyLanguage,
  saveLanguageChoice,
} from '../../../src/shared/i18n/language.js';
import { messages } from '../../../src/shared/i18n/message.js';

function flatten(object, prefix = '') {
  return Object.entries(object).flatMap(([key, value]) =>
    typeof value === 'object'
      ? flatten(value, `${prefix}${key}.`)
      : [[`${prefix}${key}`, value]]
  );
}

async function createInstance(language) {
  const instance = i18next.createInstance();
  await instance.init({ ...i18nOptions, lng: language });
  return instance;
}

describe('messages', () => {
  it('has a dictionary for every supported language', () => {
    LANGUAGES.forEach(({ code }) => assert.ok(messages[code], code));
  });

  it('has the same keys in every language', () => {
    const reference = flatten(messages[DEFAULT_LANGUAGE])
      .map(([key]) => key)
      .sort();
    LANGUAGES.forEach(({ code }) => {
      const keys = flatten(messages[code])
        .map(([key]) => key)
        .sort();
      assert.deepEqual(keys, reference, code);
    });
  });

  it('has no empty texts', () => {
    LANGUAGES.forEach(({ code }) => {
      flatten(messages[code]).forEach(([key, text]) => {
        assert.ok(text.trim(), `${code}:${key}`);
      });
    });
  });
});

describe('i18n configuration', () => {
  it('translates into the selected language', async () => {
    const pt = await createInstance('pt');
    const en = await createInstance('en');
    assert.equal(pt.t('nav.home'), 'Início');
    assert.equal(en.t('nav.home'), 'Home');
  });

  it('uses Portuguese for regional variants such as pt-PT', async () => {
    const instance = await createInstance('pt-PT');
    assert.equal(instance.resolvedLanguage, 'pt');
    assert.equal(instance.t('nav.home'), 'Início');
  });

  it('falls back to English for unsupported languages', async () => {
    const instance = await createInstance('fr');
    assert.equal(instance.resolvedLanguage, DEFAULT_LANGUAGE);
    assert.equal(instance.t('nav.home'), 'Home');
  });

  it('returns the key when a text does not exist', async () => {
    const instance = await createInstance('pt');
    assert.equal(instance.t('does.not.exist'), 'does.not.exist');
  });
});

function createStorage(entries = {}) {
  const data = new Map(Object.entries(entries));
  return {
    data,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

const throwingStorage = {
  getItem() {
    throw new Error('blocked');
  },
  setItem() {
    throw new Error('blocked');
  },
  removeItem() {
    throw new Error('blocked');
  },
};

async function createDetectedInstance(nav) {
  const detector = new LanguageDetector();
  detector.addDetector(browserLanguageDetector(nav));
  const instance = i18next.createInstance();
  await instance.use(detector).init(i18nOptions);
  return instance;
}

describe('browser language', () => {
  it('uses Portuguese when the preferred browser language is Portuguese', () => {
    assert.equal(browserLanguage({ languages: ['pt-PT', 'en'] }), 'pt');
    assert.equal(browserLanguage({ languages: ['pt-BR'] }), 'pt');
    assert.equal(browserLanguage({ languages: ['PT'] }), 'pt');
  });

  it('uses English when the preferred browser language is English', () => {
    assert.equal(browserLanguage({ languages: ['en-GB', 'pt-PT'] }), 'en');
  });

  it('uses English when the preferred browser language is not supported', () => {
    assert.equal(browserLanguage({ languages: ['fr-FR', 'pt-PT'] }), 'en');
    assert.equal(browserLanguage({ languages: ['es'] }), 'en');
  });

  it('uses navigator.language when navigator.languages is missing', () => {
    assert.equal(browserLanguage({ language: 'pt-PT' }), 'pt');
  });

  it('uses English when the browser gives no language', () => {
    assert.equal(browserLanguage(null), DEFAULT_LANGUAGE);
    assert.equal(browserLanguage({}), DEFAULT_LANGUAGE);
    assert.equal(browserLanguage({ languages: [] }), DEFAULT_LANGUAGE);
  });
});

describe('language detection', () => {
  it('starts in the browser language', async () => {
    const pt = await createDetectedInstance({ languages: ['pt-PT'] });
    const fr = await createDetectedInstance({ languages: ['fr-FR'] });
    assert.equal(pt.resolvedLanguage, 'pt');
    assert.equal(fr.resolvedLanguage, 'en');
  });

  it('does not save the detected language', () => {
    assert.deepEqual(i18nOptions.detection.caches, []);
  });

  it('gives priority to the language chosen by the user', () => {
    assert.equal(i18nOptions.detection.order[0], 'localStorage');
    assert.equal(i18nOptions.detection.lookupLocalStorage, STORAGE_KEY);
  });
});

describe('language choice storage', () => {
  it('saves the chosen language', () => {
    const storage = createStorage();
    saveLanguageChoice('pt', storage);
    assert.equal(storage.getItem(STORAGE_KEY), 'pt');
  });

  it('removes the language saved automatically by the previous version', () => {
    const storage = createStorage({
      [LEGACY_STORAGE_KEY]: 'en',
      [STORAGE_KEY]: 'pt',
    });
    clearLegacyLanguage(storage);
    assert.equal(storage.getItem(LEGACY_STORAGE_KEY), null);
    assert.equal(storage.getItem(STORAGE_KEY), 'pt');
  });

  it('ignores storage errors', () => {
    assert.doesNotThrow(() => saveLanguageChoice('pt', throwingStorage));
    assert.doesNotThrow(() => clearLegacyLanguage(throwingStorage));
  });
});
