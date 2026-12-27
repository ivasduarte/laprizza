import { classifyGenerationError } from '../../ai/preparation/preparation-model.js';
import { activityRows } from '../../ai/preparation/plan-details-model.js';

/**
 * WEB11.7: rules of the special pizza simulation, without React. The back end checks the pizza
 * with the order rules and the AI service plans it; nothing here creates an order.
 */

/** Body for a pizza of the menu. VIS09 sends its own ingredients (`componentIds`). */
export const toSimulationRequest = ({
  pizzaProductId,
  sizeId,
  componentIds,
}) => ({
  pizza: componentIds
    ? { kind: 'PERSONALIZED', pizzaProductId, sizeId, componentIds }
    : { kind: 'PREDEFINED', pizzaProductId, sizeId },
});

/** The pizzas that have at least one size, as options of the form. */
export const simulablePizzas = (menu) =>
  (menu?.pizzas ?? []).filter(({ sizes }) => sizes?.length > 0);

/**
 * Why a simulation failed: `reason` has a text in `viewerPlan.special.errors`. As nothing is ever
 * stored, an unknown outcome is only an unavailable service and repeating it is always safe.
 * @returns {{reason: string, retryable: boolean, subjects: string[]}}
 */
export function simulationFailure(error) {
  const result = (reason, retryable = false, subjects = []) => ({
    reason,
    retryable,
    subjects,
  });
  if (error?.code === 'SPECIAL_PIZZA_NOT_PLANNABLE') {
    return result('notPlannable', false, error.details?.componentTypes ?? []);
  }
  const { state, problems } = classifyGenerationError(error);
  if (state === 'invalidData') {
    const noRule = problems.some(({ subjects }) =>
      subjects.includes('missing_size_rule')
    );
    return result(noRule ? 'sizeWithoutRule' : 'invalidData');
  }
  if (state === 'nothingToPlan') return result('noKitchen');
  if (state === 'unavailable' || state === 'outcomeUnknown')
    return result('unavailable', true);
  if (['invalidInput', 'forbidden', 'unauthenticated'].includes(state))
    return result(state);
  return result('unknown', true);
}

/** Planned work of the special pizza, exactly as the AI placed it; null when it has none. */
export const specialActivity = (plan) =>
  activityRows(plan).find(({ special }) => special) ?? null;
