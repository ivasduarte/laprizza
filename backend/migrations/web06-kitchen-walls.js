const COLLECTION = 'kitchen configurations';

/** Same textures as the walls of the 3D viewer before they came from the JSON. */
const WALL_MATERIAL = {
  colorMap: '/textures/beige_wall_001/diffuse.jpg',
  normalMap: '/textures/beige_wall_001/normal.jpg',
  roughnessMap: '/textures/beige_wall_001/rough.jpg',
};
const THICKNESS = 0.2;

/**
 * The four walls the viewer used to draw, as high as the kitchen, with their inner faces
 * on the floor edges (the centre lines half a thickness outside the floor).
 */
function perimeterWalls({ width, length, height }) {
  const x = Math.round((width / 2 + THICKNESS / 2) * 1000) / 1000;
  const z = Math.round((length / 2 + THICKNESS / 2) * 1000) / 1000;
  const wall = (id, start, end) => ({
    id,
    start,
    end,
    thickness: THICKNESS,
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

/**
 * The walls are now part of the kitchen JSON and required (VIS04). Every stored
 * configuration without walls gets the four walls the viewer drew before, so nothing
 * changes on screen and every configuration stays valid.
 */
export const up = async (db) => {
  const configurations = db.collection(COLLECTION);
  const cursor = configurations.find(
    { 'content.walls': { $exists: false } },
    { projection: { 'content.dimensions': 1 } },
  );
  for await (const { _id, content } of cursor) {
    const dimensions = content?.dimensions;
    if (!(dimensions?.width > 0 && dimensions?.length > 0 && dimensions?.height > 0)) continue;
    await configurations.updateOne(
      { _id, 'content.walls': { $exists: false } },
      { $set: { 'content.walls': perimeterWalls(dimensions) } },
    );
  }
};

/** Removes only the walls this migration added (the generated ids), keeping custom walls. */
export const down = async (db) => {
  await db.collection(COLLECTION).updateMany(
    { 'content.walls.id': 'wall-back', 'content.walls': { $size: 4 } },
    { $unset: { 'content.walls': '' } },
  );
};
