import { activitiesOf } from '../progress/pizza-progress.js';

/** WEB08: a pizza of an order against its plan and its execution, without React or requests. */

/** The pizza to follow: the requested one when it is of this order, or the only one there is. */
export function selectedPizza(order, pizzaId) {
  const pizzas = order?.pizzas ?? [];
  return (
    pizzas.find(({ id }) => id === pizzaId) ??
    (pizzas.length === 1 ? pizzas[0] : null)
  );
}

export const isPizzaInPlan = (plan, pizzaId) =>
  Boolean(
    plan?.result?.activities?.some((activity) => activity.pizzaId === pizzaId)
  );

const plusSeconds = (time, seconds) =>
  new Date(Date.parse(time) + seconds * 1000);

/** The API already compared the activity with its own plan, even if that plan was replaced. */
function plannedByDifferences({ startedAt, differences }) {
  const start = plusSeconds(startedAt, -differences.startDelaySeconds);
  return {
    start,
    end: plusSeconds(start, differences.plannedDurationSeconds),
    resource: null,
  };
}

function plannedByPlan(plan, pizzaId, stage) {
  const activity = plan?.result?.activities?.find(
    (candidate) => candidate.pizzaId === pizzaId
  )?.[stage];
  if (!activity) return null;
  const { employeeId, ovenId, slot } = activity;
  return {
    start: plusSeconds(plan.planOrigin, activity.startOffset),
    end: plusSeconds(plan.planOrigin, activity.endOffset),
    resource: employeeId ? { employeeId } : { ovenId, slot },
  };
}

/**
 * The assembly and the cooking of a pizza, planned and actual.
 *
 * @param {string} pizzaId
 * @param {object|null} execution - GET /pizza-queue/{id}/execution; null before the start.
 * @param {object|null} activePlan
 * @returns {{stage: 'assembly'|'cooking', status: string|null, planVersion: number|null,
 *   planned: {start: Date, end: Date, resource: object|null}|null,
 *   startedAt: string|null, endedAt: string|null, resource: object|null,
 *   startDelay: number|null, endDelay: number|null, departures: string[]}[]}
 *   `status` is null when the activity is neither planned nor started; the delays are in seconds.
 */
export function trackingRows(pizzaId, execution, activePlan) {
  const recorded = activitiesOf(execution);
  return ['assembly', 'cooking'].map((stage) => {
    const activity = recorded[stage];
    const started = Boolean(activity?.startedAt);
    // A started activity belongs to the plan of its start, which may not be the Active one.
    const ofActivePlan =
      !started || activity.planVersion === activePlan?.planVersion;
    const byPlan = ofActivePlan
      ? plannedByPlan(activePlan, pizzaId, stage)
      : null;
    const planned =
      byPlan ??
      (started && activity.differences ? plannedByDifferences(activity) : null);
    const delay = (actual, expected) =>
      actual && expected ? (Date.parse(actual) - expected) / 1000 : null;
    return {
      stage,
      status: started ? activity.status : planned && 'PLANNED',
      planVersion: started
        ? activity.planVersion
        : ((planned && activePlan.planVersion) ?? null),
      planned,
      startedAt: activity?.startedAt ?? null,
      endedAt: activity?.endedAt ?? null,
      resource: activity?.resource ?? null,
      startDelay:
        activity?.differences?.startDelaySeconds ??
        delay(activity?.startedAt, planned?.start),
      endDelay:
        activity?.differences?.endDelaySeconds ??
        delay(activity?.endedAt, planned?.end),
      departures: activity?.differences?.resources ?? [],
    };
  });
}
