import { useTranslation } from 'react-i18next';
import { formatDateTime } from './order-format.js';
import OrderLines from './order-lines.jsx';
import { useMenuText } from '../../shared/i18n/use-menu-text.js';

/**
 * Identity and state of one order: id, recorded client submission (= confirmation, no staff
 * step), delivery marker, one identity per pizza and the order-time snapshot. Never shows
 * customer contacts or dietary profiles.
 */
export default function OrderSummary({ order }) {
  const { t, i18n } = useTranslation();
  const mt = useMenuText();
  return (
    <>
      <dl className="entity-fields">
        <dt>{t('orders.orderId')}</dt>
        <dd>
          <code>{order.id}</code>
        </dd>
        <dt>{t('orders.submission')}</dt>
        <dd>
          {t(`orders.submissionStatus.${order.submission?.status}`, {
            defaultValue: order.submission?.status,
          })}{' '}
          — {formatDateTime(order.submission?.submittedAt, i18n.language)}
        </dd>
        <dt>{t('orders.status')}</dt>
        <dd>
          {t(`orders.orderStatus.${order.status}`, {
            defaultValue: order.status,
          })}
        </dd>
        <dt>{t('orders.delivery')}</dt>
        <dd>
          {order.deliveryMarker
            ? t('orders.tableWithMarker', { marker: order.deliveryMarker })
            : t('orders.nonTable')}
        </dd>
        <dt>{t('orders.pizzas')}</dt>
        <dd>
          <ul>
            {(order.pizzas ?? []).map((pizza) => (
              <li key={pizza.id}>
                <code>{pizza.id}</code> —{' '}
                {mt(order.items?.[pizza.itemIndex]?.pizza?.name)} (
                {t(`orders.pizzaStatus.${pizza.status}`, {
                  defaultValue: pizza.status,
                })}
                )
              </li>
            ))}
          </ul>
        </dd>
      </dl>
      <OrderLines items={order.items ?? []} total={order.total} />
    </>
  );
}
