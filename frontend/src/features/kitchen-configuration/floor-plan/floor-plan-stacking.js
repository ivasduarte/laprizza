import {
  Placement,
  boxInside,
  boxesOverlap,
  footprint,
  kitchenOutline,
  outline,
  outlineAt,
  wallOutline,
  yRotation,
} from './floor-plan-geometry.js';

/**
 * Objects on top of other objects (Sims-like surfaces): small objects (dough trays,
 * ingredient bins) can stand on a work table or a cabinet, at the height of its top.
 *
 * Objects only collide with objects at the same level (the same height of their base):
 * a tray on a table does not collide with the table, and shelves hung on a wall above a
 * cabinet do not collide with the cabinet.
 */

/** Furniture whose top is a surface for small objects. */
export const SURFACE_MODELS = Object.freeze(['work-table', 'cabinet']);

/** Small objects that can stand on a surface. */
export const STACKABLE_MODELS = Object.freeze([
  'dough-trays',
  'ingredient-bins',
]);

const LEVEL_TOLERANCE = 0.05;

/** Small objects snap to a finer grid (metres), so several fit on one table. */
export const SMALL_STEP = 0.1;

/** Grid step used to move an element. */
export const snapStepOf = (element, gridStep) =>
  isStackable(element) ? SMALL_STEP : gridStep;
const round = (value) => Math.round(value * 1000) / 1000;
const number = (value) =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0;

export const isSurface = (element) => SURFACE_MODELS.includes(element?.model);
export const isStackable = (element) =>
  STACKABLE_MODELS.includes(element?.model);

/** Height of the base of an element (its y). */
export const levelOf = (element) => number(element?.position?.y);

/** Height of the top of a surface (furniture is built at the size of its scale). */
export const surfaceTop = (element) =>
  round(levelOf(element) + number(element?.scale?.y));

const sameLevel = (a, b) => Math.abs(a - b) < LEVEL_TOLERANCE;

/**
 * Index of the surface under a small object whose outline is `box`: the highest surface
 * whose top contains the whole object, or -1.
 */
export function surfaceUnder(elements, box, ignoreIndex = -1) {
  let found = -1;
  elements.forEach((other, index) => {
    if (index === ignoreIndex || !isSurface(other)) return;
    if (!boxInside(box, outline(other))) return;
    if (found === -1 || surfaceTop(other) > surfaceTop(elements[found]))
      found = index;
  });
  return found;
}

/**
 * Where an element would rest at `center` and whether it fits: on top of a surface for a
 * small object over a table or a cabinet, otherwise at its own height (the floor for new
 * objects). It must be inside the kitchen, over no wall and over no object at its level.
 *
 * @param {{dimensions: object, elements: object[], walls?: object[]}} content
 * @param {object} element - the element (or a resized copy) to place.
 * @param {{x: number, z: number}} center
 * @param {number} [ignoreIndex] - index of the element itself (not compared with itself).
 * @returns {{placement: string, y: number, surface: number}}
 */
export function placementAt(content, element, center, ignoreIndex = -1) {
  const box = outlineAt(element, center, yRotation(element));
  const elements = content.elements;
  const surface = isStackable(element)
    ? surfaceUnder(elements, box, ignoreIndex)
    : -1;
  const y =
    surface >= 0
      ? surfaceTop(elements[surface])
      : isStackable(element)
        ? 0
        : levelOf(element);

  if (!boxInside(box, kitchenOutline(content.dimensions))) {
    return { placement: Placement.OUTSIDE, y, surface };
  }
  const hitsWall = (content.walls ?? []).some((wall) => {
    const area = wallOutline(wall);
    return area !== null && boxesOverlap(box, area);
  });
  const hitsObject = elements.some(
    (other, index) =>
      index !== ignoreIndex &&
      index !== surface &&
      sameLevel(levelOf(other), y) &&
      boxesOverlap(box, outline(other))
  );
  return {
    placement: hitsWall || hitsObject ? Placement.OVERLAP : Placement.OK,
    y,
    surface,
  };
}

/** Indices of the small objects standing on the surface `index`. */
export function stackOn(elements, index) {
  const surface = elements[index];
  if (!isSurface(surface)) return [];
  const top = surfaceTop(surface);
  const area = outline(surface);
  return elements
    .map((element, i) => i)
    .filter(
      (i) =>
        i !== index &&
        isStackable(elements[i]) &&
        sameLevel(levelOf(elements[i]), top) &&
        boxInside(outline(elements[i]), area)
    );
}

/** Size of the box of an element that the plan resizes: width (x), depth (z), height (y). */
export function sizeOf(element) {
  const { width, depth } = footprint(element);
  const unitY = element?.model ? 1 : element?.type === 'equipment' ? 2 : 1;
  return { width, depth, height: number(element?.scale?.y) * unitY, unitY };
}
