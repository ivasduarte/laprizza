import { useTranslation } from 'react-i18next';
import { useMenuText } from '../../../shared/i18n/use-menu-text.js';

/** Why an order cannot be planned: translated reason and the sizes or types that cause it. */
export function LeftOutReason({ reason, sizes, componentTypes }) {
  const { t } = useTranslation();
  const mt = useMenuText();
  const subjects = [
    ...(sizes ?? []).map((size) => size.name ?? size.id),
    ...(componentTypes ?? []),
  ];
  return (
    <>
      {t(`ai.prep.leftOut.${reason}`, { defaultValue: reason })}
      {subjects.length > 0 && <> ({subjects.map(mt).join(', ')})</>}
    </>
  );
}

/** Orders the back end left out of the plan (`order_left_out`), never dropped silently. */
export default function LeftOutOrders({ orders }) {
  const { t } = useTranslation();
  if (!orders?.length) return null;
  return (
    <div className="message message-warning">
      <strong>{t('ai.prep.leftOut.title', { count: orders.length })}</strong>
      <ul>
        {orders.map((order) => (
          <li key={order.groupId}>
            {order.deliveryMarker ?? t('orders.nonTable')} ·{' '}
            <code>{order.orderId}</code> — <LeftOutReason {...order} />
          </li>
        ))}
      </ul>
    </div>
  );
}
