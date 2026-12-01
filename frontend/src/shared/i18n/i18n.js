import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';
import { i18nOptions } from './i18n-options.js';
import {
  browserLanguageDetector,
  clearLegacyLanguage,
  saveLanguageChoice,
} from './language.js';

const detector = new LanguageDetector();
detector.addDetector(browserLanguageDetector());

clearLegacyLanguage();
i18n.use(detector).use(initReactI18next).init(i18nOptions);

const updateDocumentLanguage = (language) => {
  document.documentElement.lang = language;
};

updateDocumentLanguage(i18n.resolvedLanguage);
i18n.on('languageChanged', () => updateDocumentLanguage(i18n.resolvedLanguage));

/** Language chosen by the user: applied and saved, so it wins over the browser language. */
export function chooseLanguage(code) {
  saveLanguageChoice(code);
  return i18n.changeLanguage(code);
}

export default i18n;
