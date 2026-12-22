import { useTranslation } from 'react-i18next';
import PizzaMedia from './pizza-media.jsx';
import AllergenTags from '../../shared/ui/allergen-tags.jsx';
import SpicyMark from './spicy-mark.jsx';
import { useMenuText } from '../../shared/i18n/use-menu-text.js';
import { ingredientList } from './menu-card-model.js';
import { productPhoto } from './product-photos.js';
import './catalogue.css';

const isPizzaCategory = (name) => /pizza/i.test(name ?? '');

/**
 * Editorial menu card: image area (photo when there is one, else illustration with a "photo
 * coming soon" badge), name with the price aligned right (with a chilli when the description
 * says it is spicy), the ingredients as tags (pizzas; other products keep their sentence) and
 * the allergen tags. Used by the catalogue and the landing page.
 */
export default function MenuCard({
  item,
  price,
  onView,
  action,
  headingLevel = 2,
}) {
  const { t } = useTranslation();
  const mt = useMenuText();
  const Heading = `h${headingLevel}`;
  const name = mt(item.name);
  const description = mt(item.description);
  const ingredients = isPizzaCategory(item.category?.name)
    ? ingredientList(description)
    : null;
  const hasPhoto = productPhoto(item.name) !== null;
  return (
    <article className="menu-card">
      <div className="menu-card-media">
        {/* The photo, chilli and drink art read the API's own text, whatever the language. */}
        <PizzaMedia
          name={item.name}
          seed={item.id ?? item.name}
          category={item.category?.name}
        />
        {item.category?.name && (
          <span className="menu-card-badge">{mt(item.category.name)}</span>
        )}
        {!hasPhoto && (
          <span className="menu-card-placeholder">
            {t('catalogue.photoSoon')}
          </span>
        )}
      </div>
      <div className="menu-card-body">
        <div className="menu-card-head">
          <Heading className="menu-card-title">
            {name}
            <SpicyMark description={item.description} />
          </Heading>
          <p className="menu-card-price">{price}</p>
        </div>
        {ingredients ? (
          <ul
            className="ingredient-list"
            aria-label={t('catalogue.ingredients')}
          >
            {ingredients.map((ingredient) => (
              <li key={ingredient} className="ingredient-tag">
                {ingredient}
              </li>
            ))}
          </ul>
        ) : (
          description && <p className="menu-card-description">{description}</p>
        )}
        <AllergenTags allergens={item.allergens} />
        <div className="entity-actions menu-card-actions">
          {action}
          {onView && (
            <button
              type="button"
              className="secondary small"
              onClick={onView}
              aria-label={`${t('catalogue.view')}: ${name}`}
            >
              {t('catalogue.view')}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
