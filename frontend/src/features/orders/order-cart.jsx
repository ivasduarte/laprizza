import { useTranslation } from 'react-i18next';
import { formatPrice } from '../products/use-product-references.js';
import {
  ItemKind,
  MAX_QUANTITY_PER_ITEM,
  estimateUnitPrice,
} from './order-draft.js';
import { useMenuText } from '../../shared/i18n/use-menu-text.js';

function describeLine(line, menu, mt) {
  const pizza = menu.pizzas.find((p) => p.productId === line.pizzaProductId);
  const size = pizza?.sizes.find((s) => s.sizeId === line.sizeId);
  const componentNames =
    line.kind === ItemKind.PERSONALIZED
      ? line.componentIds.map(
          (id) => mt(menu.components.find((c) => c.id === id)?.name) ?? id
        )
      : [];
  return {
    pizzaName: mt(pizza?.name) ?? line.pizzaProductId,
    sizeName: mt(size?.name) ?? line.sizeId,
    componentNames,
  };
}

/** Lines of the draft, with an estimated price; the quote gives the final one. */
export default function OrderCart({
  draft,
  menu,
  onQuantity,
  onRemove,
  idPrefix = 'order-line',
}) {
  const { t, i18n } = useTranslation();
  const mt = useMenuText();

  if (draft.items.length === 0) {
    return (
      <p className="message" role="status">
        {t('orders.cartEmpty')}
      </p>
    );
  }

  const estimates = draft.items.map((line) => {
    const unit = estimateUnitPrice(line, menu);
    return unit === null ? null : unit * line.quantity;
  });
  const total = estimates.includes(null)
    ? null
    : estimates.reduce((sum, value) => sum + value, 0);

  return (
    <div className="entity-table-scroll">
      <table>
        <caption className="entity-hint">{t('orders.estimateHint')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('orders.pizza')}</th>
            <th scope="col">{t('orders.size')}</th>
            <th scope="col">{t('orders.quantity')}</th>
            <th scope="col">{t('orders.estimate')}</th>
            <th scope="col">
              <span className="visually-hidden">{t('orders.actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {draft.items.map((line, index) => {
            const { pizzaName, sizeName, componentNames } = describeLine(
              line,
              menu,
              mt
            );
            const quantityId = `${idPrefix}-${index}-quantity`;
            return (
              <tr key={`${line.pizzaProductId}-${line.sizeId}-${index}`}>
                <td>
                  <strong>{pizzaName}</strong>{' '}
                  <span className="entity-badge">
                    {line.kind === ItemKind.PERSONALIZED
                      ? t('orders.personalized')
                      : t('orders.predefined')}
                  </span>
                  {componentNames.length > 0 && (
                    <div className="entity-hint">
                      {componentNames.join(', ')}
                    </div>
                  )}
                </td>
                <td>{sizeName}</td>
                <td>
                  <label className="visually-hidden" htmlFor={quantityId}>
                    {t('orders.quantity')}: {pizzaName}
                  </label>
                  <input
                    id={quantityId}
                    type="number"
                    min={1}
                    max={MAX_QUANTITY_PER_ITEM}
                    step={1}
                    value={line.quantity}
                    onChange={(event) => onQuantity(index, event.target.value)}
                  />
                </td>
                <td>
                  {estimates[index] === null
                    ? '—'
                    : formatPrice(estimates[index], i18n.language)}
                </td>
                <td>
                  <button
                    type="button"
                    className="secondary small"
                    onClick={() => onRemove(index)}
                    aria-label={`${t('orders.remove')}: ${pizzaName}`}
                  >
                    {t('orders.remove')}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={3}>
              {t('orders.estimatedTotal')}
            </th>
            <td colSpan={2}>
              {total === null ? '—' : formatPrice(total, i18n.language)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
