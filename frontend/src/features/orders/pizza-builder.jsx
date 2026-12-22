import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatPrice } from '../products/use-product-references.js';
import AllergenTags from '../../shared/ui/allergen-tags.jsx';
import { useMenuText } from '../../shared/i18n/use-menu-text.js';
import {
  PHOTO_HEIGHT,
  PHOTO_WIDTH,
  componentTypePhoto,
} from '../catalogue/product-photos.js';
import {
  ItemKind,
  componentSelectionProblems,
  estimateUnitPrice,
} from './order-draft.js';
import {
  addedAllergens,
  assemblyLayers,
  builderSteps,
  selectionAllergens,
  stepStatus,
} from './pizza-builder-model.js';

/** Assembly preview: chosen layers stacked bottom (first type) to top. */
function AssemblyPreview({ layers }) {
  const { t } = useTranslation();
  const mt = useMenuText();
  if (layers.length === 0) {
    return <p className="entity-hint">{t('orders.builder.previewEmpty')}</p>;
  }
  return (
    <ol className="builder-stack" aria-label={t('orders.builder.preview')}>
      {[...layers].reverse().map(({ type, components }, index) => (
        <li
          key={type.id}
          className="builder-layer"
          style={{ '--layer': layers.length - 1 - index }}
        >
          <span className="builder-layer-type">{mt(type.name)}</span>
          <span>
            {components.map((component) => mt(component.name)).join(', ')}
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * WEB08 personalized pizza, step by step: one step per component type (assembly order), then a
 * review. Live estimated price and running allergens; the quote stays the authoritative price.
 */
export default function PizzaBuilder({
  id,
  menu,
  pizza,
  sizeId,
  initialComponentIds,
  onConfirm,
  onCancel,
  onSaveFavorite,
}) {
  const { t, i18n } = useTranslation();
  const mt = useMenuText();
  const uid = useId();
  const headingRef = useRef(null);
  const steps = builderSteps(menu);
  const [stepIndex, setStepIndex] = useState(0);
  const [selected, setSelected] = useState(initialComponentIds ?? []);
  const [announcement, setAnnouncement] = useState('');
  const [saved, setSaved] = useState(false);

  const reviewing = stepIndex >= steps.length;
  const step = reviewing ? null : steps[stepIndex];
  const status = step ? stepStatus(step, selected) : null;
  const problems = componentSelectionProblems(selected, sizeId, menu);
  const allergens = selectionAllergens(selected, menu);
  const price = estimateUnitPrice(
    {
      kind: ItemKind.PERSONALIZED,
      pizzaProductId: pizza.productId,
      sizeId,
      componentIds: selected,
    },
    menu
  );
  const priceOf = (component) =>
    component.prices?.find((p) => p.sizeId === sizeId)?.price ?? null;

  const goTo = (index) => {
    setStepIndex(index);
    // Move focus to the new step's heading so keyboard and screen-reader users follow along.
    requestAnimationFrame(() => headingRef.current?.focus());
  };

  const toggle = (componentId, checked) => {
    const next = checked
      ? [...selected, componentId]
      : selected.filter((existing) => existing !== componentId);
    const added = addedAllergens(selected, next, menu);
    setAnnouncement(
      added.length > 0
        ? t('orders.builder.allergenAdded', {
            names: added.map((allergen) => mt(allergen.name)).join(', '),
          })
        : ''
    );
    setSelected(next);
    setSaved(false);
  };

  return (
    <section id={id} className="builder" aria-labelledby={`${uid}-title`}>
      <h4 id={`${uid}-title`} className="builder-title">
        {t('orders.builder.title', { name: mt(pizza.name) })}
      </h4>

      <ol className="builder-progress">
        {[...steps.map((s) => mt(s.type.name)), t('orders.builder.review')].map(
          (label, index) => (
            <li
              key={label + index}
              aria-current={index === stepIndex ? 'step' : undefined}
              className={index < stepIndex ? 'is-done' : undefined}
            >
              <button
                type="button"
                className="builder-progress-step"
                onClick={() => goTo(index)}
                aria-label={t('orders.builder.goToStep', {
                  number: index + 1,
                  label,
                })}
              >
                <span aria-hidden="true">
                  {index < stepIndex ? '✓' : index + 1}
                </span>
              </button>
              <span className="builder-progress-label">{label}</span>
            </li>
          )
        )}
      </ol>

      <div className="builder-body">
        <div className="builder-main">
          {step ? (
            <fieldset className="builder-step">
              <legend>
                <span
                  ref={headingRef}
                  tabIndex={-1}
                  className="builder-step-title"
                >
                  {t('orders.builder.stepOf', {
                    number: stepIndex + 1,
                    total: steps.length,
                    name: mt(step.type.name),
                  })}
                </span>
              </legend>
              {componentTypePhoto(step.type.name) && (
                <img
                  key={step.type.id}
                  className="builder-step-photo"
                  src={componentTypePhoto(step.type.name)}
                  alt=""
                  width={PHOTO_WIDTH}
                  height={PHOTO_HEIGHT}
                  decoding="async"
                />
              )}
              <p
                className={
                  status.ok ? 'entity-hint' : 'message message-warning'
                }
              >
                {t('orders.typeRange', {
                  count: status.count,
                  min: status.min,
                  max: status.max === null ? t('orders.unlimited') : status.max,
                })}
              </p>
              <ul className="builder-options">
                {step.options.map((component) => {
                  const optionPrice = priceOf(component);
                  const checked = selected.includes(component.id);
                  return (
                    <li key={component.id}>
                      <label
                        className={`builder-option${checked ? ' is-checked' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={optionPrice === null && !checked}
                          onChange={(event) =>
                            toggle(component.id, event.target.checked)
                          }
                        />
                        <span className="builder-option-name">
                          {mt(component.name)}
                        </span>
                        <span className="builder-option-price">
                          {optionPrice === null
                            ? t('orders.notForSize')
                            : formatPrice(optionPrice, i18n.language)}
                        </span>
                        {component.allergens?.length > 0 && (
                          <span className="builder-option-allergens">
                            <span aria-hidden="true">⚠ </span>
                            {component.allergens
                              .map((a) => mt(a.name))
                              .join(', ')}
                          </span>
                        )}
                      </label>
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          ) : (
            <div className="builder-step">
              <h5 ref={headingRef} tabIndex={-1} className="builder-step-title">
                {t('orders.builder.reviewTitle')}
              </h5>
              {problems.outOfRange.length > 0 && (
                <p className="message message-warning" role="status">
                  {t('orders.builder.fixSteps', {
                    names: problems.outOfRange
                      .map((p) => mt(p.type.name))
                      .join(', '),
                  })}
                </p>
              )}
              {problems.unpriced.length > 0 && (
                <p className="message message-warning" role="status">
                  {t('orders.unpricedComponents', {
                    names: problems.unpriced
                      .filter(Boolean)
                      .map((c) => mt(c.name))
                      .join(', '),
                  })}
                </p>
              )}
              <AssemblyPreview layers={assemblyLayers(selected, menu)} />
            </div>
          )}

          <div className="entity-actions builder-nav">
            <button type="button" className="ghost small" onClick={onCancel}>
              {t('entity.cancel')}
            </button>
            {stepIndex > 0 && (
              <button
                type="button"
                className="secondary small"
                onClick={() => goTo(stepIndex - 1)}
              >
                {t('orders.builder.back')}
              </button>
            )}
            {step ? (
              <button
                type="button"
                className="small"
                onClick={() => goTo(stepIndex + 1)}
                disabled={!status.ok}
              >
                {t('orders.builder.next')}
              </button>
            ) : (
              <>
                {onSaveFavorite && (
                  <button
                    type="button"
                    className="secondary small"
                    disabled={!problems.valid || saved}
                    onClick={() => {
                      onSaveFavorite(selected);
                      setSaved(true);
                    }}
                  >
                    <span aria-hidden="true">{saved ? '★' : '☆'}</span>
                    {saved
                      ? t('orders.favorites.saved')
                      : t('orders.favorites.save')}
                  </button>
                )}
                <button
                  type="button"
                  className="small"
                  disabled={!problems.valid}
                  onClick={() => onConfirm(selected)}
                >
                  {t('orders.addCustom')}
                </button>
              </>
            )}
          </div>
        </div>

        <aside
          className="builder-summary"
          aria-label={t('orders.builder.summary')}
        >
          <p className="builder-price">
            <span className="entity-hint">{t('orders.builder.estimate')}</span>
            <strong>
              {price === null ? '—' : formatPrice(price, i18n.language)}
            </strong>
          </p>
          <div>
            <p className="builder-summary-label">
              {t('orders.builder.allergens')}
            </p>
            <AllergenTags
              allergens={allergens}
              label={t('orders.builder.allergens')}
            />
          </div>
          {step && (
            <div>
              <p className="builder-summary-label">
                {t('orders.builder.preview')}
              </p>
              <AssemblyPreview layers={assemblyLayers(selected, menu)} />
            </div>
          )}
          <p className="visually-hidden" role="status" aria-live="polite">
            {announcement}
          </p>
        </aside>
      </div>
    </section>
  );
}
