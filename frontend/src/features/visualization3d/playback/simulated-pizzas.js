import { ComponentRole } from './plan-contract.js';

/**
 * Locally generated pizzas of the standalone simulation (VIS08). They exist
 * only in the viewer: synthetic ids, no order, no stock, no API call.
 */
export const SIMULATED_GROUP_ID = 'sim-standalone';

const SIZES = Object.freeze(['sim-size-s', 'sim-size-m', 'sim-size-l']);
const TOPPINGS = Object.freeze([
  { id: 'sim-ham', name: 'Ham' },
  { id: 'sim-mushroom', name: 'Mushroom' },
  { id: 'sim-olive', name: 'Olive' },
  { id: 'sim-pepperoni', name: 'Pepperoni' },
  { id: 'sim-pepper', name: 'Pepper' },
]);
export const MAX_SIMULATED_TOPPINGS = 3;

/**
 * Simulated pizza number `sequence`, with a random size (1-3 dough units),
 * tomato sauce, mozzarella and 0-3 different toppings.
 * @param random Source of numbers in [0, 1) (injectable for tests).
 */
export function createSimulatedPizza(sequence, random = Math.random) {
  const pick = (count) => Math.min(count - 1, Math.floor(random() * count));
  const sizeIndex = pick(SIZES.length);
  const remaining = [...TOPPINGS];
  const toppings = Array.from(
    { length: pick(MAX_SIMULATED_TOPPINGS + 1) },
    () => remaining.splice(pick(remaining.length), 1)[0]
  );
  return {
    id: `sim-${sequence}`,
    groupId: SIMULATED_GROUP_ID,
    sizeId: SIZES[sizeIndex],
    simulated: true,
    components: [
      {
        id: 'sim-dough',
        name: 'Dough',
        role: ComponentRole.DOUGH,
        stockUnits: sizeIndex + 1,
      },
      {
        id: 'sim-tomato',
        name: 'Tomato sauce',
        role: ComponentRole.SAUCE,
        stockUnits: 1,
      },
      {
        id: 'sim-mozzarella',
        name: 'Mozzarella',
        role: ComponentRole.CHEESE,
        stockUnits: 1,
      },
      ...toppings.map(({ id, name }) => ({
        id,
        name,
        role: ComponentRole.TOPPING,
        stockUnits: 1,
      })),
    ],
  };
}

/** Simulated time as mm:ss (hours roll into minutes). */
export function formatSimTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = String(Math.floor(whole / 60)).padStart(2, '0');
  return `${minutes}:${String(whole % 60).padStart(2, '0')}`;
}
