import { textureMaterial } from './scene-textures.js';

/**
 * Materials of the secondary parts of the assembly line models (VIS04).
 *
 * The JSON material of an element textures its body (the counter cabinet, the arm links,
 * the belt...). The other parts of the model use a fixed material, so that one element is
 * not drawn with a single texture: steel trims, dark rubber joints, raw dough crusts,
 * the soot of the oven mouth and the stone base of the oven. Every part is still a
 * Poly Haven texture from public/textures (no surface without a texture); `color`
 * tints a neutral texture (polystyrene is almost white, so it takes the tint as is).
 */
export const Part = Object.freeze({
  TRIM: 'trim',
  RUBBER: 'rubber',
  DOUGH: 'dough',
  SOOT: 'soot',
  STONE: 'stone',
});

const tinted = (slug, properties) =>
  Object.freeze({ ...textureMaterial(slug), ...properties });

/** Material of each part role. Module constants, so the resolved materials stay stable. */
export const PART_MATERIALS = Object.freeze({
  [Part.TRIM]: tinted('polystyrene', {
    color: '#a7adb5',
    metalness: 0.55,
    roughness: 0.4,
  }),
  [Part.RUBBER]: tinted('rubber_tiles', { roughness: 0.85 }),
  [Part.DOUGH]: tinted('polystyrene', { color: '#e3c48d', roughness: 0.85 }),
  [Part.SOOT]: tinted('rubber_tiles', { color: '#4a3024', roughness: 0.95 }),
  [Part.STONE]: tinted('rock_wall_08', { roughness: 0.95 }),
});

/** Part roles used by each assembly line model. */
export const PARTS_BY_TYPE = Object.freeze({
  counter: [Part.TRIM],
  'receiving-platform': [],
  'crust-dispenser': [Part.TRIM, Part.DOUGH],
  'conveyor-belt': [Part.TRIM],
  'robotic-arm': [Part.TRIM, Part.RUBBER],
  'wood-fired-oven': [Part.STONE, Part.SOOT],
});
