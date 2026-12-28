import { DomainError } from '../domain-error.js';
import {
  sizePriceOf,
  validateComponentIds,
  validateComponents,
} from '../predefined-pizza/predefined-pizza.domain.js';
import { validateDelivery } from './delivery-marker.domain.js';
import { OrderErrorCode, OrderRuleError, OrderValidationError } from './order-errors.js';

/** Sprint 3 ordering workflow: pizzas only. */
export const ItemKind = Object.freeze({ PREDEFINED: 'PREDEFINED', PERSONALIZED: 'PERSONALIZED' });

/** Upper bound of pizzas in one order: a typing error, never a real table order. */
export const MAX_PIZZAS_PER_ORDER = 50;
export const MAX_QUANTITY_PER_ITEM = 20;

export const OrderStatus = Object.freeze({
  CONFIRMED: 'CONFIRMED',
  IN_PREPARATION: 'IN_PREPARATION',
  READY: 'READY',
  SERVED: 'SERVED',
  CANCELLED: 'CANCELLED',
});

export const WorkItemStatus = Object.freeze({
  QUEUED: 'QUEUED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
});

/**
 * Permitted transitions (BCK12 documents them; BCK16 implements the start and BCK18 the completion).
 * - Order: CONFIRMED and IN_PREPARATION/READY are derived from the work items; SERVED and
 *   CANCELLED are explicit actions. READY and CANCELLED release the delivery marker.
 * - Stock: never touched by quote, submit, planning or animation. It is deducted once per
 *   work item at QUEUED -> IN_PROGRESS (BCK16), protected by `stockDeducted`.
 */
export const ORDER_TRANSITIONS = Object.freeze({
  [OrderStatus.CONFIRMED]: [OrderStatus.IN_PREPARATION, OrderStatus.CANCELLED],
  [OrderStatus.IN_PREPARATION]: [OrderStatus.READY],
  [OrderStatus.READY]: [OrderStatus.SERVED],
  [OrderStatus.SERVED]: [],
  [OrderStatus.CANCELLED]: [],
});

export const WORK_ITEM_TRANSITIONS = Object.freeze({
  [WorkItemStatus.QUEUED]: [WorkItemStatus.IN_PROGRESS],
  [WorkItemStatus.IN_PROGRESS]: [WorkItemStatus.COMPLETED],
  [WorkItemStatus.COMPLETED]: [],
});

const CONFIGURATION_PREFIX = 'Invalid pizza configuration';

const toCents = (eur) => Math.round(eur * 100);
const fromCents = (cents) => cents / 100;

/**
 * Team assumption (System Specification II.3.1.2 leaves the rule to the user stories and none
 * defines it): the price of a pizza is the sum of the Component Size Configuration prices of
 * its components for the selected size (ADR-0060). A predefined pizza with its own price for
 * the size uses that price instead (ADR-0062): see `itemUnitPrice`.
 */
export function unitPriceOf(components) {
  return fromCents(components.reduce((sum, c) => sum + toCents(c.price), 0));
}

/**
 * ADR-0062: unit price of an order item. PREDEFINED with a size price -> that price;
 * otherwise (PERSONALIZED, or no size price) -> sum of the component prices.
 */
export function itemUnitPrice(kind, pizza, sizeId, components) {
  const own = kind === ItemKind.PREDEFINED ? sizePriceOf(pizza.sizePrices, sizeId) : null;
  return own !== null ? fromCents(toCents(own)) : unitPriceOf(components);
}

/** Union of the allergens of the components, without repetitions, sorted by name. */
export function allergensOf(components) {
  const byId = new Map();
  for (const component of components) {
    for (const allergen of component.allergens ?? []) byId.set(String(allergen.id), allergen);
  }
  return [...byId.values()]
    .map((a) => ({ id: String(a.id), name: a.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function ruleError(message, code, field) {
  return new OrderRuleError(message, code, field);
}

function resolvePizza(command, field, catalogue) {
  const pizza = catalogue.pizzasByProductId.get(String(command.pizzaProductId));
  if (!pizza) {
    throw ruleError(
      'Only predefined or personalized pizzas can be ordered.',
      OrderErrorCode.ITEM_NOT_PIZZA,
      field,
    );
  }
  if (!pizza.isActive || !pizza.productActive || !pizza.sellable) {
    throw ruleError(
      'This pizza is not available for ordering.',
      OrderErrorCode.PIZZA_UNAVAILABLE,
      field,
    );
  }
  return pizza;
}

function resolveSize(pizza, sizeId, field, catalogue) {
  if (!pizza.sizeIds.map(String).includes(String(sizeId))) {
    throw ruleError(
      'This size is not offered for the pizza.',
      OrderErrorCode.SIZE_NOT_ALLOWED,
      field,
    );
  }
  const size = catalogue.sizesById.get(String(sizeId));
  if (!size || !size.isActive) {
    throw ruleError('This pizza size is not available.', OrderErrorCode.SIZE_UNAVAILABLE, field);
  }
  return size;
}

function resolveComponents(componentIds, size, field, catalogue) {
  let ids;
  try {
    ids = validateComponentIds(componentIds, CONFIGURATION_PREFIX);
    const found = ids.map((id) => catalogue.componentsById.get(id)).filter(Boolean);
    validateComponents(ids, found, catalogue.componentTypes, CONFIGURATION_PREFIX);
  } catch (err) {
    if (err instanceof DomainError) {
      throw ruleError(err.message, OrderErrorCode.COMPONENTS_INVALID, field);
    }
    throw err;
  }

  const typeById = new Map(catalogue.componentTypes.map((t) => [String(t.id), t]));
  const missing = [];
  const lines = ids.map((id) => {
    const component = catalogue.componentsById.get(id);
    const config = (component.sizeConfigurations ?? []).find(
      (c) => String(c.pizzaSizeId) === String(size.id),
    );
    if (!config || typeof config.price !== 'number' || config.price < 0) {
      missing.push(component.name);
      return null;
    }
    const type = typeById.get(String(component.componentTypeId));
    return {
      id,
      name: component.name,
      typeId: String(component.componentTypeId),
      typeName: type.name,
      assemblyOrder: type.assemblyOrder,
      stockUnits: Number.isInteger(config.stockUnitsConsumed) ? config.stockUnitsConsumed : null,
      price: config.price,
      allergens: component.allergens ?? [],
    };
  });
  if (missing.length > 0) {
    throw ruleError(
      `No price configured for size ${size.name}: ${missing.join(', ')}.`,
      OrderErrorCode.COMPONENT_SIZE_NOT_CONFIGURED,
      field,
    );
  }
  return lines.sort((a, b) => a.assemblyOrder - b.assemblyOrder);
}

/**
 * Order-time snapshot of one item: recipe, size, components with their units and prices,
 * price and allergens. Later catalogue changes never alter it.
 *
 * @param {object} command - { kind, pizzaProductId, sizeId, quantity, componentIds? }
 * @param {number} index - Position of the item in the command (used in error fields).
 * @param {object} catalogue - see buildOrderLines.
 * @throws {OrderRuleError}
 */
export function buildOrderItem(command, index, catalogue) {
  const at = (name) => `items.${index}.${name}`;
  if (!Object.values(ItemKind).includes(command.kind)) {
    throw ruleError(
      'Item kind must be PREDEFINED or PERSONALIZED.',
      OrderErrorCode.ITEM_KIND_INVALID,
      at('kind'),
    );
  }
  const { quantity } = command;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY_PER_ITEM) {
    throw ruleError(
      `Quantity must be an integer from 1 to ${MAX_QUANTITY_PER_ITEM}.`,
      OrderErrorCode.QUANTITY_INVALID,
      at('quantity'),
    );
  }

  const pizza = resolvePizza(command, at('pizzaProductId'), catalogue);
  const size = resolveSize(pizza, command.sizeId, at('sizeId'), catalogue);
  const componentIds =
    command.kind === ItemKind.PREDEFINED ? pizza.componentIds : command.componentIds;
  const components = resolveComponents(componentIds, size, at('componentIds'), catalogue);

  const unitPrice = itemUnitPrice(command.kind, pizza, size.id, components);
  return {
    index,
    kind: command.kind,
    quantity,
    pizza: { productId: String(pizza.productId), name: pizza.name },
    size: { id: String(size.id), name: size.name },
    components: components.map(({ allergens: _allergens, ...line }) => line),
    allergens: allergensOf(components),
    unitPrice,
    lineTotal: fromCents(toCents(unitPrice) * quantity),
  };
}

/**
 * Validates a whole order command and builds its lines. Every item is checked, so the client
 * gets all the problems at once.
 *
 * @param {{delivery?: object, items: object[]}} command
 * @param {{
 *   pizzasByProductId: Map<string, {productId, name, isActive, productActive, sellable, sizeIds, componentIds}>,
 *   sizesById: Map<string, {id, name, isActive}>,
 *   componentsById: Map<string, {id, name, isActive, componentTypeId, sizeConfigurations, allergens}>,
 *   componentTypes: {id, name, assemblyOrder, minQuantity, maxQuantity}[],
 * }} catalogue - active component types only.
 * @param {{requireDelivery?: boolean}} [options] - quotes may omit the delivery.
 * @returns {{delivery: {type, marker}|null, items: object[], total: number, pizzaCount: number}}
 * @throws {OrderValidationError}
 */
export function buildOrderLines(command, catalogue, { requireDelivery = true } = {}) {
  const violations = [];
  let delivery = null;
  if (requireDelivery || command.delivery !== undefined) {
    try {
      delivery = validateDelivery(command.delivery);
    } catch (err) {
      if (!(err instanceof OrderRuleError)) throw err;
      violations.push(err);
    }
  }

  const commands = Array.isArray(command.items) ? command.items : [];
  if (commands.length === 0) {
    violations.push(
      ruleError('An order needs at least one pizza.', OrderErrorCode.ITEMS_REQUIRED, 'items'),
    );
  }

  const items = [];
  commands.forEach((itemCommand, index) => {
    try {
      items.push(buildOrderItem(itemCommand, index, catalogue));
    } catch (err) {
      if (!(err instanceof OrderRuleError)) throw err;
      violations.push(err);
    }
  });

  const pizzaCount = commands.reduce(
    (sum, c) => sum + (Number.isInteger(c?.quantity) ? c.quantity : 0),
    0,
  );
  if (pizzaCount > MAX_PIZZAS_PER_ORDER) {
    violations.push(
      ruleError(
        `An order can have at most ${MAX_PIZZAS_PER_ORDER} pizzas.`,
        OrderErrorCode.TOO_MANY_PIZZAS,
        'items',
      ),
    );
  }

  if (violations.length > 0) throw new OrderValidationError(violations);

  const total = fromCents(items.reduce((sum, item) => sum + toCents(item.lineTotal), 0));
  return { delivery, items, total, pizzaCount };
}

/**
 * Expands the quantities into separately identifiable pizza work items. Acceptance sequences
 * are consecutive from `firstSeq`, in item then unit order, so ties of the same timestamp are
 * broken deterministically.
 */
export function expandWorkItems(orderId, items, firstSeq, enqueuedAt) {
  const workItems = [];
  let seq = firstSeq;
  for (const item of items) {
    for (let unit = 1; unit <= item.quantity; unit += 1) {
      workItems.push({
        id: `${orderId}-${item.index + 1}-${unit}`,
        itemIndex: item.index,
        unitIndex: unit,
        acceptanceSeq: seq,
        enqueuedAt,
        status: WorkItemStatus.QUEUED,
        stockDeducted: false,
      });
      seq += 1;
    }
  }
  return workItems;
}

/**
 * Builds a confirmed order: the accepted client submission is the confirmation (no staff step).
 *
 * @param {{
 *   id: string, owner: {type: 'ACCOUNT', userId: string}|{type: 'GUEST'},
 *   submissionKey: string, requestHash: string, lines: ReturnType<typeof buildOrderLines>,
 *   confirmedAt: Date, firstAcceptanceSeq: number,
 * }} input
 */
export function createConfirmedOrder({
  id,
  owner,
  submissionKey,
  requestHash,
  lines,
  confirmedAt,
  firstAcceptanceSeq,
}) {
  if (!lines.delivery) throw new DomainError('A submitted order needs its delivery.');
  const { type, marker } = lines.delivery;
  return {
    _id: id,
    owner,
    submissionKey,
    requestHash,
    status: OrderStatus.CONFIRMED,
    confirmedAt,
    deliveryType: type,
    // The order is its own table-service group; the marker is history, never a grouping key.
    deliveryMarker: marker ? { code: marker, assignedAt: confirmedAt, releasedAt: null } : null,
    group: { kind: 'ORDER', id: String(id) },
    items: lines.items,
    total: lines.total,
    currency: 'EUR',
    workItems: expandWorkItems(String(id), lines.items, firstAcceptanceSeq, confirmedAt),
  };
}

/**
 * Preparation state derived from the work items (BCK18: one ready pizza does not make a
 * multi-pizza order ready). SERVED and CANCELLED are explicit and kept as they are.
 */
export function deriveOrderStatus(order) {
  if ([OrderStatus.SERVED, OrderStatus.CANCELLED].includes(order.status)) return order.status;
  const statuses = (order.workItems ?? []).map((w) => w.status);
  if (statuses.length > 0 && statuses.every((s) => s === WorkItemStatus.COMPLETED)) {
    return OrderStatus.READY;
  }
  if (statuses.every((s) => s === WorkItemStatus.QUEUED)) return OrderStatus.CONFIRMED;
  return OrderStatus.IN_PREPARATION;
}
