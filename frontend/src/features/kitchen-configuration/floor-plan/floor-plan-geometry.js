import {
  isDrawableWall,
  wallCorners,
} from '../../visualization3d/kitchen-walls.js';

/**
 * Geometry of the 2D floor plan (WEB06 correction): the kitchen seen from above.
 *
 * The plan uses the kitchen frame of the 3D viewer and of the back end (bounds.domain.js):
 * origin at the centre of the floor, x from -width/2 to width/2 and z from -length/2 to
 * length/2. On screen, x goes right and z goes down. Only the rotation around y matters
 * from above; it is in degrees, like in the JSON.
 */

/** Grid of the plan, in metres. Elements snap their outline to it (Sims-like building). */
export const GRID_STEP = 0.5;

/** Below this (metres), two outlines that only touch do not overlap. */
const EPSILON = 1e-6;

/**
 * Size (metres) of the procedural shapes that are built at unit scale and then scaled
 * (kitchen-scene.jsx): the oven base is 2 x 2 m, the conveyor 1 x 0.9 m. Kitchen furniture
 * with a `model` is built at the size given by `scale`, like any other element.
 */
const UNIT_FOOTPRINT = Object.freeze({
  equipment: { x: 2, z: 2 },
  'assembly-line': { x: 1, z: 0.9 },
});

const positive = (value, fallback) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : fallback;
const finite = (value) =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0;

/** Width (x) and depth (z) of an element without rotation, in metres. */
export function footprint(element) {
  const unit = element?.model
    ? { x: 1, z: 1 }
    : (UNIT_FOOTPRINT[element?.type] ?? { x: 1, z: 1 });
  return {
    width: unit.x * positive(element?.scale?.x, 1),
    depth: unit.z * positive(element?.scale?.z, 1),
  };
}

/** Rotation around y in degrees, normalised to [0, 360). */
export function yRotation(element) {
  const degrees = finite(element?.rotation?.y) % 360;
  return degrees < 0 ? degrees + 360 : degrees;
}

/** Width and depth of the box that contains the rotated footprint (any angle). */
export function rotatedExtent({ width, depth }, degrees) {
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  return { width: width * cos + depth * sin, depth: width * sin + depth * cos };
}

/** Outline seen from above (axis-aligned box) of an element at a centre (x, z). */
export function outlineAt(element, center, degrees = yRotation(element)) {
  const { width, depth } = rotatedExtent(footprint(element), degrees);
  return {
    minX: center.x - width / 2,
    maxX: center.x + width / 2,
    minZ: center.z - depth / 2,
    maxZ: center.z + depth / 2,
  };
}

/** Outline of an element where it is now. */
export function outline(element) {
  return outlineAt(element, {
    x: finite(element?.position?.x),
    z: finite(element?.position?.z),
  });
}

/** The floor of the kitchen as an outline. */
export function kitchenOutline({ width, length }) {
  return {
    minX: -width / 2,
    maxX: width / 2,
    minZ: -length / 2,
    maxZ: length / 2,
  };
}

const round = (value) => Math.round(value * 1000) / 1000;

/**
 * Centre that puts the outline corner of the element on the grid (counted from the kitchen
 * corner), so elements line up with the walls and with each other.
 */
export function snapCenter(
  element,
  center,
  dimensions,
  degrees = yRotation(element),
  step = GRID_STEP
) {
  const { width, depth } = rotatedExtent(footprint(element), degrees);
  const kitchen = kitchenOutline(dimensions);
  const snap = (value, size, origin) =>
    round(
      origin + Math.round((value - size / 2 - origin) / step) * step + size / 2
    );
  return {
    x: snap(center.x, width, kitchen.minX),
    z: snap(center.z, depth, kitchen.minZ),
  };
}

export const boxInside = (box, area) =>
  box.minX >= area.minX - EPSILON &&
  box.maxX <= area.maxX + EPSILON &&
  box.minZ >= area.minZ - EPSILON &&
  box.maxZ <= area.maxZ + EPSILON;

export const boxesOverlap = (a, b) =>
  a.minX < b.maxX - EPSILON &&
  b.minX < a.maxX - EPSILON &&
  a.minZ < b.maxZ - EPSILON &&
  b.minZ < a.maxZ - EPSILON;

/** Result of a placement: green ghost ('ok') or red ghost ('outside' / 'overlap'). */
export const Placement = Object.freeze({
  OK: 'ok',
  OUTSIDE: 'outside',
  OVERLAP: 'overlap',
});

/** Box seen from above around a JSON wall (exact for walls along x or z). */
export function wallOutline(wall) {
  if (!isDrawableWall(wall)) return null;
  const corners = wallCorners(wall);
  return {
    minX: Math.min(...corners.map((c) => c.x)),
    maxX: Math.max(...corners.map((c) => c.x)),
    minZ: Math.min(...corners.map((c) => c.z)),
    maxZ: Math.max(...corners.map((c) => c.z)),
  };
}

/**
 * Whether an outline fits: inside the kitchen, over no other element and over no wall.
 *
 * @param {{minX: number, maxX: number, minZ: number, maxZ: number}} box
 * @param {object[]} elements - every element of the kitchen.
 * @param {{width: number, length: number}} dimensions
 * @param {number} [ignoreIndex] - the element being moved (not compared with itself).
 * @param {object[]} [walls] - JSON walls of the kitchen.
 */
export function placementOf(
  box,
  elements,
  dimensions,
  ignoreIndex = -1,
  walls = []
) {
  if (!boxInside(box, kitchenOutline(dimensions))) return Placement.OUTSIDE;
  const hit =
    elements.some(
      (other, index) =>
        index !== ignoreIndex && boxesOverlap(box, outline(other))
    ) ||
    (walls ?? []).some((wall) => {
      const area = wallOutline(wall);
      return area !== null && boxesOverlap(box, area);
    });
  return hit ? Placement.OVERLAP : Placement.OK;
}

/**
 * Corners of the assembly line seen from above (VIS03): the line frame spans x from
 * -width/2 to width/2 and z from 0 to length, placed at `position` and turned by
 * `rotationY` degrees (three.js convention, like the 3D viewer).
 */
export function lineCorners({ width, length, position, rotationY = 0 }) {
  const angle = (rotationY * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [
    [-width / 2, 0],
    [width / 2, 0],
    [width / 2, length],
    [-width / 2, length],
  ].map(([u, v]) => ({
    x: position.x + u * cos + v * sin,
    z: position.z - u * sin + v * cos,
  }));
}
