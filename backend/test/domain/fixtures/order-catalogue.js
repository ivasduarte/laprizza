/** Small catalogue for the BCK12 order tests (no database). */
export const IDS = Object.freeze({
  MARGHERITA: 'aaaaaaaaaaaaaaaaaaaa0001',
  PROSCIUTTO: 'aaaaaaaaaaaaaaaaaaaa0002',
  INACTIVE_PIZZA: 'aaaaaaaaaaaaaaaaaaaa0003',
  DRINK: 'aaaaaaaaaaaaaaaaaaaa0009',
  SMALL: 'bbbbbbbbbbbbbbbbbbbb0001',
  MEDIUM: 'bbbbbbbbbbbbbbbbbbbb0002',
  LARGE: 'bbbbbbbbbbbbbbbbbbbb0003',
  DOUGH: 'cccccccccccccccccccc0001',
  SAUCE: 'cccccccccccccccccccc0002',
  MOZZARELLA: 'cccccccccccccccccccc0003',
  HAM: 'cccccccccccccccccccc0004',
  OLIVES: 'cccccccccccccccccccc0005',
  NO_LARGE: 'cccccccccccccccccccc0006',
  T_DOUGH: 'dddddddddddddddddddd0001',
  T_SAUCE: 'dddddddddddddddddddd0002',
  T_CHEESE: 'dddddddddddddddddddd0003',
  T_TOPPING: 'dddddddddddddddddddd0004',
  GLUTEN: 'eeeeeeeeeeeeeeeeeeee0001',
  LACTOSE: 'eeeeeeeeeeeeeeeeeeee0002',
});

const I = IDS;

const cfg = (sizeId, price, stockUnitsConsumed) => ({
  pizzaSizeId: sizeId,
  price,
  stockUnitsConsumed,
});
const all = (s, m, l) => [cfg(I.SMALL, ...s), cfg(I.MEDIUM, ...m), cfg(I.LARGE, ...l)];

export const COMPONENT_TYPES = [
  {
    id: I.T_DOUGH,
    name: 'Base Dough',
    assemblyOrder: 1,
    minQuantity: 1,
    maxQuantity: 1,
    preparationRole: 'DOUGH',
  },
  {
    id: I.T_SAUCE,
    name: 'Base Sauce',
    assemblyOrder: 2,
    minQuantity: 0,
    maxQuantity: 1,
    preparationRole: 'SAUCE',
  },
  {
    id: I.T_CHEESE,
    name: 'Cheese',
    assemblyOrder: 3,
    minQuantity: 0,
    maxQuantity: 1,
    preparationRole: 'CHEESE',
  },
  {
    id: I.T_TOPPING,
    name: 'Topping',
    assemblyOrder: 4,
    minQuantity: 0,
    maxQuantity: null,
    preparationRole: 'TOPPING',
  },
];

export const COMPONENTS = [
  {
    id: I.DOUGH,
    name: 'Dough',
    componentTypeId: I.T_DOUGH,
    sizeConfigurations: all([2, 1], [3, 2], [4, 3]),
    allergens: [{ id: I.GLUTEN, name: 'Gluten' }],
  },
  {
    id: I.SAUCE,
    name: 'Tomato sauce',
    componentTypeId: I.T_SAUCE,
    sizeConfigurations: all([0.5, 1], [0.75, 1], [1, 2]),
    allergens: [],
  },
  {
    id: I.MOZZARELLA,
    name: 'Mozzarella',
    componentTypeId: I.T_CHEESE,
    sizeConfigurations: all([1, 1], [1.5, 2], [2, 3]),
    allergens: [{ id: I.LACTOSE, name: 'Lactose' }],
  },
  {
    id: I.HAM,
    name: 'Ham',
    componentTypeId: I.T_TOPPING,
    sizeConfigurations: all([1, 1], [1.5, 1], [2, 2]),
    allergens: [],
  },
  {
    id: I.OLIVES,
    name: 'Olives',
    componentTypeId: I.T_TOPPING,
    sizeConfigurations: all([0.1, 1], [0.2, 1], [0.3, 1]),
    allergens: [],
  },
  {
    id: I.NO_LARGE,
    name: 'Truffle',
    componentTypeId: I.T_TOPPING,
    sizeConfigurations: [cfg(I.SMALL, 3, 1)],
    allergens: [],
  },
].map((c) => ({ isActive: true, ...c }));

export const PIZZAS = [
  {
    productId: I.MARGHERITA,
    name: 'Margherita',
    sizeIds: [I.SMALL, I.MEDIUM, I.LARGE],
    componentIds: [I.DOUGH, I.SAUCE, I.MOZZARELLA],
  },
  {
    productId: I.PROSCIUTTO,
    name: 'Prosciutto',
    sizeIds: [I.MEDIUM],
    componentIds: [I.DOUGH, I.SAUCE, I.MOZZARELLA, I.HAM],
  },
  {
    productId: I.INACTIVE_PIZZA,
    name: 'Old pizza',
    sizeIds: [I.MEDIUM],
    componentIds: [I.DOUGH],
    isActive: false,
  },
].map((p) => ({ isActive: true, productActive: true, sellable: true, ...p }));

export const SIZES = [
  { id: I.SMALL, name: 'Small', isActive: true },
  { id: I.MEDIUM, name: 'Medium', isActive: true },
  { id: I.LARGE, name: 'Large', isActive: true },
];

export function buildCatalogue() {
  return {
    pizzasByProductId: new Map(PIZZAS.map((p) => [p.productId, p])),
    sizesById: new Map(SIZES.map((s) => [s.id, s])),
    componentsById: new Map(COMPONENTS.map((c) => [c.id, c])),
    componentTypes: COMPONENT_TYPES,
  };
}
