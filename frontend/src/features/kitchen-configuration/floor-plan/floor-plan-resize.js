import { GRID_STEP, kitchenOutline } from './floor-plan-geometry.js';

/**
 * Resizing the kitchen on the 2D plan by dragging its walls, like the edges and corners of
 * an app window: the dragged side moves, the opposite side stays where it is.
 *
 * The JSON keeps the origin at the centre of the floor, so after a resize everything that
 * must stay in place in the room (elements, inside walls, the assembly line) is shifted by
 * the move of the centre. The four walls around the floor (the ids proposed for a new
 * kitchen) follow the new floor edges.
 */

/** Smallest and largest floor side (metres); the back end refuses more than 50. */
export const MIN_SIDE = 1;
export const MAX_SIDE = 50;

/** Ids of the walls around the floor, which follow its edges. */
export const PERIMETER_IDS = Object.freeze([
  'wall-back',
  'wall-right',
  'wall-front',
  'wall-left',
]);

/** Sides of the floor that can be dragged (corners drag two of them). */
export const Edge = Object.freeze({
  LEFT: 'left',
  RIGHT: 'right',
  BACK: 'back',
  FRONT: 'front',
});

const round = (value) => Math.round(value * 1000) / 1000;
const snap = (value) => Math.round(value / GRID_STEP) * GRID_STEP;
const clampSide = (value) => Math.min(MAX_SIDE, Math.max(MIN_SIDE, value));

/**
 * Floor outline after dragging `edges` by (dx, dz) metres (in steps of the grid), with
 * each side kept between MIN_SIDE and MAX_SIDE and the opposite edges fixed.
 *
 * @param {{width: number, length: number}} dimensions - current size.
 * @param {string[]} edges - dragged sides (Edge values); two of them for a corner.
 * @returns {{minX: number, maxX: number, minZ: number, maxZ: number}}
 */
export function resizedOutline(dimensions, edges, dx, dz) {
  const box = { ...kitchenOutline(dimensions) };
  const has = (edge) => edges.includes(edge);
  if (has(Edge.RIGHT))
    box.maxX = box.minX + clampSide(dimensions.width + snap(dx));
  if (has(Edge.LEFT))
    box.minX = box.maxX - clampSide(dimensions.width - snap(dx));
  if (has(Edge.FRONT))
    box.maxZ = box.minZ + clampSide(dimensions.length + snap(dz));
  if (has(Edge.BACK))
    box.minZ = box.maxZ - clampSide(dimensions.length - snap(dz));
  return box;
}

const shiftPoint = (point, sx, sz) => ({
  ...point,
  x: round((Number(point?.x) || 0) + sx),
  z: round((Number(point?.z) || 0) + sz),
});

/** A wall around the floor rebuilt on the new edges, keeping its thickness, height and material. */
function perimeterWall(wall, width, length) {
  const x = round(width / 2 + wall.thickness / 2);
  const z = round(length / 2 + wall.thickness / 2);
  const ends = {
    'wall-back': [
      { x: -x, z: -z },
      { x, z: -z },
    ],
    'wall-right': [
      { x, z: -z },
      { x, z },
    ],
    'wall-front': [
      { x, z },
      { x: -x, z },
    ],
    'wall-left': [
      { x: -x, z },
      { x: -x, z: -z },
    ],
  }[wall.id];
  return { ...wall, start: ends[0], end: ends[1] };
}

/**
 * The content with the floor resized to `outline` (given in the current frame).
 * Width and length change; the height does not.
 */
export function resizeKitchen(content, outline) {
  const width = round(outline.maxX - outline.minX);
  const length = round(outline.maxZ - outline.minZ);
  // The new centre becomes the origin: everything moves by minus its offset.
  const sx = -(outline.minX + outline.maxX) / 2;
  const sz = -(outline.minZ + outline.maxZ) / 2;

  const next = {
    ...content,
    dimensions: { ...content.dimensions, width, length },
    elements: content.elements.map((element) => ({
      ...element,
      position: shiftPoint(element.position, sx, sz),
    })),
  };
  if (Array.isArray(content.walls)) {
    next.walls = content.walls.map((wall) =>
      PERIMETER_IDS.includes(wall?.id) && wall.thickness > 0
        ? perimeterWall(wall, width, length)
        : {
            ...wall,
            start: shiftPoint(wall.start, sx, sz),
            end: shiftPoint(wall.end, sx, sz),
          }
    );
  }
  if (content.assemblyLine?.position) {
    next.assemblyLine = {
      ...content.assemblyLine,
      position: shiftPoint(content.assemblyLine.position, sx, sz),
    };
  }
  return next;
}

/** Whether the outline is a different size from the current kitchen. */
export const outlineChanged = (dimensions, outline) =>
  round(outline.maxX - outline.minX) !== round(dimensions.width) ||
  round(outline.maxZ - outline.minZ) !== round(dimensions.length);
