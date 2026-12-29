import { randomUUID } from 'node:crypto';
import { AppError } from '../app-error.js';
import { buildOrderLines } from '../../domain/orders/order.domain.js';
import { OrderValidationError } from '../../domain/orders/order-errors.js';
import { preparationRoleOf } from '../../domain/pizza-component-type/pizza-component-types.domain.js';
import * as defaultCatalogueRepository from '../../infrastructure/orders/order-catalogue.repository.js';
import * as defaultComponentTypeRepository from '../../infrastructure/pizza-component-type/pizza-component-type.repository.js';

export const SpecialPizzaErrorCode = Object.freeze({
  NOT_PLANNABLE: 'SPECIAL_PIZZA_NOT_PLANNABLE',
});

/** The order rules name fields as items.0.x; here the pizza is the body field "pizza". */
function toValidationError(err) {
  if (!(err instanceof OrderValidationError)) return err;
  const details = err.violations.map((v) => ({
    field: v.field.replace(/^items\.0\./, 'pizza.'),
    type: v.code,
    message: v.message,
  }));
  return new AppError('Validation failed.', 400, details, 'VALIDATION_ERROR');
}

/**
 * AI08 / VIS10: simulates a special pizza in the kitchen. The pizza is checked and resolved with
 * the same rules as an order (BCK12: available pizza and size, valid components, units per
 * size), its components get their preparation roles like the pizza queue, and the plan is
 * calculated against the ACTIVE plan (reason SPECIAL_PIZZA). Nothing is stored: no order, no
 * work item, no plan, no stock change.
 *
 * @param {{
 *   simulatePlan: (params: object) => Promise<object>,
 *   catalogueRepository?: {loadCatalogue: Function},
 *   pizzaComponentTypeRepository?: {findByIds: Function},
 *   newId?: () => string,
 * }} deps - simulatePlan: the plan generation service's simulatePlan.
 */
export function createSpecialPizzaSimulationService({
  simulatePlan,
  catalogueRepository = defaultCatalogueRepository,
  pizzaComponentTypeRepository = defaultComponentTypeRepository,
  newId = randomUUID,
}) {
  /** One pizza with the order rules; returns the item as an order stores it. */
  async function resolveItem(pizza) {
    const command = { items: [{ ...pizza, quantity: 1 }] };
    const catalogue = await catalogueRepository.loadCatalogue({
      pizzaProductIds: [pizza.pizzaProductId],
      sizeIds: [pizza.sizeId],
      componentIds: pizza.componentIds ?? [],
    });
    try {
      return buildOrderLines(command, catalogue, { requireDelivery: false }).items[0];
    } catch (err) {
      throw toValidationError(err);
    }
  }

  /** Components with their preparation roles; a type without one cannot be planned. */
  async function withRoles(item) {
    const typeIds = [...new Set(item.components.map((c) => String(c.typeId)))];
    const types = await pizzaComponentTypeRepository.findByIds(typeIds);
    const roleByTypeId = new Map(types.map((t) => [String(t._id), preparationRoleOf(t)]));
    const components = item.components.map((c) => ({
      id: c.id,
      typeId: c.typeId,
      typeName: c.typeName,
      stockUnits: c.stockUnits,
      role: roleByTypeId.get(String(c.typeId)) ?? null,
    }));
    const unresolved = [...new Set(components.filter((c) => !c.role).map((c) => c.typeName))];
    if (unresolved.length > 0) {
      throw new AppError(
        'The special pizza has components that the preparation rules do not cover.',
        422,
        { componentTypes: unresolved },
        SpecialPizzaErrorCode.NOT_PLANNABLE,
      );
    }
    return { size: item.size, components };
  }

  /**
   * @param {{pizza: {kind: 'PREDEFINED'|'PERSONALIZED', pizzaProductId: string, sizeId: string,
   *          componentIds?: string[]}, requestId?: string, algorithm?: object,
   *          horizonSeconds?: number}} params - requestId: gives the ids of the pizza and of its
   *          group (VIS09); a new one without it.
   * @returns {Promise<object>} The simulated plan, with the id of the special pizza and its group.
   */
  async function simulate({ pizza, requestId, algorithm, horizonSeconds }) {
    const item = await withRoles(await resolveItem(pizza));
    const id = requestId ?? newId();
    const specialPizza = { pizzaId: `special-${id}`, groupId: `special-group-${id}` };
    const plan = await simulatePlan({
      simulatedPizzas: [{ id: specialPizza.pizzaId, groupId: specialPizza.groupId, item }],
      algorithm,
      horizonSeconds,
    });
    return { ...plan, specialPizza };
  }

  return { simulate };
}
