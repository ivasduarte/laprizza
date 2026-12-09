import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import OrderSummary from './order-summary.jsx';

/** Acknowledgement of an accepted submission: the submission is the confirmation. */
export default function OrderAcknowledgement({ order, isGuest, onNewOrder }) {
  const { t } = useTranslation();
  const headingRef = useRef(null);
  useEffect(() => headingRef.current?.focus(), []);
  return (
    <section className="entity-card" aria-labelledby="order-ack-title">
      <h2 id="order-ack-title" tabIndex={-1} ref={headingRef}>
        {t('orders.ack.title')}
      </h2>
      <p>{t('orders.ack.confirmed')}</p>
      <OrderSummary order={order} />
      {isGuest && <p className="entity-hint">{t('orders.ack.guestHint')}</p>}
      <div className="entity-actions">
        <Link to={`/my-orders?id=${encodeURIComponent(order.id)}`}>
          {t('orders.ack.follow')}
        </Link>
        <button type="button" onClick={onNewOrder}>
          {t('orders.ack.newOrder')}
        </button>
      </div>
    </section>
  );
}
