import mongoose from 'mongoose';
import Products from '../products/products.model.js';
import PizzaSize from '../pizza-size/pizza-size.model.js';
import PredefinedPizza from '../predefined-pizza/predefined-pizza.model.js';
import { preparationRoleOf } from '../../domain/pizza-component-type/pizza-component-types.domain.js';
import * as componentTypeRepository from '../pizza-component-type/pizza-component-type.repository.js';

const idOf = (value) => (value ? String(value._id ?? value) : null);
const validIds = (ids) =>
  [...new Set(ids.map(String))].filter((id) => mongoose.isValidObjectId(id));

const toSizePrices = (pizza) =>
  (pizza.sizePrices ?? []).map((s) => ({ pizzaSizeId: String(s.pizzaSizeId), price: s.price }));

function toComponent(p) {
  return {
    id: String(p._id),
    name: p.name,
    isActive: p.isActive !== false,
    componentTypeId: idOf(p.pizzaComponentTypeId),
    sizeConfigurations: (p.sizeConfigurations ?? []).map((c) => ({
      pizzaSizeId: String(c.pizzaSizeId),
      price: c.price,
      stockUnitsConsumed: c.stockUnitsConsumed ?? null,
    })),
    allergens: (p.allergenIds ?? [])
      .filter((a) => a && a.name)
      .map((a) => ({ id: String(a._id), name: a.name })),
  };
}

function toComponentType(t) {
  return {
    id: String(t._id),
    name: t.name,
    assemblyOrder: t.assemblyOrder,
    minQuantity: t.minQuantity ?? 0,
    maxQuantity: t.maxQuantity ?? null,
    preparationRole: preparationRoleOf(t),
  };
}

/**
 * Read-only catalogue data needed to validate and snapshot an order (BCK12), loaded in a
 * few queries for the whole order.
 *
 * @param {{pizzaProductIds: string[], sizeIds: string[], componentIds: string[]}} refs
 *   componentIds: the components chosen for personalized pizzas (the defaults of the
 *   predefined pizzas are added here).
 */
export async function loadCatalogue({ pizzaProductIds, sizeIds, componentIds }) {
  const productIds = validIds(pizzaProductIds);
  const [pizzaDocs, pizzaProducts, sizeDocs, types] = await Promise.all([
    PredefinedPizza.find({ productId: { $in: productIds } }).lean(),
    Products.find({ _id: { $in: productIds } }, 'name isActive sellable').lean(),
    PizzaSize.find({ _id: { $in: validIds(sizeIds) } }).lean(),
    componentTypeRepository.listPizzaComponentTypes(),
  ]);

  const productById = new Map(pizzaProducts.map((p) => [String(p._id), p]));
  const pizzas = pizzaDocs
    .filter((p) => productById.has(String(p.productId)))
    .map((p) => {
      const product = productById.get(String(p.productId));
      return {
        productId: String(p.productId),
        name: product.name,
        isActive: p.isActive !== false,
        productActive: product.isActive !== false,
        sellable: product.sellable === true,
        sizeIds: (p.sizeIds ?? []).map(String),
        sizePrices: toSizePrices(p),
        componentIds: (p.defaultConfiguration?.componentIds ?? []).map(String),
      };
    });

  const allComponentIds = validIds([...componentIds, ...pizzas.flatMap((p) => p.componentIds)]);
  const componentDocs = await Products.find({ _id: { $in: allComponentIds } })
    .populate('allergenIds', 'name')
    .lean();

  return {
    pizzasByProductId: new Map(pizzas.map((p) => [p.productId, p])),
    sizesById: new Map(
      sizeDocs.map((s) => [
        String(s._id),
        { id: String(s._id), name: s.name, isActive: s.isActive !== false },
      ]),
    ),
    componentsById: new Map(componentDocs.map((p) => [String(p._id), toComponent(p)])),
    componentTypes: types.map(toComponentType),
  };
}

const DEFAULT_MENU_SOURCES = Object.freeze({
  PredefinedPizza,
  PizzaSize,
  Products,
  listComponentTypes: () => componentTypeRepository.listPizzaComponentTypes(),
});

/**
 * WEB08: the whole orderable catalogue for a client building an order, in the same shape as
 * `loadCatalogue` plus the pizza description. Inactive pizzas and sizes are not loaded, and
 * unavailable components only when a recipe has them, so that the menu can name them (VIS09); the
 * domain (`buildOrderMenu`) applies the order rules on top.
 *
 * @param {typeof DEFAULT_MENU_SOURCES} [sources] - models, replaceable in tests.
 */
export async function loadMenuCatalogue(sources = DEFAULT_MENU_SOURCES) {
  const active = { isActive: { $ne: false } };
  const [pizzaDocs, sizeDocs, componentDocs, types] = await Promise.all([
    sources.PredefinedPizza.find(active).lean(),
    sources.PizzaSize.find(active).lean(),
    sources.Products.find({ ...active, pizzaComponentTypeId: { $ne: null } })
      .populate('allergenIds', 'name')
      .lean(),
    sources.listComponentTypes(),
  ]);
  const pizzaProducts = pizzaDocs.length
    ? await sources.Products.find(
        { _id: { $in: pizzaDocs.map((p) => p.productId) } },
        'name description isActive sellable',
      ).lean()
    : [];
  const productById = new Map(pizzaProducts.map((p) => [String(p._id), p]));

  const pizzas = pizzaDocs
    .filter((p) => productById.has(String(p.productId)))
    .map((p) => {
      const product = productById.get(String(p.productId));
      return {
        productId: String(p.productId),
        name: product.name,
        description: product.description ?? '',
        isActive: p.isActive !== false,
        productActive: product.isActive !== false,
        sellable: product.sellable === true,
        sizeIds: (p.sizeIds ?? []).map(String),
        sizePrices: toSizePrices(p),
        componentIds: (p.defaultConfiguration?.componentIds ?? []).map(String),
      };
    });

  const loadedIds = new Set(componentDocs.map((c) => String(c._id)));
  const unavailableIds = validIds(pizzas.flatMap((p) => p.componentIds)).filter(
    (id) => !loadedIds.has(id),
  );
  const unavailableDocs = unavailableIds.length
    ? await sources.Products.find(
        { _id: { $in: unavailableIds } },
        'name isActive pizzaComponentTypeId',
      ).lean()
    : [];

  return {
    pizzasByProductId: new Map(pizzas.map((p) => [p.productId, p])),
    sizesById: new Map(
      sizeDocs.map((s) => [
        String(s._id),
        { id: String(s._id), name: s.name, isActive: s.isActive !== false },
      ]),
    ),
    componentsById: new Map(
      [...componentDocs, ...unavailableDocs].map((p) => [String(p._id), toComponent(p)]),
    ),
    componentTypes: types.map(toComponentType),
  };
}
