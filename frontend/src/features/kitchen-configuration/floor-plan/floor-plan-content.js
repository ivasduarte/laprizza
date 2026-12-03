import {
  GRID_STEP,
  Placement,
  kitchenOutline,
  outlineAt,
  placementOf,
  rotatedExtent,
  snapCenter,
  footprint,
  yRotation,
} from './floor-plan-geometry.js';

/**
 * Changes made on the 2D floor plan, applied to the kitchen JSON content. The JSON text
 * stays the single source of truth of the form: every function returns a new content
 * object and never changes the one it receives.
 */

const isPositive = (value) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;
const isObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * The content when the plan can draw it: an object with positive dimensions and an
 * elements array. Otherwise null (the JSON editor and the back end report the problem).
 *
 * @param {string|object} content - JSON text of the form or an already parsed object.
 */
export function readPlanContent(content) {
  let parsed = content;
  if (typeof content === 'string') {
    try {
      parsed = JSON.parse(content);
    } catch {
      return null;
    }
  }
  const dimensions = parsed?.dimensions;
  if (
    !isObject(parsed) ||
    !isObject(dimensions) ||
    !Array.isArray(parsed.elements)
  )
    return null;
  if (!isPositive(dimensions.width) || !isPositive(dimensions.length))
    return null;
  return parsed;
}

const replaceElement = (content, index, change) => ({
  ...content,
  elements: content.elements.map((element, i) =>
    i === index ? change(element) : element
  ),
});

/** The element moved to a new centre on the floor; its height (y) is kept. */
export function moveElement(content, index, { x, z }) {
  return replaceElement(content, index, (element) => ({
    ...element,
    position: { ...element.position, x, z },
  }));
}

/** The element turned by `step` degrees around y (90 by default). */
export function rotateElement(content, index, step = 90) {
  return replaceElement(content, index, (element) => ({
    ...element,
    rotation: {
      x: 0,
      z: 0,
      ...element.rotation,
      y: (yRotation(element) + step) % 360,
    },
  }));
}

export function removeElement(content, index) {
  return {
    ...content,
    elements: content.elements.filter((_, i) => i !== index),
  };
}

/** First free id `<base>-<n>` (the back end refuses duplicate ids). */
export function nextElementId(elements, base) {
  const used = new Set(elements.map((element) => element.id));
  let n = 1;
  while (used.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

/** New element of a catalogue item, standing on the floor at the centre (x, z). */
export function newElement(item, elements, { x, z }) {
  return {
    id: nextElementId(elements, item.key),
    type: item.type,
    ...(item.model ? { model: item.model } : {}),
    position: { x, y: 0, z },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { ...item.scale },
    material: { ...item.material },
  };
}

export function addElement(content, item, center) {
  return {
    ...content,
    elements: [...content.elements, newElement(item, content.elements, center)],
  };
}

/**
 * The element turned around its centre, then snapped again to the grid (a turned rectangle has other outline corners).
 * Returns the content and whether it fits.
 */
export function tryRotate(content, index, step = 90) {
  const turned = rotateElement(content, index, step);
  const element = turned.elements[index];
  const center = snapCenter(element, element.position, content.dimensions);
  return {
    content: moveElement(turned, index, center),
    placement: placementOf(
      outlineAt(element, center),
      turned.elements,
      content.dimensions,
      index,
      content.walls
    ),
  };
}

/** Moves the element by (dx, dz) meters and tells whether the new place fits. */
export function tryMove(content, index, dx, dz) {
  const element = content.elements[index];
  const center = { x: element.position.x + dx, z: element.position.z + dz };
  return {
    content: moveElement(content, index, center),
    placement: placementOf(
      outlineAt(element, center),
      content.elements,
      content.dimensions,
      index,
      content.walls
    ),
  };
}

/**
 * First grid place where a new item fits, scanning from the back-left corner of the
 * kitchen (used when an item is added with the keyboard instead of being dragged).
 * Null when the kitchen has no room left for it.
 */
export function firstFreeSpot(content, item) {
  const probe = newElement(item, content.elements, { x: 0, z: 0 });
  const { width, depth } = rotatedExtent(footprint(probe), 0);
  const kitchen = kitchenOutline(content.dimensions);
  for (
    let z = kitchen.minZ + depth / 2;
    z + depth / 2 <= kitchen.maxZ + 1e-6;
    z += GRID_STEP
  ) {
    for (
      let x = kitchen.minX + width / 2;
      x + width / 2 <= kitchen.maxX + 1e-6;
      x += GRID_STEP
    ) {
      const center = {
        x: Math.round(x * 1000) / 1000,
        z: Math.round(z * 1000) / 1000,
      };
      if (
        placementOf(
          outlineAt(probe, center),
          content.elements,
          content.dimensions,
          -1,
          content.walls
        ) === Placement.OK
      ) {
        return center;
      }
    }
  }
  return null;
}
