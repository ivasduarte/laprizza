export const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'pt', name: 'Português' },
];

export const DEFAULT_LANGUAGE = 'en';

/** Language chosen by the user in the language switcher (only an explicit choice is saved). */
export const STORAGE_KEY = 'laprizza.languageChoice';

/**
 * Key used before: i18next saved every detected language there, so the first language
 * seen stuck as if the user had chosen it. Removed at startup so the browser language
 * is followed again.
 */
export const LEGACY_STORAGE_KEY = 'laprizza.language';

/** Name of the i18next detector that reads the browser language. */
export const BROWSER_DETECTOR = 'browserPrimary';

const isSupported = (code) =>
  LANGUAGES.some((language) => language.code === code);

/**
 * Language of the site for the browser preference: the first (preferred) language of the
 * browser, without the region (pt-PT -> pt). English when it is not a supported language
 * or the browser gives none.
 *
 * @param {{ languages?: readonly string[], language?: string } | undefined} [nav]
 */
export function browserLanguage(nav = globalThis.navigator) {
  const preferred = nav?.languages?.[0] ?? nav?.language;
  const code =
    typeof preferred === 'string' ? preferred.split('-')[0].toLowerCase() : '';
  return isSupported(code) ? code : DEFAULT_LANGUAGE;
}

/** i18next language detector that returns `browserLanguage()`. */
export function browserLanguageDetector(nav = globalThis.navigator) {
  return { name: BROWSER_DETECTOR, lookup: () => browserLanguage(nav) };
}

/** Saves the language chosen by the user. Storage errors are ignored (private mode). */
export function saveLanguageChoice(code, storage = globalThis.localStorage) {
  try {
    storage?.setItem(STORAGE_KEY, code);
  } catch {
    // not persisted, but still applied for this visit
  }
}

/** Removes the language saved automatically by the previous version. */
export function clearLegacyLanguage(storage = globalThis.localStorage) {
  try {
    storage?.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // storage blocked: nothing to remove
  }
}
