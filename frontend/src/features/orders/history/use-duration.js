import { useTranslation } from 'react-i18next';
import { durationText } from './execution-history.js';

/** @returns {(seconds: number|null) => string} Duration in the language of the interface. */
export function useDuration() {
  const { t } = useTranslation();
  return (seconds) => {
    const text = durationText(seconds);
    return text ? t(text.key, text.params) : '—';
  };
}
