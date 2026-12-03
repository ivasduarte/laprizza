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

const isPerimeter = (wall) =>
  PERIMETER_IDS.includes(wall?.id) && wall.thickness > 0;

/**
 * A wall around the floor rebuilt on the edges of `box` (inner face on the edge), keeping
 * its thickness, height and material.
 */
function perimeterWall(wall, box) {
  const half = wall.thickness / 2;
  const [x1, x2] = [round(box.minX - half), round(box.maxX + half)];
  const [z1, z2] = [round(box.minZ - half), round(box.maxZ + half)];
  const ends = {
    'wall-back': [
      { x: x1, z: z1 },
      { x: x2, z: z1 },
    ],
    'wall-right': [
      { x: x2, z: z1 },
      { x: x2, z: z2 },
    ],
    'wall-front': [
      { x: x2, z: z2 },
      { x: x1, z: z2 },
    ],
    'wall-left': [
      { x: x1, z: z2 },
      { x: x1, z: z1 },
    ],
  }[wall.id];
  return { ...wall, start: ends[0], end: ends[1] };
}

const centredBox = ({ width, length }) => ({
  minX: -width / 2,
  maxX: width / 2,
  minZ: -length / 2,
  maxZ: length / 2,
});

/**
 * The walls with the four walls around the floor moved to the edges of `outline` (same
 * frame), for drawing them while a side is dragged. Other walls do not change.
 */
export function wallsAround(walls, outline) {
  return (walls ?? []).map((wall) =>
    isPerimeter(wall) ? perimeterWall(wall, outline) : wall
  );
}

const close = (a, b) => Math.abs(a - b) < 1e-3;
const samePoint = (a, b) =>
  close(Number(a?.x), b.x) && close(Number(a?.z), b.z);

/**
 * After the dimensions were typed in the JSON: the four walls around the floor that still
 * stood around the previous floor follow the new size, centred like the floor, and the
 * ones as high as the previous kitchen follow its new height. Walls moved by hand are
 * left alone. Returns the new content, or null when nothing has to change.
 *
 * @param {object} content - content with the new dimensions.
 * @param {{width: number, length: number, height: number}} previous - dimensions before.
 */
export function followDimensions(content, previous) {
  const now = content.dimensions;
  if (!Array.isArray(content.walls) || !previous) return null;
  const before = centredBox(previous);
  const after = centredBox(now);
  let changed = false;
  const walls = content.walls.map((wall) => {
    if (!isPerimeter(wall)) return wall;
    const old = perimeterWall(wall, before);
    if (!samePoint(wall.start, old.start) || !samePoint(wall.end, old.end))
      return wall;
    const moved = perimeterWall(wall, after);
    const height =
      close(wall.height, previous.height) && now.height > 0
        ? now.height
        : wall.height;
    if (
      !samePoint(wall.start, moved.start) ||
      !samePoint(wall.end, moved.end) ||
      height !== wall.height
    ) {
      changed = true;
    }
    return { ...moved, height };
  });
  return changed ? { ...content, walls } : null;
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
      isPerimeter(wall)
        ? perimeterWall(wall, centredBox({ width, length }))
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
