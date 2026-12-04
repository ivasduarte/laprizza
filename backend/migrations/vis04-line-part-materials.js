const COLLECTION = 'assembly line configurations';

const textureMaterial = (slug) => ({
  colorMap: `/textures/${slug}/diffuse.jpg`,
  normalMap: `/textures/${slug}/normal.jpg`,
  roughnessMap: `/textures/${slug}/rough.jpg`,
});

const BLUE_STEEL = textureMaterial('blue_metal_plate');

/**
 * Default materials of the line components, before and after (VIS04). At a metalness of
 * 0.6-0.7 the blue plate reflected the environment and looked white; the arms become
 * industrial orange. Only materials exactly equal to an old default are replaced, so a
 * material chosen by hand is kept (MongoDB compares embedded documents field by field and
 * in order, which is the order the SPA and the defaults write them). The counter keeps
 * its `repeat`. The arms had two defaults (blue plate, then polystyrene); `down` restores
 * polystyrene.
 */
const SWAPS = [
  {
    type: 'counter',
    from: { ...BLUE_STEEL, metalness: 0.6, repeat: { x: 6, y: 1 } },
    to: { ...BLUE_STEEL, metalness: 0.3, repeat: { x: 6, y: 1 } },
  },
  {
    type: 'crust-dispenser',
    from: { ...textureMaterial('metal_plate'), metalness: 0.7 },
    to: { ...BLUE_STEEL, metalness: 0.3 },
  },
  {
    type: 'robotic-arm',
    from: { ...BLUE_STEEL, metalness: 0.6 },
    to: { ...textureMaterial('polystyrene'), color: '#e8731a', metalness: 0.1, roughness: 0.5 },
  },
  {
    type: 'robotic-arm',
    from: textureMaterial('polystyrene'),
    to: { ...textureMaterial('polystyrene'), color: '#e8731a', metalness: 0.1, roughness: 0.5 },
  },
];

async function swap(db, from, to, type) {
  const match = { type, material: from };
  await db
    .collection(COLLECTION)
    .updateMany(
      { 'content.elements': { $elemMatch: match } },
      { $set: { 'content.elements.$[element].material': to } },
      { arrayFilters: [{ 'element.type': type, 'element.material': from }] },
    );
}

export const up = async (db) => {
  for (const { type, from, to } of SWAPS) await swap(db, from, to, type);
};

export const down = async (db) => {
  const restored = new Set();
  for (const { type, from, to } of [...SWAPS].reverse()) {
    const key = `${type}:${JSON.stringify(to)}`;
    if (restored.has(key)) continue;
    restored.add(key);
    await swap(db, to, from, type);
  }
};
