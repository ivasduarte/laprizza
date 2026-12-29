import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KITCHEN_LAYOUT_FIELDS,
  layoutVersionOf,
  withLayoutVersion,
} from '../../src/domain/layout/layout-version.domain.js';

const now = new Date('2026-12-28T10:00:00.000Z');
const later = new Date('2026-12-28T11:00:00.000Z');
const content = (overrides = {}) => ({
  dimensions: { width: 10 },
  walls: [],
  elements: [{ id: 'oven-01', position: { x: 0, z: 0 } }],
  operationalResources: [{ id: 'oven-1' }],
  ...overrides,
});
const version = (next, previous, at = now) =>
  withLayoutVersion(next, previous, KITCHEN_LAYOUT_FIELDS, at);

test('WEB10: a new configuration starts at version 1, whatever the request says', () => {
  const saved = version(content({ layoutVersion: 7, layoutHistory: [{ version: 7 }] }), null);
  assert.equal(saved.layoutVersion, 1);
  const { dimensions, walls, elements } = content();
  assert.deepEqual(saved.layoutHistory, [
    { version: 1, recordedAt: now.toISOString(), dimensions, walls, elements },
  ]);
});

test('WEB10: every part of the layout makes a new version and the old ones stay as they were', () => {
  const changes = {
    dimensions: { width: 12 },
    walls: [{ id: 'w' }],
    floor: { material: {} },
    elements: [],
    assemblyLine: { configurationId: 'line-1' },
  };
  for (const [field, value] of Object.entries(changes)) {
    const first = version(content(), null);
    const second = version(content({ [field]: value }), first, later);
    assert.equal(second.layoutVersion, 2, field);
    assert.deepEqual(second.layoutHistory[0], first.layoutHistory[0], field);
    assert.deepEqual(second.layoutHistory[1][field], value, field);
    assert.equal(second.layoutHistory[1].recordedAt, later.toISOString());
  }
});

test('WEB10: other changes keep the version and the stored history', () => {
  const first = version(content(), null);
  const same = version(
    content({ operationalResources: [], layoutVersion: 9, layoutHistory: [] }),
    first,
    later,
  );
  assert.equal(same.layoutVersion, 1);
  assert.deepEqual(same.layoutHistory, first.layoutHistory);
});

test('WEB10: a configuration from before the versions keeps its old layout as version 1', () => {
  const stored = content();
  assert.equal(layoutVersionOf(stored), 1);
  const saved = version(content({ elements: [] }), stored);
  assert.deepEqual(
    saved.layoutHistory.map((entry) => [entry.version, entry.elements.length]),
    [
      [1, 1],
      [2, 0],
    ],
  );
});

test('WEB10: the history does not change when the content is changed afterwards', () => {
  const next = content();
  const saved = version(next, null);
  next.elements[0].position.x = 5;
  assert.equal(saved.layoutHistory[0].elements[0].position.x, 0);
});
