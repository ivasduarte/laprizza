import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { normalizeError } from '../../../shared/api/error-normalizer.js';
import { errorMessage } from '../../../shared/api/error-text.js';
import { useMenuText } from '../../../shared/i18n/use-menu-text.js';
import AllergenTags from '../../../shared/ui/allergen-tags.jsx';
import { nameProblems, resolveBom } from './special-pizza-bom.js';
import {
  ingredientGroups,
  selectionSummary,
} from './special-pizza-overlay-model.js';
import SpecialPizzaOptionsState from './special-pizza-options-state.jsx';
import {
  clearSelection,
  prefillSelection,
  selectSize,
  toggleIngredient,
} from './special-pizza-selection.js';
import { useKitchenTiming } from './use-kitchen-timing.js';
import { useSpecialPizzaOptions } from './use-special-pizza-options.js';

/**
 * VIS09: choice of the size and ingredients of a special pizza, on top of the 3D canvas. The
 * selection belongs to the page, so it survives closing the panel or showing another plan.
 *
 * It is a sibling of the canvas and has only native controls: the camera listens to the canvas
 * and to keys pressed on the view itself, so nothing done here reaches it, and there is no
 * listener to remove.
 *
 * @param {{selection: import('./special-pizza-selection.js').Selection,
 *   onChange: (selection: object) => void}} props
 */
export default function SpecialPizzaOverlay({ selection, onChange }) {
  const menu = useSpecialPizzaOptions();
  return (
    <SpecialPizzaOptionsState menu={menu}>
      {menu.options && (
        <Choices
          options={menu.options}
          selection={selection}
          onChange={onChange}
        />
      )}
    </SpecialPizzaOptionsState>
  );
}

function Choices({ options, selection, onChange }) {
  const { t } = useTranslation();
  const mt = useMenuText();
  const id = useId();
  const kitchen = useKitchenTiming();
  const [refused, setRefused] = useState(null);
  const summary = selectionSummary(options, selection);
  const change = (next) => {
    setRefused(null);
    onChange(next);
  };

  return (
    <>
      <PredefinedPizza
        pizzas={options.pizzas}
        onUse={(pizza) => {
          const result = prefillSelection(pizza, {
            findIngredient: (one) =>
              options.ingredients.find((option) => option.id === one),
            sizeId: selection.sizeId,
          });
          if (result.ok) change(result.selection);
          else setRefused({ pizza, problems: result.problems });
        }}
      />
      {refused && (
        <div className="viewer-special-refused" role="alert">
          {t('viewerPlan.special.overlay.refused', {
            name: mt(refused.pizza.name),
          })}
          <Problems
            problems={nameProblems(options, refused.problems)}
            options={options}
          />
        </div>
      )}

      <div className="viewer-special-field">
        <label htmlFor={`${id}-size`}>{t('orders.size')}</label>
        <select
          id={`${id}-size`}
          value={selection.sizeId ?? ''}
          onChange={(event) =>
            change(selectSize(selection, event.target.value))
          }
        >
          <option value="">{t('viewerPlan.special.choose')}</option>
          {options.sizes.map((size) => (
            <option key={size.id} value={size.id}>
              {mt(size.name)}
            </option>
          ))}
        </select>
      </div>

      {ingredientGroups(options, selection).map((group) => (
        <IngredientGroup
          key={group.role}
          group={group}
          onToggle={(ingredient) =>
            change(toggleIngredient(selection, ingredient))
          }
        />
      ))}

      <Summary summary={summary} onClear={() => change(clearSelection())}>
        <BomStatus
          resolved={resolveBom(options, selection, kitchen.timing)}
          options={options}
        />
      </Summary>
      {kitchen.error && <TimingNotRead kitchen={kitchen} />}
    </>
  );
}

function PredefinedPizza({ pizzas, onUse }) {
  const { t } = useTranslation();
  const mt = useMenuText();
  const id = useId();
  const [pizzaId, setPizzaId] = useState('');
  const pizza = pizzas.find(({ productId }) => productId === pizzaId);
  return (
    <div className="viewer-special-field">
      <label htmlFor={id}>{t('viewerPlan.special.overlay.startFrom')}</label>
      <select
        id={id}
        value={pizza ? pizzaId : ''}
        onChange={(event) => setPizzaId(event.target.value)}
      >
        <option value="">{t('viewerPlan.special.choose')}</option>
        {pizzas.map(({ productId, name }) => (
          <option key={productId} value={productId}>
            {mt(name)}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="viewer-tool viewer-special-action"
        disabled={!pizza}
        onClick={() => onUse(pizza)}
      >
        {t('viewerPlan.special.overlay.useRecipe')}
      </button>
    </div>
  );
}

/** The Bill of Materials of the selection, or everything that keeps it from being valid. */
function BomStatus({ resolved, options }) {
  const { t } = useTranslation();
  if (resolved.ok)
    return (
      <p data-testid="special-bom">
        {t('viewerPlan.special.overlay.bom', {
          units: resolved.bom.doughUnits,
          entries: resolved.bom.entries.length,
        })}
      </p>
    );
  return (
    <div className="viewer-special-refused" data-testid="special-problems">
      {t('viewerPlan.special.overlay.toFix')}
      <Problems problems={resolved.problems} options={options} />
    </div>
  );
}

function Problems({ problems, options }) {
  const { t } = useTranslation();
  const mt = useMenuText();
  const typeName = (role) =>
    mt(options.ingredients.find((one) => one.role === role)?.typeName ?? role);
  return (
    <ul>
      {problems.map(
        ({ code, role, id, name, names, max, sizeName, parameter }) => (
          <li key={`${code}-${role ?? id ?? parameter ?? ''}`}>
            {t(`viewerPlan.special.overlay.problems.${code}`, {
              type: role && typeName(role),
              name: name
                ? mt(name)
                : t('viewerPlan.special.overlay.removedIngredient', { id }),
              names: names?.map((one) => mt(one)).join(', '),
              max,
              size: sizeName && mt(sizeName),
              parameter:
                parameter &&
                t(
                  `viewerPlan.special.overlay.parameters.${parameter.split('.')[1]}`
                ),
            })}
          </li>
        )
      )}
    </ul>
  );
}

function TimingNotRead({ kitchen }) {
  const { t } = useTranslation();
  return (
    <p
      className="message message-error"
      role="alert"
      data-testid="special-timing-error"
    >
      {t('viewerPlan.special.overlay.timingFailed')}{' '}
      {errorMessage(t, normalizeError(kitchen.error))}{' '}
      <button
        type="button"
        className="secondary"
        onClick={() => kitchen.retry()}
        disabled={kitchen.isReading}
      >
        {t('feedback.retry')}
      </button>
    </p>
  );
}

function IngredientGroup({ group, onToggle }) {
  const { t } = useTranslation();
  const mt = useMenuText();
  const id = useId();
  const { role, typeName, min, max, items } = group;
  let limit = 'any';
  if (max !== null) limit = min > 0 ? 'one' : 'upToOne';
  return (
    <div
      className="viewer-special-group"
      role="group"
      aria-labelledby={`${id}-name`}
      aria-describedby={`${id}-limit`}
      data-testid={`special-${role}`}
    >
      <p>
        <strong id={`${id}-name`}>{mt(typeName)}</strong>{' '}
        <small id={`${id}-limit`}>
          {t(`viewerPlan.special.overlay.limits.${limit}`)}
        </small>
      </p>
      <div className="viewer-special-options">
        {items.map(({ ingredient, isSelected, fitsSize, isDisabled }) => (
          <button
            key={ingredient.id}
            type="button"
            className={`viewer-tool viewer-special-option${isSelected ? ' on' : ''}`}
            aria-pressed={isSelected}
            disabled={isDisabled}
            onClick={() => onToggle(ingredient)}
          >
            <span aria-hidden="true">{isSelected ? '✓' : '+'}</span>{' '}
            {mt(ingredient.name)}
            {!fitsSize && <small> ({t('orders.notForSize')})</small>}
          </button>
        ))}
      </div>
    </div>
  );
}

function Summary({ summary, onClear, children }) {
  const { t } = useTranslation();
  const mt = useMenuText();
  const { sizeName, ingredients, allergens, isEmpty } = summary;
  return (
    <div className="viewer-special-summary">
      <div role="status" data-testid="special-summary">
        <p>
          <strong>{t('viewerPlan.special.overlay.summary')}</strong>{' '}
          {isEmpty
            ? t('viewerPlan.special.overlay.nothing')
            : [
                sizeName
                  ? mt(sizeName)
                  : t('viewerPlan.special.overlay.noSize'),
                ...ingredients.map(({ name }) => mt(name)),
              ].join(' · ')}
        </p>
        {ingredients.length > 0 && (
          <div data-testid="special-allergens">
            <AllergenTags allergens={allergens} />
          </div>
        )}
        {!isEmpty && children}
      </div>
      <button
        type="button"
        className="viewer-tool viewer-special-action"
        disabled={isEmpty}
        onClick={onClear}
      >
        {t('viewerPlan.special.overlay.clear')}
      </button>
    </div>
  );
}
