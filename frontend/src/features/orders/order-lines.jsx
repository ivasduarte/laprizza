import { useTranslation } from 'react-i18next';
import { formatPrice } from '../products/use-product-references.js';
import { useMenuText } from '../../shared/i18n/use-menu-text.js';

/**
 * Order-time snapshot lines (quote or confirmed order): pizza, size, components, allergens and
 * the price computed by the back end.
 */
export default function OrderLines({ items, total }) {
  const { t, i18n } = useTranslation();
  const mt = useMenuText();
  return (
    <div className="entity-table-scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">{t('orders.pizza')}</th>
            <th scope="col">{t('orders.size')}</th>
            <th scope="col">{t('orders.quantity')}</th>
            <th scope="col">{t('orders.unitPrice')}</th>
            <th scope="col">{t('orders.lineTotal')}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.index}>
              <td>
                <strong>{mt(item.pizza?.name)}</strong>{' '}
                <span className="entity-badge">
                  {item.kind === 'PERSONALIZED'
                    ? t('orders.personalized')
                    : t('orders.predefined')}
                </span>
                <div className="entity-hint">
                  {(item.components ?? []).map((c) => mt(c.name)).join(', ')}
                </div>
                <div>
                  <strong>
                    {item.allergens?.length
                      ? `${t('orders.allergens')}: ${item.allergens.map((a) => mt(a.name)).join(', ')}`
                      : t('orders.noAllergens')}
                  </strong>
                </div>
              </td>
              <td>{mt(item.size?.name)}</td>
              <td>{item.quantity}</td>
              <td>{formatPrice(item.unitPrice, i18n.language)}</td>
              <td>{formatPrice(item.lineTotal, i18n.language)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={4}>
              {t('orders.total')}
            </th>
            <td>
              <strong>{formatPrice(total, i18n.language)}</strong>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
