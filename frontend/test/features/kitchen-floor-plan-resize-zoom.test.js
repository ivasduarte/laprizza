import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  Edge,
  MAX_SIDE,
  followDimensions,
  wallsAround,
  MIN_SIDE,
  outlineChanged,
  resizeKitchen,
  resizedOutline,
} from '../../src/features/kitchen-configuration/floor-plan/floor-plan-resize.js';
import {
  MAX_ZOOM,
  fullView,
  panBy,
  wheelFactor,
  zoomAt,
} from '../../src/features/kitchen-configuration/floor-plan/floor-plan-zoom.js';
import { perimeterWalls } from '../../src/features/visualization3d/kitchen-walls.js';

const dims = { width: 10, length: 8, height: 3 };
const kitchen = () => ({
  dimensions: { ...dims },
  walls: [
    ...perimeterWalls(dims),
    {
      id: 'partition',
      start: { x: 1, z: -4 },
      end: { x: 1, z: 0 },
      thickness: 0.15,
      height: 2,
    },
  ],
  elements: [
    {
      id: 'oven-1',
      type: 'equipment',
      position: { x: -4, y: 0, z: -3 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 0.5, y: 0.5, z: 0.5 },
    },
  ],
  assemblyLine: {
    configurationId: 'a'.repeat(24),
    position: { x: 2, y: 0, z: 1 },
    rotation: { x: 0, y: 0, z: 0 },
  },
});

describe('resizing the kitchen by its walls', () => {
  it('moves only the dragged side, in grid steps, keeping the opposite side', () => {
    assert.deepEqual(resizedOutline(dims, [Edge.RIGHT], 2.2, 0), {
      minX: -5,
      maxX: 7,
      minZ: -4,
      maxZ: 4,
    });
    assert.deepEqual(resizedOutline(dims, [Edge.LEFT], 1.1, 0), {
      minX: -4,
      maxX: 5,
      minZ: -4,
      maxZ: 4,
    });
    assert.deepEqual(resizedOutline(dims, [Edge.BACK, Edge.RIGHT], -1, -1), {
      minX: -5,
      maxX: 4,
      minZ: -5,
      maxZ: 4,
    });
  });

  it('keeps every side between the minimum and the 50 m limit', () => {
    const small = resizedOutline(dims, [Edge.RIGHT, Edge.FRONT], -40, -40);
    assert.equal(small.maxX - small.minX, MIN_SIDE);
    const large = resizedOutline(dims, [Edge.LEFT], -100, 0);
    assert.equal(large.maxX - large.minX, MAX_SIDE);
    assert.equal(large.maxX, 5);
  });

  it('keeps the room in place: objects, inside walls and the line move with the new centre', () => {
    const content = kitchen();
    const next = resizeKitchen(
      content,
      resizedOutline(dims, [Edge.RIGHT], 2, 0)
    ); // 12 m wide
    assert.deepEqual(next.dimensions, { width: 12, length: 8, height: 3 });
    // The left wall stayed: everything is 1 m further from the new centre.
    assert.deepEqual(next.elements[0].position, { x: -5, y: 0, z: -3 });
    assert.deepEqual(next.assemblyLine.position, { x: 1, y: 0, z: 1 });
    const partition = next.walls.find((w) => w.id === 'partition');
    assert.deepEqual([partition.start.x, partition.end.x], [0, 0]);
    // The walls around the floor follow the new edges (inner faces on the floor edges).
    const right = next.walls.find((w) => w.id === 'wall-right');
    assert.equal(right.start.x, 6.1);
    assert.deepEqual(next.walls.find((w) => w.id === 'wall-back').end, {
      x: 6.1,
      z: -4.1,
    });
    // Nothing else changed, and the original content is untouched.
    assert.equal(content.dimensions.width, 10);
    assert.equal(right.height, 3);
    assert.ok(right.material.colorMap);
  });

  it('tells whether the size changed', () => {
    assert.equal(
      outlineChanged(dims, resizedOutline(dims, [Edge.FRONT], 0.1, 0.1)),
      false
    );
    assert.equal(
      outlineChanged(dims, resizedOutline(dims, [Edge.FRONT], 0, 0.5)),
      true
    );
  });
});

describe('walls following the size of the kitchen', () => {
  it('draws the walls around the dragged outline while a side is dragged', () => {
    const walls = wallsAround(
      kitchen().walls,
      resizedOutline(dims, [Edge.RIGHT], 2, 0)
    );
    assert.equal(walls.find((w) => w.id === 'wall-right').start.x, 7.1);
    assert.equal(walls.find((w) => w.id === 'wall-left').start.x, -5.1);
    assert.deepEqual(
      walls.find((w) => w.id === 'partition'),
      kitchen().walls[4]
    );
  });

  it('moves the walls around the floor when the dimensions are typed in the JSON', () => {
    const typed = {
      ...kitchen(),
      dimensions: { width: 12, length: 8, height: 4 },
    };
    const next = followDimensions(typed, dims);
    const right = next.walls.find((w) => w.id === 'wall-right');
    assert.equal(right.start.x, 6.1);
    assert.equal(right.height, 4); // was as high as the kitchen
    assert.deepEqual(next.walls[4], typed.walls[4]); // the partition stays
    assert.equal(followDimensions(kitchen(), dims), null); // nothing changed
  });

  it('leaves alone a wall around the floor that was moved by hand', () => {
    const content = kitchen();
    content.walls[1] = {
      ...content.walls[1],
      start: { x: 3, z: -4.1 },
      end: { x: 3, z: 4.1 },
    };
    const typed = {
      ...content,
      dimensions: { width: 12, length: 8, height: 3 },
    };
    const next = followDimensions(typed, dims);
    assert.deepEqual(next.walls[1], content.walls[1]);
    assert.equal(next.walls[0].end.x, 6.1);
  });
});

describe('zoom and pan of the plan', () => {
  const bounds = { minX: -6, minZ: -5, width: 12, length: 10 };

  it('starts with the whole drawing and keeps the point under the cursor when zooming', () => {
    const view = fullView(bounds);
    assert.equal(view.zoom, 1);
    const zoomed = zoomAt(bounds, view, 2, { x: 2, z: 1 });
    assert.equal(zoomed.zoom, 2);
    assert.equal(zoomed.width, 6);
    // The cursor point stays at the same place of the view.
    const before = (2 - view.minX) / view.width;
    const after = (2 - zoomed.minX) / zoomed.width;
    assert.ok(Math.abs(before - after) < 1e-9);
  });

  it('never zooms out past the whole drawing or in past the maximum', () => {
    const view = fullView(bounds);
    assert.equal(zoomAt(bounds, view, 0.2, { x: 0, z: 0 }).zoom, 1);
    assert.equal(zoomAt(bounds, view, 100, { x: 0, z: 0 }).zoom, MAX_ZOOM);
    assert.ok(wheelFactor(-100) > 1 && wheelFactor(100) < 1);
  });

  it('pans inside the drawing only', () => {
    const zoomed = zoomAt(bounds, fullView(bounds), 2, { x: 0, z: 0 });
    const moved = panBy(bounds, zoomed, 100, 0); // far to the right
    assert.equal(moved.minX, bounds.minX);
    assert.equal(panBy(bounds, fullView(bounds), 3, 3).minX, bounds.minX); // nothing to pan at zoom 1
  });
});
