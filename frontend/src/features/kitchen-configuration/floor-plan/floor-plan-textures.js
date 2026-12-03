import {
  FLOOR_TEXTURE,
  WALL_TEXTURE,
  elementMaterial,
  textureMaterial,
} from '../../visualization3d/scene-textures.js';

/** Color map of a JSON wall (the default wall texture when it has none). */
const wallHref = (wall) =>
  wall?.material?.colorMap ?? textureMaterial(WALL_TEXTURE).colorMap;

/** Size (meters) of one repetition of a texture on the plan. */
const OBJECT_TILE = 1;
const WALL_TILE = 1.5;
const FLOOR_TILE = 1.5;

/** SVG-safe pattern id for a texture URL. */
export const patternId = (prefix, url) =>
  `${prefix}-${url.replace(/[^A-Za-z0-9]/g, '_')}`;

/**
 * Texture patterns of the plan: the floor of the configuration (with its repeat), the
 * color map of every JSON wall and of every element (from its JSON material,
 * or the texture the 3D viewer would use).
 *
 * @returns {{floor: object, elements: Map<string, object>}} each with the
 *   pattern `id`, the image `href` and the `size` of one repetition.
 */
export function planPatterns(prefix, content) {
  const { width, length } = content.dimensions;
  const floorSpec = content.floor?.material;
  const floorHref =
    floorSpec?.colorMap ?? textureMaterial(FLOOR_TEXTURE).colorMap;
  const repeatX = floorSpec?.colorMap ? floorSpec?.repeat?.x : undefined;
  const repeatY = floorSpec?.colorMap ? floorSpec?.repeat?.y : undefined;
  const floor = {
    id: `${prefix}-floor`,
    href: floorHref,
    width: repeatX > 0 ? width / repeatX : FLOOR_TILE,
    height: repeatY > 0 ? length / repeatY : FLOOR_TILE,
  };
  const elements = new Map();
  for (const wall of content.walls ?? []) {
    const href = wallHref(wall);
    if (!elements.has(href)) {
      elements.set(href, {
        id: patternId(prefix, href),
        href,
        width: WALL_TILE,
        height: WALL_TILE,
      });
    }
  }
  for (const element of content.elements) {
    const href = elementMaterial(element)?.colorMap;
    if (href && !elements.has(href)) {
      elements.set(href, {
        id: patternId(prefix, href),
        href,
        width: OBJECT_TILE,
        height: OBJECT_TILE,
      });
    }
  }
  return { floor, elements };
}

/** Pattern id of the texture of an element (see planPatterns), or null. */
export function elementPatternId(prefix, element) {
  const href = elementMaterial(element)?.colorMap;
  return href ? patternId(prefix, href) : null;
}

/** Pattern id of the texture of a JSON wall (see planPatterns). */
export const wallPatternId = (prefix, wall) =>
  patternId(prefix, wallHref(wall));
