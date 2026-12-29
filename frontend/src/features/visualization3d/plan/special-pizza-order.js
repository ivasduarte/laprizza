import { componentIdsOf } from './special-pizza-selection.js';
import { toSimulationRequest } from './special-pizza.js';

/**
 * VIS09: request of a special pizza, without React or HTTP. It is only a simulation: it has its own
 * synthetic group and no delivery marker, and creating it calls nothing.
 *
 * @typedef {import('./special-pizza-options.js').SpecialPizzaOptions} SpecialPizzaOptions
 * @typedef {import('./special-pizza-selection.js').Selection} Selection
 * @typedef {import('./special-pizza-bom.js').Bom} Bom
 * @typedef {{selection: Selection, requestId: string}} OrderKey - What the user ordered, and its id.
 * @typedef {{pizzaId: string, groupId: string, simulated: true, deliveryMarker: null, bom: Bom,
 *   body: object}} SpecialOrder
 *   pizzaId and groupId: the ones the back end uses in the plan; body: what the AI simulation
 *   endpoint receives.
 */

/**
 * The simulation needs a pizza of the menu that is offered in the size; the ingredients are always
 * the chosen ones. It is the pizza the selection started from, or else the first one with the size.
 * There is always one: the sizes of the options are the ones of these pizzas.
 */
function basePizzaOf({ pizzas }, { pizzaProductId, sizeId }) {
  const offered = pizzas.filter(({ sizes }) =>
    sizes.some((size) => size.sizeId === sizeId)
  );
  return (
    offered.find(({ productId }) => productId === pizzaProductId) ?? offered[0]
  );
}

/**
 * Key of the order of a selection. The same selection keeps its id however many times it is
 * ordered; a changed one is another pizza.
 * @param {OrderKey|null} current
 * @param {Selection} selection
 * @param {() => string} newId - UUID v4.
 * @returns {OrderKey}
 */
export const orderKeyOf = (current, selection, newId) =>
  current?.selection === selection
    ? current
    : Object.freeze({ selection, requestId: newId() });

/**
 * The request of an ordered selection, ready for the AI simulation; null when the selection changed
 * after it was ordered or is no longer valid.
 * @param {SpecialPizzaOptions} options
 * @param {OrderKey|null} key
 * @param {Selection} selection
 * @param {ReturnType<typeof import('./special-pizza-bom.js').resolveBom>} resolved
 * @returns {SpecialOrder|null}
 */
export function specialOrderOf(options, key, selection, resolved) {
  if (key?.selection !== selection || !resolved.ok) return null;
  const { requestId } = key;
  const { bom } = resolved;
  return {
    pizzaId: `special-${requestId}`,
    groupId: `special-group-${requestId}`,
    simulated: true,
    deliveryMarker: null,
    bom,
    body: {
      ...toSimulationRequest({
        pizzaProductId: basePizzaOf(options, selection).productId,
        sizeId: bom.sizeId,
        componentIds: componentIdsOf(selection),
      }),
      requestId,
    },
  };
}
