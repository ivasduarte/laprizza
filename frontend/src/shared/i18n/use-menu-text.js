import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { menuText } from './menu-content.js';

/**
 * Translator of menu data (product, category, allergen, size and component names and
 * descriptions) for the current language. Use it only to display the text: photos, the chilli
 * and the drink illustration keep reading the text the API sent.
 */
export function useMenuText() {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  return useCallback((text) => menuText(text, language), [language]);
}
