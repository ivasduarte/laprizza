import {
  TEXTURE_BY_MODEL,
  TEXTURE_BY_TYPE,
  textureMaterial,
} from '../../visualization3d/scene-textures.js';

/**
 * Catalogue of the floor plan ("buy mode"): the kitchen objects the 3D viewer can build.
 * Each item already has a real size (metres) and textures, so a dropped item is valid
 * for the back end (every object needs textures, VIS04/WEB04).
 *
 * `labelKey` is under kitchenConfig.plan.items. The oven is the procedural `equipment`
 * (2 x 2 m at unit scale); the others are kitchen furniture built at the size of `scale`.
 */
const item = (key, type, scale, model) => ({
  key,
  type,
  ...(model ? { model } : {}),
  scale,
  material: textureMaterial(
    model ? TEXTURE_BY_MODEL[model] : TEXTURE_BY_TYPE[type]
  ),
  labelKey: `kitchenConfig.plan.items.${key}`,
});

export const CATALOG = Object.freeze([
  item('oven', 'equipment', { x: 0.75, y: 0.75, z: 0.75 }),
  item('work-table', 'tool', { x: 1.5, y: 0.9, z: 0.7 }, 'work-table'),
  item('fridge', 'decoration', { x: 0.8, y: 2, z: 0.7 }, 'fridge'),
  item('shelves', 'decoration', { x: 1, y: 1.8, z: 0.4 }, 'shelves'),
  item('cabinet', 'decoration', { x: 1, y: 0.9, z: 0.6 }, 'cabinet'),
  item(
    'ingredient-bins',
    'tool',
    { x: 1.2, y: 0.9, z: 0.6 },
    'ingredient-bins'
  ),
  item('dough-trays', 'tool', { x: 0.6, y: 1.2, z: 0.5 }, 'dough-trays'),
]);

export const catalogItem = (key) =>
  CATALOG.find((entry) => entry.key === key) ?? null;

/** Catalogue label of an element (by model, then by type), or null for other elements. */
export function catalogLabelKey(element) {
  const match =
    CATALOG.find((entry) => entry.model && entry.model === element?.model) ??
    CATALOG.find(
      (entry) => !entry.model && !element?.model && entry.type === element?.type
    );
  return match?.labelKey ?? null;
}
