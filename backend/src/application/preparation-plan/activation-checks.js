import { isDeepStrictEqual } from 'node:util';
import { AppError } from '../app-error.js';
import { OrderStatus, WorkItemStatus } from '../../domain/orders/order.domain.js';
import { noExecutionData } from '../planning/schedule-planning.service.js';
import { PlanErrorCode } from '../../domain/preparation-plan/preparation-plan.domain.js';

export const PLAN_ALLOCATION_CONFLICT = 'PLAN_ALLOCATION_CONFLICT';

/** Parts of the kitchen configuration that change the result of the calculation. */
const PLANNING_FIELDS = [
  'id',
  'resourceConfigVersion',
  'operationalResources',
  'resourceAvailabilityOverrides',
  'activeRuleVersion',
];

/** The planning data as JSON, the format in which it is sent to the AI service. */
const planningData = (kitchen) =>
  JSON.parse(JSON.stringify(PLANNING_FIELDS.map((field) => kitchen?.[field] ?? null)));

const queueOf = (plan) => plan?.input?.snapshot?.queue ?? {};
const pizzaIdsOf = (plan) => (queueOf(plan).pizzas ?? []).map((pizza) => pizza.id);
/** Execution data as JSON (dates and strings compare the same way the snapshot stored them). */
const asJson = (value) => JSON.parse(JSON.stringify(value ?? null));
const orderIdsOf = (plan) => (queueOf(plan).groups ?? []).map((group) => group.orderId);

const stale = (message, details) => new AppError(message, 409, details, PlanErrorCode.STALE_PLAN);

/**
 * Checks made with current data just before a plan is activated:
 * - the kitchen configuration, its availability and its timing rules did not change;
 * - every pizza planned as waiting is still waiting; AI08: a pizza planned as started work
 *   (IN_PROGRESS or COMPLETED, contract 1.1) still has the same status and the same execution,
 *   so completed or running work is never rewritten by an outdated plan;
 * - no unfinished pizza of the Active plan is lost: there is only one Active plan, so the new one must include them.
 * Orders accepted after the plan was generatedd do not matter: they wait for the next plan.
 *
 * @param {{loadKitchenConfiguration: () => Promise<object|null>,
 *          orderRepository: {listWorkItemStates: (orderIds: string[]) => Promise<object[]}}} deps
 */
export function createActivationChecks({
  loadKitchenConfiguration,
  orderRepository,
  listExecutions = noExecutionData,
}) {
  return async function activationChecks({ plan, activePlan }) {
    const kitchen = await loadKitchenConfiguration();
    const planned = plan.input?.snapshot?.kitchenConfiguration;
    if (!kitchen || !isDeepStrictEqual(planningData(kitchen), planningData(planned))) {
      throw stale('The kitchen changed since the plan was calculated; generate a new plan.', {
        reason: 'kitchen_changed',
      });
    }

    const orderIds = [...new Set([...orderIdsOf(plan), ...orderIdsOf(activePlan)])];
    const states = new Map(
      (await orderRepository.listWorkItemStates(orderIds))
        .filter((item) => item.orderStatus !== OrderStatus.CANCELLED)
        .map((item) => [item.id, item.status]),
    );

    const plannedIds = pizzaIdsOf(plan);
    const plannedPizzas = queueOf(plan).pizzas ?? [];
    const isStarted = (pizza) => (pizza.status ?? WorkItemStatus.QUEUED) !== WorkItemStatus.QUEUED;
    const notWaiting = plannedPizzas
      .filter((pizza) => !isStarted(pizza) && states.get(pizza.id) !== WorkItemStatus.QUEUED)
      .map((pizza) => pizza.id);
    if (notWaiting.length > 0) {
      throw stale('Some pizzas of the plan are no longer waiting; generate a new plan.', {
        reason: 'pizzas_not_waiting',
        pizzaIds: notWaiting,
      });
    }
    
    const startedPizzas = plannedPizzas.filter(isStarted);
    if (startedPizzas.length > 0) {
      const executions = await listExecutions(startedPizzas.map((pizza) => pizza.id));
      const changed = startedPizzas
        .filter(
          (pizza) =>
            states.get(pizza.id) !== pizza.status ||
            !isDeepStrictEqual(asJson(executions.get(pizza.id)), asJson(pizza.execution)),
        )
        .map((pizza) => pizza.id);
      if (changed.length > 0) {
        throw stale(
          'The work in progress changed since the plan was calculated; generate a new plan.',
          {
            reason: 'execution_changed',
            pizzaIds: changed,
          },
        );
      }
    }

    const included = new Set(plannedIds);
    const lost = pizzaIdsOf(activePlan).filter(
      (id) => states.has(id) && states.get(id) !== WorkItemStatus.COMPLETED && !included.has(id),
    );
    if (lost.length > 0) {
      throw new AppError(
        'The plan does not include unfinished pizzas of the ACTIVE plan.',
        409,
        { pizzaIds: lost },
        PLAN_ALLOCATION_CONFLICT,
      );
    }
  };
}
