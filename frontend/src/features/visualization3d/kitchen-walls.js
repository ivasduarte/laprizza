import {
  WALL_TEXTURE,
  textureMaterial,
  withTexture,
} from './scene-textures.js';

/**
 * Walls of the kitchen (VIS04), read from the configuration JSON (`content.walls`): each
 * wall is a straight segment seen from above, its centre line from `start` to `end` on the
 * floor (x, z in metres, origin at the floor centre), built as a box with its `thickness`
 * and `height`.
 */

/** Default thickness of the walls proposed for a new kitchen (metres). */
export const DEFAULT_WALL_THICKNESS = 0.2;

/** Height kept by a wall that is cut away (Sims-like "cutaway" view), in metres. */
export const CUTAWAY_HEIGHT = 0.35;

/** Real size (metres) of one repetition of a wall texture whose size is not known. */
export const WALL_TILE = 3;

/**
 * Real size (metres) of one repetition of each wall texture, from the size of the scan on
 * Poly Haven, so bricks and plaster keep their real size on walls of any length.
 */
export const WALL_TILE_BY_TEXTURE = Object.freeze({
  beige_wall_001: 3,
  patterned_brick_wall_03: 1, // mosaic of small tiles: about 40 per metre
});

const textureSlug = (material) =>
  /\/textures\/([^/]+)\//.exec(material?.colorMap ?? '')?.[1];

/** Size of one repetition of the colour map of a wall material (WALL_TILE if unknown). */
export const wallTileOf = (material) =>
  WALL_TILE_BY_TEXTURE[textureSlug(material)] ?? WALL_TILE;

/** Material of the walls proposed for a new kitchen (exposed brick). */
export const defaultWallMaterial = () => textureMaterial(WALL_TEXTURE);

const round = (value) => Math.round(value * 1000) / 1000;
const round4 = (value) => Math.round(value * 10000) / 10000;

/**
 * Material of the part of a wall from `bottom` to `top` metres high. The texture is laid
 * out over the whole wall and each part shows its own slice of it (vertical repeat and
 * offset), so the lower part that stays in cutaway mode continues the pattern of the
 * upper part instead of starting it again:
 * - without a JSON `repeat`: one repetition per real size of the texture (wallTileOf),
 *   so bricks keep their size on walls of any length;
 * - with a JSON `repeat`: that repeat over the whole wall.
 */
export function wallPartMaterial(spec, { length, height }, bottom, top) {
  const textured = withTexture(spec, WALL_TEXTURE);
  const tile = wallTileOf(textured);
  const perMetre = {
    x: textured.repeat ? textured.repeat.x / length : 1 / tile,
    y: textured.repeat ? textured.repeat.y / height : 1 / tile,
  };
  return {
    ...textured,
    repeat: {
      x: Math.max(0.1, round4(length * perMetre.x)),
      y: Math.max(0.01, round4((top - bottom) * perMetre.y)),
    },
    offset: { x: 0, y: round4(bottom * perMetre.y) },
  };
}

/**
 * The four walls around the floor of a kitchen, as high as the kitchen. Their inner faces
 * follow the floor edges, so the centre lines are half a thickness outside the floor
 * (the back end accepts that).
 */
export function perimeterWalls(
  { width, length, height },
  thickness = DEFAULT_WALL_THICKNESS
) {
  const x = round(width / 2 + thickness / 2);
  const z = round(length / 2 + thickness / 2);
  const wall = (id, start, end) => ({
    id,
    start,
    end,
    thickness,
    height,
    material: defaultWallMaterial(),
  });
  return [
    wall('wall-back', { x: -x, z: -z }, { x, z: -z }),
    wall('wall-right', { x, z: -z }, { x, z }),
    wall('wall-front', { x, z }, { x: -x, z }),
    wall('wall-left', { x: -x, z }, { x: -x, z: -z }),
  ];
}

const number = (value) =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0;

/** Whether a JSON wall can be drawn (numbers, a length and a size greater than 0). */
export function isDrawableWall(wall) {
  if (!wall?.start || !wall?.end) return false;
  const length = Math.hypot(
    number(wall.end.x) - number(wall.start.x),
    number(wall.end.z) - number(wall.start.z)
  );
  return length > 0 && number(wall.thickness) > 0 && number(wall.height) > 0;
}

/**
 * Box of a wall: centre, rotation around y and size [length, height, thickness]. The box
 * is longer than the segment by one thickness, so two walls that meet at an end close the
 * corner.
 */
export function wallBox(wall) {
  const sx = number(wall.start.x);
  const sz = number(wall.start.z);
  const dx = number(wall.end.x) - sx;
  const dz = number(wall.end.z) - sz;
  const length = Math.hypot(dx, dz);
  return {
    center: { x: sx + dx / 2, z: sz + dz / 2 },
    // The box length runs along local x; turning by -atan2(dz, dx) aligns it with the wall.
    rotationY: -Math.atan2(dz, dx),
    length: length + wall.thickness,
    thickness: wall.thickness,
    height: wall.height,
  };
}

/** Corners of a wall seen from above (oriented rectangle), for the 2D plan. */
export function wallCorners(wall) {
  const { center, rotationY, length, thickness } = wallBox(wall);
  const cos = Math.cos(-rotationY);
  const sin = Math.sin(-rotationY);
  return [
    [-length / 2, -thickness / 2],
    [length / 2, -thickness / 2],
    [length / 2, thickness / 2],
    [-length / 2, thickness / 2],
  ].map(([u, v]) => ({
    x: center.x + u * cos - v * sin,
    z: center.z + u * sin + v * cos,
  }));
}

/** Side of point p relative to the line a -> b (sign of the cross product). */
const side = (a, b, p) => (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);

/**
 * Walls to cut away (Sims-like), from the camera position only: the walls whose line
 * separates the camera from the centre of the floor. From outside the kitchen those are
 * the walls facing the camera, so the inside is never hidden, wherever the camera looks;
 * from inside nothing is cut.
 *
 * @param {object[]} walls - JSON walls.
 * @param {{x: number, z: number}} camera - camera position on the floor plane.
 * @param {{x: number, z: number}} [centre] - centre of the floor (the kitchen origin).
 * @returns {Set<string>} ids of the walls to lower.
 */
export function wallsToCut(walls, camera, centre = { x: 0, z: 0 }) {
  const cut = new Set();
  for (const wall of walls) {
    if (!isDrawableWall(wall)) continue;
    const cameraSide = side(wall.start, wall.end, camera);
    const centreSide = side(wall.start, wall.end, centre);
    if (cameraSide * centreSide < 0) cut.add(wall.id);
  }
  return cut;
}
