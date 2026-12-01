import {
  BROWSER_DETECTOR,
  DEFAULT_LANGUAGE,
  LANGUAGES,
  STORAGE_KEY,
} from './language.js';
import { messages } from './message.js';

export const i18nOptions = {
  resources: {
    en: { translation: messages.en },
    pt: { translation: messages.pt },
  },
  supportedLngs: LANGUAGES.map((language) => language.code),
  nonExplicitSupportedLngs: true,
  fallbackLng: DEFAULT_LANGUAGE,
  initAsync: false,
  interpolation: { escapeValue: false },
  // The language chosen in the switcher wins; otherwise the browser language. The detected
  // language is not saved (caches: []), so the site keeps following the browser until the
  // user chooses a language.
  detection: {
    order: ['localStorage', BROWSER_DETECTOR],
    caches: [],
    lookupLocalStorage: STORAGE_KEY,
  },
};
