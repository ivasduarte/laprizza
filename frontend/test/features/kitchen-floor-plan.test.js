import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  Placement,
  footprint,
  outline,
  outlineAt,
  placementOf,
  rotatedExtent,
  snapCenter,
} from '../../src/features/kitchen-configuration/floor-plan/floor-plan-geometry.js';
import {
  addElement,
  firstFreeSpot,
  moveElement,
  nextElementId,
  readPlanContent,
  removeElement,
  tryMove,
  tryRotate,
} from '../../src/features/kitchen-configuration/floor-plan/floor-plan-content.js';
import {
  CATALOG,
  catalogItem,
  catalogLabelKey,
} from '../../src/features/kitchen-configuration/floor-plan/floor-plan-catalog.js';

const table = (id, x, z, rotationY = 0) => ({
  id,
  type: 'tool',
  model: 'work-table',
  position: { x, y: 0, z },
  rotation: { x: 0, y: rotationY, z: 0 },
  scale: { x: 2, y: 0.9, z: 1 },
});

const kitchen = (elements = []) => ({
  dimensions: { width: 10, length: 6, height: 3 },
  elements,
});

describe('floor plan geometry', () => {
  it('uses the real size of the procedural shapes (oven 2 x 2 m at unit scale)', () => {
    assert.deepEqual(
      footprint({ type: 'equipment', scale: { x: 0.75, y: 1, z: 0.5 } }),
      {
        width: 1.5,
        depth: 1,
      }
    );
    assert.deepEqual(footprint(table('t', 0, 0)), { width: 2, depth: 1 });
    assert.deepEqual(
      footprint({ type: 'decoration', scale: { x: 3, y: 1, z: 2 } }),
      {
        width: 3,
        depth: 2,
      }
    );
  });

  it('swaps width and depth when turned 90 degrees', () => {
    const turned = rotatedExtent({ width: 2, depth: 1 }, 90);
    assert.ok(Math.abs(turned.width - 1) < 1e-9);
    assert.ok(Math.abs(turned.depth - 2) < 1e-9);
    const box = outline(table('t', 0, 0, 270));
    assert.ok(Math.abs(box.maxX - box.minX - 1) < 1e-9);
  });

  it('snaps the outline corner to the 0.5 m grid counted from the kitchen corner', () => {
    // 2 x 1 table in a 10 x 6 kitchen: the corner lands on the grid, not the centre.
    assert.deepEqual(
      snapCenter(table('t', 0, 0), { x: 0.2, z: 0.3 }, kitchen().dimensions),
      {
        x: 0,
        z: 0.5,
      }
    );
    const odd = { ...table('t', 0, 0), scale: { x: 0.7, y: 1, z: 0.7 } };
    const center = snapCenter(odd, { x: 1.1, z: 1.1 }, kitchen().dimensions);
    assert.equal(center.x - 0.35, 1); // corner at x = 1
  });

  it('is green inside the kitchen and red outside or over another element', () => {
    const elements = [table('a', 0, 0)];
    const dims = kitchen().dimensions;
    const probe = table('b', 0, 0);
    assert.equal(
      placementOf(outlineAt(probe, { x: 3, z: 0 }), elements, dims),
      Placement.OK
    );
    assert.equal(
      placementOf(outlineAt(probe, { x: 1, z: 0 }), elements, dims),
      Placement.OVERLAP
    );
    assert.equal(
      placementOf(outlineAt(probe, { x: 4.5, z: 0 }), elements, dims),
      Placement.OUTSIDE
    );
    // Touching is not overlapping, and an element is not compared with itself.
    assert.equal(
      placementOf(outlineAt(probe, { x: 2, z: 0 }), elements, dims),
      Placement.OK
    );
    assert.equal(
      placementOf(outline(elements[0]), elements, dims, 0),
      Placement.OK
    );
  });
});

describe('floor plan content', () => {
  it('reads only content the plan can draw', () => {
    assert.ok(readPlanContent(JSON.stringify(kitchen())));
    assert.equal(readPlanContent('{ not json'), null);
    assert.equal(
      readPlanContent({ dimensions: { width: 0, length: 5 }, elements: [] }),
      null
    );
    assert.equal(
      readPlanContent({ dimensions: { width: 5, length: 5 } }),
      null
    );
    assert.equal(readPlanContent([]), null);
  });

  it('moves, turns and removes without changing the original content', () => {
    const original = kitchen([table('a', 0, 0), table('b', 3, 0)]);
    const frozen = JSON.stringify(original);

    const moved = moveElement(original, 0, { x: -2, z: 1 });
    assert.deepEqual(moved.elements[0].position, { x: -2, y: 0, z: 1 });

    const { content: turned, placement } = tryRotate(original, 0);
    assert.equal(placement, Placement.OK);
    assert.equal(turned.elements[0].rotation.y, 90);

    assert.deepEqual(
      removeElement(original, 0).elements.map((e) => e.id),
      ['b']
    );
    assert.equal(JSON.stringify(original), frozen);
  });

  it('refuses a keyboard move that would overlap or leave the kitchen', () => {
    const content = kitchen([table('a', 0, 0), table('b', 2, 0)]);
    assert.equal(tryMove(content, 0, 0.5, 0).placement, Placement.OVERLAP);
    assert.equal(tryMove(content, 0, -0.5, 0).placement, Placement.OK);
    const wall = kitchen([table('a', 4, 0)]);
    assert.equal(tryMove(wall, 0, 0.5, 0).placement, Placement.OUTSIDE);
  });

  it('adds catalogue items with a unique id, textures and the floor height', () => {
    const fridge = catalogItem('fridge');
    const first = addElement(kitchen(), fridge, { x: 1, z: 1 });
    const second = addElement(first, fridge, { x: 3, z: 1 });
    const added = second.elements.map((e) => e.id);
    assert.deepEqual(added, ['fridge-1', 'fridge-2']);
    const [element] = first.elements;
    assert.equal(element.model, 'fridge');
    assert.equal(element.position.y, 0);
    assert.ok(element.material.colorMap.startsWith('/textures/'));
    assert.ok(element.material.roughnessMap || element.material.normalMap);
    assert.equal(
      nextElementId([{ id: 'oven-1' }, { id: 'oven-3' }], 'oven'),
      'oven-2'
    );
  });

  it('finds the first free spot from the back-left corner, or none when full', () => {
    const shelves = catalogItem('shelves'); // 1 x 0.4 m
    assert.deepEqual(firstFreeSpot(kitchen(), shelves), { x: -4.5, z: -2.8 });
    const tiny = {
      dimensions: { width: 0.5, length: 0.3, height: 3 },
      elements: [],
    };
    assert.equal(firstFreeSpot(tiny, shelves), null);
  });
});

describe('floor plan catalogue', () => {
  it('has one valid, textured item per kitchen object the 3D viewer builds', () => {
    const keys = CATALOG.map((item) => item.key);
    assert.equal(new Set(keys).size, keys.length);
    for (const item of CATALOG) {
      assert.ok(
        ['equipment', 'assembly-line', 'decoration', 'tool'].includes(
          item.type
        ),
        item.key
      );
      assert.ok(
        item.scale.x > 0 && item.scale.y > 0 && item.scale.z > 0,
        item.key
      );
      assert.ok(
        item.material.colorMap &&
          item.material.normalMap &&
          item.material.roughnessMap
      );
    }
  });

  it('names an element by its model, then by its type', () => {
    assert.equal(
      catalogLabelKey(table('t', 0, 0)),
      'kitchenConfig.plan.items.work-table'
    );
    assert.equal(
      catalogLabelKey({ type: 'equipment' }),
      'kitchenConfig.plan.items.oven'
    );
    assert.equal(catalogLabelKey({ type: 'decoration' }), null);
  });
});
