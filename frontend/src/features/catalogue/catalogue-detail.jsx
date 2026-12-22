import { useTranslation } from 'react-i18next';
import { formatPrice } from '../products/use-product-references.js';
import { useMenuText } from '../../shared/i18n/use-menu-text.js';
import {
  groupComponentsByType,
  useCataloguePizza,
} from './use-catalogue-pizza.js';

export default function CatalogueDetail({ item, onClose }) {
  const { t, i18n } = useTranslation();
  const mt = useMenuText();
  const extra = useCataloguePizza(item.id);
  const sizes = item.availableSizes ?? [];
  const components = extra.pizza?.defaultConfiguration?.components ?? [];

  return (
    <section className="entity-card" aria-labelledby="catalogue-item-title">
      <h2 id="catalogue-item-title">{mt(item.name)}</h2>
      <p>{mt(item.description)}</p>

      <dl className="entity-fields">
        <dt>{t('catalogue.category')}</dt>
        <dd>{mt(item.category?.name) ?? '—'}</dd>
        <dt>{t('catalogue.price')}</dt>
        <dd>{formatPrice(item.price, i18n.language)}</dd>
      </dl>

      <div className="message message-warning">
        <h3>{t('catalogue.allergens')}</h3>
        {item.allergens?.length ? (
          <ul>
            {item.allergens.map((allergen) => (
              <li key={allergen.id}>
                <strong>{mt(allergen.name)}</strong>
              </li>
            ))}
          </ul>
        ) : (
          <p>{t('catalogue.noAllergens')}</p>
        )}
      </div>

      {extra.canReadProducts && sizes.length > 0 && (
        <>
          <h3>{t('catalogue.sizePrices')}</h3>
          <div className="entity-table-scroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">{t('catalogue.size')}</th>
                  <th scope="col">{t('catalogue.price')}</th>
                </tr>
              </thead>
              <tbody>
                {sizes.map((size) => (
                  <tr key={size.pizzaSizeId}>
                    <td>
                      {mt(extra.sizeById.get(size.pizzaSizeId)?.name) ??
                        t('catalogue.unknownSize')}
                    </td>
                    <td>{formatPrice(size.price, i18n.language)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {extra.pizza && (
        <>
          <h3>{t('catalogue.pizza.title')}</h3>
          <dl className="entity-fields">
            {groupComponentsByType(components).map(
              ({ type, components: items }) => (
                <div key={type?.id ?? 'none'} style={{ display: 'contents' }}>
                  <dt>
                    {type
                      ? `${type.assemblyOrder}. ${mt(type.name)}`
                      : t('catalogue.pizza.otherComponents')}
                  </dt>
                  <dd>
                    {items.map((component) => mt(component.name)).join(', ')}
                  </dd>
                </div>
              )
            )}
            <dt>{t('catalogue.pizza.sizes')}</dt>
            <dd>
              {(extra.pizza.sizes ?? [])
                .map((size) => mt(size.name))
                .join(', ') || '—'}
            </dd>
          </dl>
        </>
      )}

      <div className="entity-actions">
        <button type="button" className="secondary" onClick={onClose}>
          {t('catalogue.backToCatalogue')}
        </button>
      </div>
    </section>
  );
}
