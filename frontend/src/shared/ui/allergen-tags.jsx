import { useTranslation } from 'react-i18next';
import { useMenuText } from '../i18n/use-menu-text.js';
import { allergenIcon } from './allergen-icon.js';

/**
 * Allergens as tags. Each tag has an icon of the allergen AND its text (the colour is never the
 * only cue).
 * With no allergens, one neutral "No declared allergens" tag replaces the repeated sentence.
 */
export default function AllergenTags({ allergens, label }) {
  const { t } = useTranslation();
  const mt = useMenuText();
  const list = allergens ?? [];
  const title = label ?? t('catalogue.allergens');

  if (list.length === 0) {
    return (
      <p className="tag-list">
        <span className="tag tag-safe">
          <span aria-hidden="true">✓</span>
          {t('catalogue.tags.noAllergens')}
        </span>
      </p>
    );
  }

  return (
    <ul className="tag-list" aria-label={title}>
      {list.map((allergen) => (
        <li key={allergen.id ?? allergen.name} className="tag tag-allergen">
          <span aria-hidden="true" className="tag-icon">
            {allergenIcon(allergen.name)}
          </span>
          {t('catalogue.tags.contains', { name: mt(allergen.name) })}
        </li>
      ))}
    </ul>
  );
}
