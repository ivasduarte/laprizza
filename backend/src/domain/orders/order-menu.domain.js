import { allergensOf, unitPriceOf } from './order.domain.js';
import { sizePriceOf } from '../predefined-pizza/predefined-pizza.domain.js';

const byName = (a, b) => a.name.localeCompare(b.name);

function priceFor(component, sizeId) {
  const config = (component.sizeConfigurations ?? []).find(
    (c) => String(c.pizzaSizeId) === String(sizeId),
  );
  return config && typeof config.price === 'number' && config.price >= 0 ? config.price : null;
}

/**
 * WEB08: what a Guest or Customer needs to build an order, from the same catalogue data the
 * order rules use: active and sellable pizzas with their active sizes, and active typed pizza
 * components. Predefined price per size = the pizza's own price for the size (ADR-0062) or,
 * without one, the sum of the default component prices (ADR-0060), or null when one of them
 * has no price for that size. A guide only: quotes and submissions
 * are still validated and priced by the back end.
 *
 * @param {{pizzasByProductId: Map, sizesById: Map, componentsById: Map, componentTypes: object[]}} catalogue
 */
export function buildOrderMenu(catalogue) {
  const typeById = new Map(catalogue.componentTypes.map((t) => [String(t.id), t]));
  const components = [...catalogue.componentsById.values()].filter(
    (c) => c.isActive && c.componentTypeId && typeById.has(String(c.componentTypeId)),
  );
  const componentById = new Map(components.map((c) => [String(c.id), c]));
  const activeSize = (id) => {
    const size = catalogue.sizesById.get(String(id));
    return size && size.isActive ? size : null;
  };

  const pizzas = [...catalogue.pizzasByProductId.values()]
    .filter((p) => p.isActive && p.productActive && p.sellable)
    .map((pizza) => {
      const defaults = pizza.componentIds.map((id) => componentById.get(String(id)));
      const recipeAvailable = defaults.every(Boolean);
      const sizes = pizza.sizeIds
        .map(activeSize)
        .filter(Boolean)
        .map((size) => {
          // Every component still needs a price for the size: ordering rejects the item otherwise.
          const prices = recipeAvailable ? defaults.map((c) => priceFor(c, size.id)) : [null];
          const own = sizePriceOf(pizza.sizePrices, size.id);
          let price = null;
          if (!prices.includes(null)) {
            price = own ?? unitPriceOf(prices.map((p) => ({ price: p })));
          }
          return { sizeId: String(size.id), name: size.name, price };
        });
      return {
        productId: String(pizza.productId),
        name: pizza.name,
        description: pizza.description ?? '',
        defaultComponentIds: pizza.componentIds.map(String),
        // VIS09: what keeps the recipe from being made; the name is null when it no longer exists.
        unavailableComponents: pizza.componentIds
          .map(String)
          .filter((id) => !componentById.has(id))
          .map((id) => ({ id, name: catalogue.componentsById.get(id)?.name ?? null })),
        allergens: allergensOf(defaults.filter(Boolean)),
        sizes,
      };
    })
    .filter((pizza) => pizza.sizes.length > 0)
    .sort(byName);

  const usedTypeIds = new Set(components.map((c) => String(c.componentTypeId)));
  return {
    pizzas,
    componentTypes: catalogue.componentTypes
      .filter((t) => usedTypeIds.has(String(t.id)))
      .map((t) => ({
        id: String(t.id),
        name: t.name,
        assemblyOrder: t.assemblyOrder,
        minQuantity: t.minQuantity ?? 0,
        maxQuantity: t.maxQuantity ?? null,
        // VIS09: null for a type the kitchen has no preparation rules for.
        preparationRole: t.preparationRole ?? null,
      }))
      .sort((a, b) => a.assemblyOrder - b.assemblyOrder),
    components: components
      .map((c) => ({
        id: String(c.id),
        name: c.name,
        typeId: String(c.componentTypeId),
        allergens: allergensOf([c]),
        prices: (c.sizeConfigurations ?? [])
          .filter((cfg) => activeSize(cfg.pizzaSizeId) && priceFor(c, cfg.pizzaSizeId) !== null)
          .map((cfg) => ({
            sizeId: String(cfg.pizzaSizeId),
            price: cfg.price,
            // VIS09: null when not defined, as in the order snapshot.
            stockUnits: Number.isInteger(cfg.stockUnitsConsumed) ? cfg.stockUnitsConsumed : null,
          })),
      }))
      .sort(byName),
    currency: 'EUR',
  };
}
