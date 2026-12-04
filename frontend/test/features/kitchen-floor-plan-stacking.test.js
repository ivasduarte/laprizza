import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Placement } from '../../src/features/kitchen-configuration/floor-plan/floor-plan-geometry.js';
import {
  placementAt,
  stackOn,
  surfaceTop,
} from '../../src/features/kitchen-configuration/floor-plan/floor-plan-stacking.js';
import {
  moveWithStack,
  removeElement,
  replaceWithStack,
  tryMove,
  tryRotate,
} from '../../src/features/kitchen-configuration/floor-plan/floor-plan-content.js';
import {
  Side,
  resizedFootprint,
  toLocal,
  withFootprint,
  withHeight,
} from '../../src/features/kitchen-configuration/floor-plan/floor-plan-object-resize.js';

const el = (id, type, model, x, z, scale, y = 0, ry = 0) => ({
  id,
  type,
  ...(model ? { model } : {}),
  position: { x, y, z },
  rotation: { x: 0, y: ry, z: 0 },
  scale,
});
const table = el('table', 'tool', 'work-table', 0, 0, { x: 2, y: 0.9, z: 1 });
const trays = (x = 0.5, z = 0, y = 0.9) =>
  el('trays', 'tool', 'dough-trays', x, z, { x: 0.6, y: 0.2, z: 0.4 }, y);
const content = (...elements) => ({
  dimensions: { width: 10, length: 8, height: 3 },
  walls: [],
  elements,
});

describe('small objects on tables (Sims-like surfaces)', () => {
  it('puts a small object on top of a table it fits on, at the height of its top', () => {
    const plan = content(table, trays(3, 3, 0));
    const result = placementAt(plan, plan.elements[1], { x: 0.5, z: 0 }, 1);
    assert.equal(result.placement, Placement.OK);
    assert.equal(result.y, 0.9);
    assert.equal(result.surface, 0);
  });

  it('refuses an object that sticks out of the table, and a big object on it', () => {
    const plan = content(table, trays(3, 3, 0));
    assert.equal(
      placementAt(plan, plan.elements[1], { x: 1, z: 0 }, 1).placement,
      Placement.OVERLAP
    );
    const fridge = el('fridge', 'decoration', 'fridge', 4, 3, {
      x: 0.8,
      y: 2,
      z: 0.7,
    });
    const withFridge = content(table, fridge);
    assert.equal(
      placementAt(withFridge, fridge, { x: 0, z: 0 }, 1).placement,
      Placement.OVERLAP
    );
  });

  it('only compares objects at the same level', () => {
    // Two trays side by side on the table: fine; on top of each other: overlap.
    const plan = content(table, trays(0.5, 0), trays(-0.5, 0));
    assert.equal(
      placementAt(plan, plan.elements[1], { x: 0.5, z: 0 }, 1).placement,
      Placement.OK
    );
    assert.equal(
      placementAt(plan, plan.elements[2], { x: 0.4, z: 0 }, 2).placement,
      Placement.OVERLAP
    );
    // Shelves hung above a cabinet (other height) do not collide with it.
    const cabinet = el('cab', 'decoration', 'cabinet', 0, 0, {
      x: 2,
      y: 0.9,
      z: 0.6,
    });
    const shelves = el(
      'sh',
      'decoration',
      'shelves',
      0,
      0,
      { x: 2, y: 1, z: 0.3 },
      1.5
    );
    assert.equal(
      placementAt(content(cabinet, shelves), shelves, { x: 0, z: 0 }, 1)
        .placement,
      Placement.OK
    );
  });

  it('moves, turns and removes the objects on a table with it', () => {
    const plan = content(
      table,
      trays(0.5, 0),
      el('oven', 'equipment', null, 4, 3, { x: 0.5, y: 0.5, z: 0.5 })
    );
    assert.deepEqual(stackOn(plan.elements, 0), [1]);
    const moved = moveWithStack(plan, 0, { x: 1, z: 1 });
    assert.deepEqual(moved.elements[1].position, { x: 1.5, y: 0.9, z: 1 });
    const turned = tryRotate(plan, 0).content;
    assert.equal(turned.elements[1].rotation.y, 90);
    assert.ok(Math.abs(turned.elements[1].position.z + 0.5) < 1e-9); // (0.5, 0) turned by 90°
    assert.deepEqual(
      removeElement(plan, 0).elements.map((e) => e.id),
      ['oven']
    );
  });

  it('takes an object off the table with the keyboard (back to the floor)', () => {
    const plan = content(table, trays(0.5, 0));
    const { content: next, placement } = tryMove(plan, 1, 1.5, 0);
    assert.equal(placement, Placement.OK);
    assert.equal(next.elements[1].position.y, 0);
  });
});

describe('resizing objects', () => {
  it('drags a side in the frame of the object, keeping the opposite side', () => {
    const size = resizedFootprint(table, [Side.RIGHT], 0.52, 0);
    assert.equal(size.width, 2.5);
    assert.equal(size.depth, 1);
    assert.deepEqual(size.center, { x: 0.25, z: 0 }); // left side stays at x = -1
    // A table turned 90°: its width runs along z.
    const turned = { ...table, rotation: { x: 0, y: 90, z: 0 } };
    const local = toLocal(turned, { x: 0, z: -1 });
    assert.ok(Math.abs(local.u - 1) < 1e-9);
  });

  it('keeps a minimum size and updates the scale (and the oven scale of 2 m units)', () => {
    assert.equal(resizedFootprint(table, [Side.FRONT], 0, -5).depth, 0.2);
    const oven = el('oven', 'equipment', null, 0, 0, {
      x: 0.5,
      y: 0.5,
      z: 0.5,
    });
    const bigger = withFootprint(oven, {
      width: 2,
      depth: 1.5,
      center: { x: 0, z: 0 },
    });
    assert.deepEqual([bigger.scale.x, bigger.scale.z], [1, 0.75]);
    assert.equal(withHeight(oven, 1.2).scale.y, 0.6);
    assert.equal(withHeight(table, 1).scale.y, 1);
  });

  it('raises the objects on a table when the table gets higher', () => {
    const plan = content(table, trays(0.5, 0));
    const next = replaceWithStack(plan, 0, withHeight(table, 1.1));
    assert.equal(surfaceTop(next.elements[0]), 1.1);
    assert.equal(next.elements[1].position.y, 1.1);
  });
});
