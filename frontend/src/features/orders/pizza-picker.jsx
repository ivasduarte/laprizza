import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatPrice } from '../products/use-product-references.js';
import { ItemKind, MAX_QUANTITY_PER_ITEM } from './order-draft.js';
import ComponentEditor from './component-editor.jsx';

/** One menu pizza: size, quantity, "Add" (predefined) and "Customize" (personalized). */
function PizzaCard({ pizza, menu, onAdd }) {
  const { t, i18n } = useTranslation();
  const firstPriced = pizza.sizes.find((size) => size.price !== null);
  const [sizeId, setSizeId] = useState((firstPriced ?? pizza.sizes[0]).sizeId);
  const [quantity, setQuantity] = useState(1);
  const [customizing, setCustomizing] = useState(false);
  const size = pizza.sizes.find((s) => s.sizeId === sizeId);
  const idBase = `order-pizza-${pizza.productId}`;

  const add = (kind, componentIds) => {
    onAdd({
      kind,
      pizzaProductId: pizza.productId,
      sizeId,
      quantity,
      ...(kind === ItemKind.PERSONALIZED ? { componentIds } : {}),
    });
    setCustomizing(false);
    setQuantity(1);
  };

  return (
    <article className="entity-card">
      <h3>{pizza.name}</h3>
      {pizza.description && <p>{pizza.description}</p>}
      <p className="entity-hint">
        {pizza.allergens.length > 0
          ? `${t('orders.allergens')}: ${pizza.allergens.map((a) => a.name).join(', ')}`
          : t('orders.noAllergens')}
      </p>

      <div className="entity-search">
        <div>
          <label htmlFor={`${idBase}-size`}>{t('orders.size')}</label>
          <select
            id={`${idBase}-size`}
            value={sizeId}
            onChange={(event) => setSizeId(event.target.value)}
          >
            {pizza.sizes.map((option) => (
              <option key={option.sizeId} value={option.sizeId}>
                {option.price === null
                  ? `${option.name} (${t('orders.customOnly')})`
                  : `${option.name} — ${formatPrice(option.price, i18n.language)}`}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${idBase}-quantity`}>{t('orders.quantity')}</label>
          <input
            id={`${idBase}-quantity`}
            type="number"
            min={1}
            max={MAX_QUANTITY_PER_ITEM}
            step={1}
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
          />
        </div>
      </div>

      <div className="entity-actions">
        <button
          type="button"
          className="small"
          onClick={() => add(ItemKind.PREDEFINED)}
          disabled={size?.price === null}
          aria-label={`${t('orders.add')}: ${pizza.name}`}
        >
          {t('orders.add')}
        </button>
        <button
          type="button"
          className="secondary small"
          onClick={() => setCustomizing((open) => !open)}
          aria-expanded={customizing}
          aria-controls={`${idBase}-editor`}
        >
          {t('orders.customize')}
        </button>
      </div>

      {customizing && (
        <ComponentEditor
          id={`${idBase}-editor`}
          menu={menu}
          sizeId={sizeId}
          initialComponentIds={pizza.defaultComponentIds}
          onConfirm={(componentIds) => add(ItemKind.PERSONALIZED, componentIds)}
          onCancel={() => setCustomizing(false)}
        />
      )}
    </article>
  );
}

export default function PizzaPicker({ menu, onAdd }) {
  const { t } = useTranslation();
  if (menu.pizzas.length === 0) {
    return (
      <p className="message" role="status">
        {t('orders.emptyMenu')}
      </p>
    );
  }
  return (
    <ul className="entity-grid">
      {menu.pizzas.map((pizza) => (
        <li key={pizza.productId}>
          <PizzaCard pizza={pizza} menu={menu} onAdd={onAdd} />
        </li>
      ))}
    </ul>
  );
}
