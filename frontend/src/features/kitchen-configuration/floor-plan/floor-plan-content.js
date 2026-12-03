import {
  GRID_STEP,
  Placement,
  kitchenOutline,
  rotatedExtent,
  snapCenter,
  footprint,
  yRotation,
} from './floor-plan-geometry.js';
import { placementAt, stackOn, surfaceTop } from './floor-plan-stacking.js';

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

const round = (value) => Math.round(value * 1000) / 1000;

/** The element moved to a new centre on the floor; its height (y) is kept unless given. */
export function moveElement(content, index, { x, z }, y) {
  return replaceElement(content, index, (element) => ({
    ...element,
    position: { ...element.position, x, z, ...(y === undefined ? {} : { y }) },
  }));
}

/**
 * The element moved to a new centre (and height); the small objects standing on it (when
 * it is a table or a cabinet) move with it, like in The Sims.
 */
export function moveWithStack(content, index, center, y) {
  const element = content.elements[index];
  const dx = center.x - (element.position?.x ?? 0);
  const dz = center.z - (element.position?.z ?? 0);
  const dy = y === undefined ? 0 : y - (element.position?.y ?? 0);
  const carried = new Set(stackOn(content.elements, index));
  return {
    ...content,
    elements: content.elements.map((other, i) => {
      if (i === index)
        return {
          ...other,
          position: {
            ...other.position,
            ...center,
            ...(y === undefined ? {} : { y }),
          },
        };
      if (!carried.has(i)) return other;
      const p = other.position;
      return {
        ...other,
        position: {
          ...p,
          x: round(p.x + dx),
          y: round(p.y + dy),
          z: round(p.z + dz),
        },
      };
    }),
  };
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

/** Removes the element and the small objects standing on it. */
export function removeElement(content, index) {
  const removed = new Set([index, ...stackOn(content.elements, index)]);
  return {
    ...content,
    elements: content.elements.filter((_, i) => !removed.has(i)),
  };
}

/** First free id `<base>-<n>` (the back end refuses duplicate ids). */
export function nextElementId(elements, base) {
  const used = new Set(elements.map((element) => element.id));
  let n = 1;
  while (used.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

/** New element of a catalogue item at the centre (x, z), on the floor or at height y. */
export function newElement(item, elements, { x, z }, y = 0) {
  return {
    id: nextElementId(elements, item.key),
    type: item.type,
    ...(item.model ? { model: item.model } : {}),
    position: { x, y, z },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { ...item.scale },
    material: { ...item.material },
  };
}

export function addElement(content, item, center, y = 0) {
  return {
    ...content,
    elements: [
      ...content.elements,
      newElement(item, content.elements, center, y),
    ],
  };
}

/** Turns (dx, dz) by `degrees` around y (three.js convention, like the elements). */
function turnOffset(dx, dz, degrees) {
  const angle = (degrees * Math.PI) / 180;
  return {
    x: dx * Math.cos(angle) + dz * Math.sin(angle),
    z: -dx * Math.sin(angle) + dz * Math.cos(angle),
  };
}

/**
 * The element turned around its centre, then snapped again to the grid (a turned
 * rectangle has other outline corners); the small objects on it turn with it. Returns the
 * content and whether it fits.
 */
export function tryRotate(content, index, step = 90) {
  const carried = stackOn(content.elements, index);
  const before = content.elements[index].position;
  const turned = rotateElement(content, index, step);
  const element = turned.elements[index];
  const center = snapCenter(element, element.position, content.dimensions);
  let next = moveElement(turned, index, center);
  for (const i of carried) {
    const item = next.elements[i];
    const offset = turnOffset(
      item.position.x - before.x,
      item.position.z - before.z,
      step
    );
    next = replaceElement(next, i, (other) => ({
      ...other,
      position: {
        ...other.position,
        x: round(center.x + offset.x),
        z: round(center.z + offset.z),
      },
      rotation: {
        x: 0,
        z: 0,
        ...other.rotation,
        y: (yRotation(other) + step) % 360,
      },
    }));
  }
  return {
    content: next,
    placement: placementAt(next, next.elements[index], center, index).placement,
  };
}

/** Moves the element by (dx, dz) metres (onto or off a table) and tells whether it fits. */
export function tryMove(content, index, dx, dz) {
  const element = content.elements[index];
  const center = { x: element.position.x + dx, z: element.position.z + dz };
  const { placement, y } = placementAt(content, element, center, index);
  return { content: moveWithStack(content, index, center, y), placement };
}

/**
 * First grid place where a new item fits on the floor, scanning from the back-left corner
 * of the kitchen (used when an item is added with the keyboard instead of being dragged).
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
      const center = { x: round(x), z: round(z) };
      const { placement, y } = placementAt(content, probe, center);
      if (placement === Placement.OK && y === 0) return center;
    }
  }
  return null;
}

/**
 * The element replaced by a resized copy (other width, depth or height). When the top of
 * a table or a cabinet moves, the small objects on it move up or down with it.
 */
export function replaceWithStack(content, index, next) {
  const before = content.elements[index];
  const carried = new Set(stackOn(content.elements, index));
  const dy = carried.size ? surfaceTop(next) - surfaceTop(before) : 0;
  return {
    ...content,
    elements: content.elements.map((other, i) => {
      if (i === index) return next;
      if (!carried.has(i) || dy === 0) return other;
      return {
        ...other,
        position: { ...other.position, y: round(other.position.y + dy) },
      };
    }),
  };
}
