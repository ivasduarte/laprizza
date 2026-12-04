const COLLECTION = 'kitchen configurations';

const textureMaterial = (slug) => ({
  colorMap: `/textures/${slug}/diffuse.jpg`,
  normalMap: `/textures/${slug}/normal.jpg`,
  roughnessMap: `/textures/${slug}/rough.jpg`,
});

/** Default wall material before (plaster) and after (exposed brick). */
const PLASTER = textureMaterial('beige_wall_001');
const BRICK = textureMaterial('patterned_brick_wall_03');

/**
 * Replaces `from` by `to` in every wall whose material is exactly `from` (the default one,
 * without colour, roughness or repeat), so walls with a material chosen by hand keep it.
 * Runs after web06-kitchen-walls (file names are applied in alphabetical order).
 */
async function swapWallMaterial(db, from, to) {
  await db
    .collection(COLLECTION)
    .updateMany(
      { 'content.walls.material': from },
      { $set: { 'content.walls.$[wall].material': to } },
      { arrayFilters: [{ 'wall.material': from }] },
    );
}

/** VIS04: the default walls become exposed brick (a plaster wall looked like flat paint). */
export const up = (db) => swapWallMaterial(db, PLASTER, BRICK);

export const down = (db) => swapWallMaterial(db, BRICK, PLASTER);
