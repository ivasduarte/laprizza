import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FALLBACK_TEXTURE,
  TEXTURE_BY_MODEL,
  TEXTURE_BY_TYPE,
  WALL_TEXTURE,
  elementMaterial,
  floorMaterial,
} from '../../src/features/visualization3d/scene-textures.js';
import { isCameraPositionAllowed } from '../../src/features/visualization3d/camera-view.js';
import {
  PART_MATERIALS,
  PARTS_BY_TYPE,
} from '../../src/features/visualization3d/assembly-line-parts.js';
import {
  WALL_TILE,
  defaultWallMaterial,
  wallPartMaterial,
  wallTileOf,
} from '../../src/features/visualization3d/kitchen-walls.js';
import { DEFAULT_ASSEMBLY_LINE_CONTENT } from '../../src/features/assembly-line-configuration/default-assembly-line.js';

const slugOf = (spec) => /\/textures\/([^/]+)\//.exec(spec.colorMap)[1];

const SCRIPT_TEXTURES = [
  'blue_metal_plate',
  'rubber_tiles',
  'wood_table_001',
  'metal_plate',
  'polystyrene',
  'red_brick',
  'rock_wall_08',
  'tiled_floor_001',
  'beige_wall_001',
  'patterned_brick_wall_03',
  'dark_wood',
];

describe('scene textures (VIS04)', () => {
  it('keeps the JSON material when it has a colour map', () => {
    const material = { colorMap: '/textures/rock_wall_08/diffuse.jpg' };
    assert.equal(elementMaterial({ type: 'equipment', material }), material);
  });

  it('textures elements without a JSON colour map, keeping the JSON properties', () => {
    const spec = elementMaterial({
      type: 'robotic-arm',
      material: { roughness: 0.4 },
    });
    assert.equal(spec.colorMap, '/textures/polystyrene/diffuse.jpg');
    assert.ok(spec.normalMap && spec.roughnessMap);
    assert.equal(spec.roughness, 0.4);
    assert.equal(
      elementMaterial({ type: 'unknown' }).colorMap,
      `/textures/${FALLBACK_TEXTURE}/diffuse.jpg`
    );
  });

  it('uses the texture of the furniture model before the one of the type', () => {
    assert.equal(
      elementMaterial({ type: 'decoration', model: 'fridge' }).colorMap,
      '/textures/polystyrene/diffuse.jpg'
    );
  });

  it('textures the floor by default, sized from the kitchen', () => {
    const spec = floorMaterial(undefined, { width: 10, length: 15 });
    assert.equal(spec.colorMap, '/textures/tiled_floor_001/diffuse.jpg');
    assert.deepEqual(spec.repeat, { x: 6.67, y: 10 });
  });

  it('only uses textures downloaded by the download script', () => {
    for (const slug of [
      ...Object.values(TEXTURE_BY_TYPE),
      ...Object.values(TEXTURE_BY_MODEL),
      FALLBACK_TEXTURE,
      WALL_TEXTURE,
    ])
      assert.ok(SCRIPT_TEXTURES.includes(slug), slug);
  });
});

describe('assembly line parts and walls (VIS04)', () => {
  it('textures every part with a downloaded texture and a normal or roughness map', () => {
    for (const spec of Object.values(PART_MATERIALS)) {
      assert.ok(SCRIPT_TEXTURES.includes(slugOf(spec)), spec.colorMap);
      assert.ok(spec.normalMap && spec.roughnessMap);
    }
  });

  it('only uses known part roles in the models', () => {
    for (const roles of Object.values(PARTS_BY_TYPE))
      for (const role of roles) assert.ok(PART_MATERIALS[role], role);
  });

  it('proposes brick walls and repeats each texture at its real size', () => {
    assert.equal(slugOf(defaultWallMaterial()), 'patterned_brick_wall_03');
    assert.equal(wallTileOf(defaultWallMaterial()), 1);
    assert.equal(
      wallTileOf({ colorMap: '/textures/beige_wall_001/diffuse.jpg' }),
      3
    );
    assert.equal(
      wallTileOf({ colorMap: 'https://example.com/wall.jpg' }),
      WALL_TILE
    );
    assert.equal(wallTileOf(undefined), WALL_TILE);
  });

  it('continues the wall texture from the lower part into the upper part', () => {
    const wall = { length: 10, height: 3 };
    const lower = wallPartMaterial(undefined, wall, 0, 0.35);
    const upper = wallPartMaterial(undefined, wall, 0.35, 3);
    // 1 m mosaic tile: 10 repetitions along 10 m, the same scale on both parts
    assert.deepEqual(lower.repeat, { x: 10, y: 0.35 });
    assert.deepEqual(lower.offset, { x: 0, y: 0 });
    assert.deepEqual(upper.repeat, { x: 10, y: 2.65 });
    // the upper part starts where the lower part ends
    assert.equal(upper.offset.y, lower.repeat.y);
  });

  it('spreads a JSON repeat over the whole wall', () => {
    const spec = { ...defaultWallMaterial(), repeat: { x: 4, y: 2 } };
    const wall = { length: 8, height: 4 };
    const lower = wallPartMaterial(spec, wall, 0, 1);
    const upper = wallPartMaterial(spec, wall, 1, 4);
    assert.deepEqual(lower.repeat, { x: 4, y: 0.5 });
    assert.deepEqual(upper.repeat, { x: 4, y: 1.5 });
    assert.equal(upper.offset.y, 0.5);
  });

  it('gives the default line arms the industrial orange, without high metalness', () => {
    const elements = DEFAULT_ASSEMBLY_LINE_CONTENT.elements;
    for (const arm of elements.filter((e) => e.type === 'robotic-arm'))
      assert.equal(arm.material.color, '#e8731a');
    for (const element of elements)
      assert.ok((element.material.metalness ?? 0) <= 0.3, element.id);
    for (const element of elements)
      assert.ok(SCRIPT_TEXTURES.includes(slugOf(element.material)), element.id);
  });
});

describe('camera obstacles (VIS07)', () => {
  const box = { min: { x: 0, y: 0, z: 0 }, max: { x: 1, y: 2, z: 1 } };

  it('rejects a position inside an object', () => {
    assert.equal(
      isCameraPositionAllowed({ x: 0.5, y: 1, z: 0.5 }, [box]),
      false
    );
  });

  it('accepts a position outside every object', () => {
    assert.equal(isCameraPositionAllowed({ x: 3, y: 1, z: 0.5 }, [box]), true);
    assert.equal(
      isCameraPositionAllowed({ x: 0.5, y: 2.5, z: 0.5 }, [box]),
      true
    );
  });

  it('rejects a position under the minimum height', () => {
    assert.equal(isCameraPositionAllowed({ x: 5, y: 0.1, z: 5 }, []), false);
  });
});
