import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatPrice } from '../products/use-product-references.js';
import { componentSelectionProblems } from './order-draft.js';

/**
 * Personalized pizza: the client starts from the base recipe and chooses the components of each
 * type within its min/max. Components without a price for the size cannot be chosen.
 */
export default function ComponentEditor({
  id,
  menu,
  sizeId,
  initialComponentIds,
  onConfirm,
  onCancel,
}) {
  const { t, i18n } = useTranslation();
  const [selected, setSelected] = useState(initialComponentIds);
  const problems = componentSelectionProblems(selected, sizeId, menu);
  const priceOf = (component) =>
    component.prices.find((p) => p.sizeId === sizeId)?.price ?? null;

  const toggle = (componentId, checked) =>
    setSelected((previous) =>
      checked
        ? [...previous, componentId]
        : previous.filter((existing) => existing !== componentId)
    );

  return (
    <fieldset id={id} className="entity-form">
      <legend>{t('orders.customizeTitle')}</legend>
      {menu.componentTypes.map((type) => {
        const options = menu.components.filter((c) => c.typeId === type.id);
        const range = problems.outOfRange.find((p) => p.type.id === type.id);
        const count = selected.filter((componentId) =>
          options.some((c) => c.id === componentId)
        ).length;
        return (
          <div key={type.id}>
            <h4>
              {type.assemblyOrder}. {type.name}
            </h4>
            <p className={range ? 'message message-warning' : 'entity-hint'}>
              {t('orders.typeRange', {
                count,
                min: type.minQuantity,
                max:
                  type.maxQuantity === null
                    ? t('orders.unlimited')
                    : type.maxQuantity,
              })}
            </p>
            {options.map((component) => {
              const price = priceOf(component);
              const checked = selected.includes(component.id);
              return (
                <label key={component.id}>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={price === null && !checked}
                    onChange={(event) =>
                      toggle(component.id, event.target.checked)
                    }
                  />{' '}
                  {component.name}{' '}
                  <span className="entity-hint">
                    {price === null
                      ? t('orders.notForSize')
                      : formatPrice(price, i18n.language)}
                    {component.allergens.length > 0 &&
                      ` · ${component.allergens.map((a) => a.name).join(', ')}`}
                  </span>
                </label>
              );
            })}
          </div>
        );
      })}
      {problems.unpriced.length > 0 && (
        <p className="message message-warning" role="status">
          {t('orders.unpricedComponents', {
            names: problems.unpriced
              .filter(Boolean)
              .map((c) => c.name)
              .join(', '),
          })}
        </p>
      )}
      <div className="entity-actions">
        <button type="button" className="secondary small" onClick={onCancel}>
          {t('entity.cancel')}
        </button>
        <button
          type="button"
          className="small"
          disabled={!problems.valid}
          onClick={() => onConfirm(selected)}
        >
          {t('orders.addCustom')}
        </button>
      </div>
    </fieldset>
  );
}
