import { AlertReason } from '../../domain/preparation-plan/planning-alert.domain.js';

const SHORT_ID_LENGTH = 6;

/** How an order is named to the Manager: its delivery marker, or the end of its id. */
export function orderLabel({ id, deliveryMarker }) {
  return deliveryMarker ?? id.slice(-SHORT_ID_LENGTH).toUpperCase();
}

const MESSAGES = Object.freeze({
  [AlertReason.WAIT_TIME]: ({ oldestOrder }) => {
    const order = orderLabel(oldestOrder);
    const minutes = Math.floor(oldestOrder.waitingSeconds / 60);
    return {
      subject: `LaPrizza - Encomenda ${order} à espera / Order ${order} waiting`,
      pt: `A encomenda ${order} está à espera há ${minutes} minutos.`,
      en: `Order ${order} has been waiting for ${minutes} minutes.`,
    };
  },
  [AlertReason.ORDER_COUNT]: ({ waitingOrders }) => ({
    subject: `LaPrizza - ${waitingOrders} encomendas à espera / ${waitingOrders} orders waiting`,
    pt: `Há ${waitingOrders} encomendas à espera de confirmação do plano.`,
    en: `${waitingOrders} orders are waiting for plan confirmation.`,
  }),
});

/** E-mail of the plan confirmation alert. Never contains customer data. */
export function buildPlanningAlertEmail(reason, alert) {
  const { subject, pt, en } = MESSAGES[reason](alert);
  const text = [
    pt,
    'Reveja e ative um plano de preparação na LaPrizza.',
    '',
    '---',
    '',
    en,
    'Review and activate a preparation plan in LaPrizza.',
  ].join('\n');
  return { subject, text };
}