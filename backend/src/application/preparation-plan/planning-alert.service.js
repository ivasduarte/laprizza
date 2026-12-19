import {
  DEFAULT_ALERT_MAX_WAIT_SECONDS,
  DEFAULT_ALERT_MIN_ORDERS,
  evaluateAlert,
  waitingOrders,
} from '../../domain/preparation-plan/planning-alert.domain.js';
import { PlanStatus } from '../../domain/preparation-plan/preparation-plan.domain.js';
import * as defaultOrderRepository from '../../infrastructure/orders/order.repository.js';
import * as defaultControlRepository from '../../infrastructure/preparation-plan/active-plan-control.repository.js';
import * as defaultPlanRepository from '../../infrastructure/preparation-plan/preparation-plan.repository.js';

/** Plans that the Manager can still confirm. */
const CONFIRMABLE = [PlanStatus.PROPOSED, PlanStatus.SAVED];

export function createPlanningAlertService({
  orderRepository = defaultOrderRepository,
  controlRepository = defaultControlRepository,
  planRepository = defaultPlanRepository,
  minOrders = DEFAULT_ALERT_MIN_ORDERS,
  maxWaitSeconds = DEFAULT_ALERT_MAX_WAIT_SECONDS,
  clock = { now: () => new Date() },
} = {}) {
  async function activePlanPizzaIds() {
    const { activePlanId } = await controlRepository.findControl();
    const plan = activePlanId ? await planRepository.findPlanById(activePlanId) : null;
    return (plan?.input?.snapshot?.queue?.pizzas ?? []).map((pizza) => pizza.id);
  }

  async function listWaitingOrders() {
    const orders = await orderRepository.listOrdersWithQueuedPizzas();
    return orders.length > 0 ? waitingOrders(orders, await activePlanPizzaIds()) : [];
  }

  /** The most recent plan that can still be confirmed, or null. */
  async function latestValidPlanId(now) {
    const plans = await planRepository.listPlans({ expired: false, now });
    const plan = plans.find(
      ({ status, feasible, simulated }) => CONFIRMABLE.includes(status) && feasible && !simulated,
    );
    return plan?.id ?? null;
  }

  async function getAlert() {
    const now = clock.now();
    const [waiting, planId] = await Promise.all([listWaitingOrders(), latestValidPlanId(now)]);
    return {
      ...evaluateAlert(waiting, now, { minOrders, maxWaitSeconds }),
      latestValidPlanId: planId,
    };
  }

  async function hasWaitingOrders() {
    return (await listWaitingOrders()).length > 0;
  }

  return { getAlert, hasWaitingOrders };
}
