import { beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  SAVE_DELAY_MS,
  cameraViewKey,
  readCamera,
  rememberCamera,
} from '../../src/features/visualization3d/camera-memory.js';

const VIEW = 'kitchen-1:2';
const pose = { position: { x: 1, y: 2, z: 3 }, target: { x: 0, y: 0, z: 1 } };

function mockStorage() {
  const values = new Map();
  return {
    values,
    getItem: mock.fn((key) => values.get(key) ?? null),
    setItem: mock.fn((key, value) => values.set(key, value)),
    removeItem: mock.fn((key) => values.delete(key)),
  };
}

describe('Camera position kept for the tab (WEB10)', () => {
  let storage;
  beforeEach(() => {
    storage = mockStorage();
  });

  it('belongs to one kitchen in one version of its layout', () => {
    assert.equal(
      cameraViewKey({ id: 'kitchen-1', content: { layoutVersion: 2 } }),
      VIEW
    );
    assert.equal(cameraViewKey({ id: 'kitchen-1' }), 'kitchen-1:1');
    assert.equal(cameraViewKey(null), null);
  });

  it('is written once, when the camera stops, and read back', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const memory = rememberCamera(VIEW, () => pose, storage);
    memory.changed();
    t.mock.timers.tick(SAVE_DELAY_MS - 1);
    memory.changed();
    t.mock.timers.tick(SAVE_DELAY_MS - 1);
    assert.equal(storage.setItem.mock.callCount(), 0);
    t.mock.timers.tick(1);
    assert.equal(storage.setItem.mock.callCount(), 1);
    assert.deepEqual(readCamera(VIEW, storage), pose);
  });

  it('stores only the view and two points', () => {
    const point = { x: 1, y: 2, z: 3, token: 'secret' };
    const memory = rememberCamera(
      VIEW,
      () => ({ position: point, target: point, user: 'secret' }),
      storage
    );
    memory.changed();
    memory.flush();
    const [saved] = [...storage.values.values()].map((one) => JSON.parse(one));
    assert.deepEqual(saved, {
      view: VIEW,
      position: { x: 1, y: 2, z: 3 },
      target: { x: 1, y: 2, z: 3 },
    });
  });

  it('writes a pending position at once when the page is left, and nothing if it did not move', () => {
    const memory = rememberCamera(VIEW, () => pose, storage);
    memory.flush();
    assert.equal(storage.setItem.mock.callCount(), 0);
    memory.changed();
    memory.flush();
    memory.flush();
    assert.equal(storage.setItem.mock.callCount(), 1);
  });

  it('is not used in another kitchen or layout', () => {
    const memory = rememberCamera(VIEW, () => pose, storage);
    memory.changed();
    memory.flush();
    assert.equal(readCamera('kitchen-1:3', storage), null);
    assert.equal(readCamera('kitchen-2:2', storage), null);
    assert.equal(readCamera(null, storage), null);
  });

  it('is forgotten with the initial view, also when it was still to be written', () => {
    const memory = rememberCamera(VIEW, () => pose, storage);
    memory.changed();
    memory.flush();
    memory.changed();
    memory.forget();
    memory.flush();
    assert.equal(readCamera(VIEW, storage), null);
  });

  it('ignores values that are not a position', () => {
    const invalid = [
      'not json',
      'null',
      '[]',
      JSON.stringify({ view: VIEW }),
      JSON.stringify({ ...pose, view: VIEW, target: { x: 0, y: null, z: 0 } }),
      JSON.stringify({ ...pose, view: VIEW, position: { x: '1', y: 2, z: 3 } }),
    ];
    for (const value of invalid) {
      storage.getItem = () => value;
      assert.equal(readCamera(VIEW, storage), null, value);
    }
  });

  it('does nothing without a view or without storage', () => {
    const none = rememberCamera(null, () => pose, storage);
    none.changed();
    none.flush();
    assert.equal(storage.setItem.mock.callCount(), 0);

    const refuse = () => {
      throw new Error('QuotaExceededError');
    };
    const blocked = { getItem: refuse, setItem: refuse, removeItem: refuse };
    const memory = rememberCamera(VIEW, () => pose, blocked);
    memory.changed();
    assert.doesNotThrow(() => memory.flush());
    assert.doesNotThrow(() => memory.forget());
    assert.equal(readCamera(VIEW, blocked), null);
    assert.equal(readCamera(VIEW, null), null);
  });
});
