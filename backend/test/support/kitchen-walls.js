/** Textures of the walls in the test contents (every object needs textures, VIS04). */
export const WALL_MATERIAL = Object.freeze({
  colorMap: '/textures/patterned_brick_wall_03/diffuse.jpg',
  normalMap: '/textures/patterned_brick_wall_03/normal.jpg',
  roughnessMap: '/textures/patterned_brick_wall_03/rough.jpg',
});

/** The four walls around the floor of a kitchen (inner faces on the floor edges). */
export function perimeterWalls({ width, length, height }, thickness = 0.2) {
  const x = Math.round((width / 2 + thickness / 2) * 1000) / 1000;
  const z = Math.round((length / 2 + thickness / 2) * 1000) / 1000;
  const wall = (id, start, end) => ({
    id,
    start,
    end,
    thickness,
    height,
    material: { ...WALL_MATERIAL },
  });
  return [
    wall('wall-back', { x: -x, z: -z }, { x, z: -z }),
    wall('wall-right', { x, z: -z }, { x, z }),
    wall('wall-front', { x, z }, { x: -x, z }),
    wall('wall-left', { x: -x, z }, { x: -x, z: -z }),
  ];
}

/** A kitchen content with the perimeter walls of its dimensions. */
export const withWalls = (content) => ({ ...content, walls: perimeterWalls(content.dimensions) });
