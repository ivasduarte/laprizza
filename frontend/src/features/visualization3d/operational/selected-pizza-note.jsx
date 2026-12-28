import { useTranslation } from 'react-i18next';
import { isPizzaInPlan } from '../../orders/tracking/pizza-tracking.js';

/**
 * WEB08: tells where the pizza of the address (`?pizza=<id>`) is. Only its id is shown.
 *
 * @param {{pizzaId: string, operational: boolean, plan: object|null}} props - `plan`: the plan on
 *   screen, in either mode.
 */
export default function SelectedPizzaNote({ pizzaId, operational, plan }) {
  const { t } = useTranslation();
  if (operational && !plan) return null; // the mode switch says why
  let text = 'choosePlan';
  if (plan) text = isPizzaInPlan(plan, pizzaId) ? 'highlighted' : 'notInPlan';
  return (
    <p className="message" role="status" data-testid="selected-pizza">
      {t('orders.tracking.viewer.selected')} <code>{pizzaId}</code>.{' '}
      {t(`orders.tracking.viewer.${text}`)}
    </p>
  );
}
