import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import {
  isAbortError,
  normalizeError,
} from '../../../shared/api/error-normalizer.js';
import { errorMessage } from '../../../shared/api/error-text.js';
import { useMenuText } from '../../../shared/i18n/use-menu-text.js';
import { planKeys, plansApi } from './plan-api.js';
import {
  simulablePizzas,
  specialActivity,
  toSimulationRequest,
} from './special-pizza.js';

/**
 * Asks for a simulated special pizza from the menu (WEB11.7) and says where the AI placed it.
 * @param {{simulation: ReturnType<typeof import('./use-special-pizza.js').useSpecialPizza>}} props
 */
export default function SpecialPizzaForm({ simulation }) {
  const { t } = useTranslation();
  const mt = useMenuText();
  const id = useId();
  const [pizzaId, setPizzaId] = useState('');
  const [sizeId, setSizeId] = useState('');
  const { plan, running, failure, simulate, clear } = simulation;
  const menu = useQuery({
    queryKey: planKeys.menu,
    queryFn: ({ signal }) => plansApi.menu(signal),
  });
  const pizzas = simulablePizzas(menu.data);
  const pizza = pizzas.find(({ productId }) => productId === pizzaId);
  const size = pizza?.sizes.find((option) => option.sizeId === sizeId);

  const submit = (event) => {
    event?.preventDefault();
    if (pizza && size)
      simulate(toSimulationRequest({ pizzaProductId: pizzaId, sizeId }));
  };

  return (
    <details className="viewer-plan-details" open={Boolean(plan) || undefined}>
      <summary>{t('viewerPlan.special.title')}</summary>
      <p className="entity-hint">{t('viewerPlan.special.hint')}</p>
      <form className="viewer-plan-bar" onSubmit={submit} aria-busy={running}>
        <label htmlFor={`${id}-pizza`}>{t('orders.pizza')}</label>
        <select
          id={`${id}-pizza`}
          value={pizzaId}
          onChange={(event) => {
            setPizzaId(event.target.value);
            setSizeId('');
          }}
          disabled={running}
        >
          <option value="">{t('viewerPlan.special.choose')}</option>
          {pizzas.map(({ productId, name }) => (
            <option key={productId} value={productId}>
              {mt(name)}
            </option>
          ))}
        </select>
        <label htmlFor={`${id}-size`}>{t('orders.size')}</label>
        <select
          id={`${id}-size`}
          value={sizeId}
          onChange={(event) => setSizeId(event.target.value)}
          disabled={running || !pizza}
        >
          <option value="">{t('viewerPlan.special.choose')}</option>
          {pizza?.sizes.map((option) => (
            <option key={option.sizeId} value={option.sizeId}>
              {mt(option.name)}
            </option>
          ))}
        </select>
        <button type="submit" disabled={running || !pizza || !size}>
          {t(
            running ? 'viewerPlan.special.running' : 'viewerPlan.special.submit'
          )}
        </button>
      </form>

      {menu.error && !isAbortError(menu.error) && (
        <p className="message message-error" role="alert">
          {errorMessage(t, normalizeError(menu.error))}
        </p>
      )}
      {failure && (
        <p className="message message-error" role="alert">
          {t(`viewerPlan.special.errors.${failure.reason}`)}
          {failure.subjects.length > 0 &&
            ` (${failure.subjects.map(mt).join(', ')})`}{' '}
          {failure.retryable && (
            <button
              type="button"
              className="secondary"
              onClick={submit}
              disabled={running || !pizza || !size}
            >
              {t('feedback.retry')}
            </button>
          )}
        </p>
      )}
      {plan && (
        <div className="message message-warning" role="status">
          <strong>{t('viewerPlan.special.active')}</strong>{' '}
          <SpecialPlacement plan={plan} />{' '}
          <button type="button" className="secondary" onClick={clear}>
            {t('viewerPlan.special.leave')}
          </button>
        </div>
      )}
    </details>
  );
}

function SpecialPlacement({ plan }) {
  const { t } = useTranslation();
  const activity = specialActivity(plan);
  if (!activity) return t('viewerPlan.special.notPlaced');
  return t('viewerPlan.special.placement', {
    position: activity.position,
    total: plan.result.dispatchSequence.length,
    oven: activity.cooking.ovenId,
    slot: activity.cooking.slot,
    seconds: activity.cooking.duration,
  });
}
