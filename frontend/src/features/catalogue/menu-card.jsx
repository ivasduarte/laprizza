import { useTranslation } from 'react-i18next';
import PizzaIllustration from '../../shared/ui/pizza-illustration.jsx';
import AllergenTags from '../../shared/ui/allergen-tags.jsx';
import './catalogue.css';

/**
 * Editorial menu card: image area (illustration until products have photos), name with the
 * price aligned right, description and allergen tags. Used by the catalogue and the landing page.
 */
export default function MenuCard({
  item,
  price,
  onView,
  action,
  headingLevel = 2,
}) {
  const { t } = useTranslation();
  const Heading = `h${headingLevel}`;
  return (
    <article className="menu-card">
      <div className="menu-card-media">
        <PizzaIllustration seed={item.id ?? item.name} />
        {item.category?.name && (
          <span className="menu-card-badge">{item.category.name}</span>
        )}
      </div>
      <div className="menu-card-body">
        <div className="menu-card-head">
          <Heading className="menu-card-title">{item.name}</Heading>
          <p className="menu-card-price">{price}</p>
        </div>
        {item.description && (
          <p className="menu-card-description">{item.description}</p>
        )}
        <AllergenTags allergens={item.allergens} />
        <div className="entity-actions menu-card-actions">
          {action}
          {onView && (
            <button
              type="button"
              className="secondary small"
              onClick={onView}
              aria-label={`${t('catalogue.view')}: ${item.name}`}
            >
              {t('catalogue.view')}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
