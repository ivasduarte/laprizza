import { useTranslation } from 'react-i18next';

/**
 * WEB08: explicit marker of operational data (real orders and pizzas), so these views are never
 * confused with a simulation or a replay of the kitchen viewer.
 */
export default function OperationalBanner({
  textKey = 'orders.internal.operational',
}) {
  const { t } = useTranslation();
  return (
    <p className="message message-warning" role="note">
      <span className="entity-badge">
        {t('orders.internal.operationalBadge')}
      </span>{' '}
      {t(textKey)}
    </p>
  );
}
