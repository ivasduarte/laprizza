import { footprint, yRotation } from './floor-plan-geometry.js';
import { sizeOf } from './floor-plan-stacking.js';

/**
 * Resizing an object on the plan: its sides are dragged in its own frame (turned with it),
 * the opposite side stays where it is, and the size goes in steps of SIZE_STEP.
 * The height is set by a number field.
 */

export const SIZE_STEP = 0.05;
export const MIN_SIZE = 0.2;
export const MAX_SIZE = 50;

/** Sides of an object in its own frame: right/left (x), front/back (z, front = +z). */
export const Side = Object.freeze({
  RIGHT: 'right',
  LEFT: 'left',
  FRONT: 'front',
  BACK: 'back',
});

const round = (value) => Math.round(value * 1000) / 1000;
const snap = (value) => Math.round(value / SIZE_STEP) * SIZE_STEP;
const clampSize = (value) => Math.min(MAX_SIZE, Math.max(MIN_SIZE, value));

const angleOf = (element) => (yRotation(element) * Math.PI) / 180;

/** A plan point in the frame of the element (u along its width, v along its depth). */
export function toLocal(element, point) {
  const a = angleOf(element);
  const dx = point.x - element.position.x;
  const dz = point.z - element.position.z;
  return {
    u: dx * Math.cos(a) - dz * Math.sin(a),
    v: dx * Math.sin(a) + dz * Math.cos(a),
  };
}

/** A point of the frame of the element, on the plan. */
export function toPlan(element, u, v) {
  const a = angleOf(element);
  return {
    x: element.position.x + u * Math.cos(a) + v * Math.sin(a),
    z: element.position.z - u * Math.sin(a) + v * Math.cos(a),
  };
}

/**
 * Size and centre after dragging `sides` by (du, dv) in the frame of the element.
 *
 * @returns {{width: number, depth: number, center: {x: number, z: number}}}
 */
export function resizedFootprint(element, sides, du, dv) {
  const { width, depth } = footprint(element);
  let [left, right, back, front] = [
    -width / 2,
    width / 2,
    -depth / 2,
    depth / 2,
  ];
  if (sides.includes(Side.RIGHT)) right = left + clampSize(snap(width + du));
  if (sides.includes(Side.LEFT)) left = right - clampSize(snap(width - du));
  if (sides.includes(Side.FRONT)) front = back + clampSize(snap(depth + dv));
  if (sides.includes(Side.BACK)) back = front - clampSize(snap(depth - dv));
  const center = toPlan(element, (left + right) / 2, (back + front) / 2);
  return {
    width: round(right - left),
    depth: round(front - back),
    center: { x: round(center.x), z: round(center.z) },
  };
}

/** Copy of the element with another footprint (and centre): its scale follows. */
export function withFootprint(element, { width, depth, center }) {
  const now = footprint(element);
  const sx = element.scale?.x || 1;
  const sz = element.scale?.z || 1;
  return {
    ...element,
    position: { ...element.position, ...(center ?? {}) },
    scale: {
      ...element.scale,
      x: round((width / now.width) * sx),
      z: round((depth / now.depth) * sz),
    },
  };
}

/** Copy of the element with another height (metres): its scale follows. */
export function withHeight(element, height) {
  const { unitY } = sizeOf(element);
  return {
    ...element,
    scale: { ...element.scale, y: round(clampSize(height) / unitY) },
  };
}

/** Handles of the selected object: [sides, u, v] at its corners and side middles. */
export function objectHandles(element) {
  const { width, depth } = footprint(element);
  const [w, d] = [width / 2, depth / 2];
  return [
    { sides: [Side.RIGHT], u: w, v: 0 },
    { sides: [Side.LEFT], u: -w, v: 0 },
    { sides: [Side.FRONT], u: 0, v: d },
    { sides: [Side.BACK], u: 0, v: -d },
    { sides: [Side.FRONT, Side.RIGHT], u: w, v: d },
    { sides: [Side.FRONT, Side.LEFT], u: -w, v: d },
    { sides: [Side.BACK, Side.RIGHT], u: w, v: -d },
    { sides: [Side.BACK, Side.LEFT], u: -w, v: -d },
  ].map((handle) => ({
    ...handle,
    point: toPlan(element, handle.u, handle.v),
  }));
}
