import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  summarizeLayout,
  wallOfPosition,
} from '../../src/features/visualization3d/layout-summary.js';

const DIMENSIONS = { width: 10, length: 8, height: 3 };

describe('wallOfPosition', () => {
  it('maps the floor position to the closest wall', () => {
    assert.equal(wallOfPosition({ x: 0, z: -4 }, DIMENSIONS), 'back');
    assert.equal(wallOfPosition({ x: 0, z: 4 }, DIMENSIONS), 'front');
    assert.equal(wallOfPosition({ x: -5, z: 0 }, DIMENSIONS), 'left');
    assert.equal(wallOfPosition({ x: 5, z: 0 }, DIMENSIONS), 'right');
  });

  it('is "centre" when the position is far from every wall', () => {
    assert.equal(wallOfPosition({ x: 0, z: 0 }, DIMENSIONS), 'centre');
  });

  it('is null without a position or valid dimensions', () => {
    assert.equal(wallOfPosition(undefined, DIMENSIONS), null);
    assert.equal(wallOfPosition({ x: 0, z: -4 }, { width: 0, length: 8 }), null);
  });
});

describe('summarizeLayout', () => {
  const config = {
    content: { dimensions: DIMENSIONS, elements: [{ id: 'a' }, { id: 'b' }] },
  };

  it('counts the kitchen elements and reads the dimensions', () => {
    const summary = summarizeLayout(config);
    assert.deepEqual(summary.dimensions, DIMENSIONS);
    assert.equal(summary.elementCount, 2);
    assert.equal(summary.line, null);
  });

  it('describes the assembly line: its elements and the wall it stands against', () => {
    const line = {
      placement: { position: { x: 0, y: 0, z: -4 } },
      content: { elements: [{ id: 'x' }, { id: 'y' }, { id: 'z' }] },
    };
    assert.deepEqual(summarizeLayout(config, line).line, {
      elementCount: 3,
      wall: 'back',
    });
  });

  it('does not invent values for an incomplete configuration', () => {
    const summary = summarizeLayout({ content: { dimensions: { width: 4 } } });
    assert.equal(summary.dimensions, null);
    assert.equal(summary.elementCount, 0);
  });
});
