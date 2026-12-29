import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  holdPlayback,
  watchContext,
} from '../../src/features/visualization3d/context-loss.js';
import { ViewerStatus } from '../../src/features/visualization3d/playback/kitchen-viewer-api.js';
import { createTextureCache } from '../../src/features/visualization3d/texture-cache.js';

const settled = () => new Promise((resolve) => setImmediate(resolve));

describe('Shared textures of the viewer (WEB10)', () => {
  const setup = () => {
    const disposed = [];
    const load = mock.fn(async (url) => ({
      dispose: () => disposed.push(url),
    }));
    return { disposed, load, cache: createTextureCache({ load }) };
  };

  it('loads each file once while a viewer uses them', async () => {
    const { load, cache } = setup();
    cache.retain();
    assert.equal(await cache.load('a.jpg'), await cache.load('a.jpg'));
    assert.equal(load.mock.callCount(), 1);
  });

  it('disposes them, also the ones still loading, when the last viewer leaves', async () => {
    const { disposed, load, cache } = setup();
    const leavePage = cache.retain();
    const leaveViewer = cache.retain();
    await cache.load('a.jpg');
    cache.load('b.jpg');
    leaveViewer();
    leaveViewer(); // releasing twice counts once
    await settled();
    assert.deepEqual(disposed, []);
    leavePage();
    await settled();
    assert.deepEqual(disposed, ['a.jpg', 'b.jpg']);
    cache.retain();
    await cache.load('a.jpg');
    assert.equal(load.mock.callCount(), 3);
  });

  it('keeps them when the viewer leaves and returns at once (StrictMode)', async () => {
    const { disposed, cache } = setup();
    const leave = cache.retain();
    await cache.load('a.jpg');
    leave();
    cache.retain();
    await settled();
    assert.deepEqual(disposed, []);
  });

  it('gives null for a file that fails, and tries it again later', async () => {
    const failure = new Error('404');
    const load = mock.fn(async () => {
      throw failure;
    });
    const onError = mock.fn();
    const cache = createTextureCache({ load, onError });
    assert.equal(await cache.load('a.jpg'), null);
    assert.deepEqual(onError.mock.calls[0].arguments, ['a.jpg', failure]);
    await cache.load('a.jpg');
    assert.equal(load.mock.callCount(), 2);
  });
});

describe('WebGL context of the viewer (WEB10)', () => {
  it('tells when it is lost and restored, until it stops watching', () => {
    const canvas = new EventTarget();
    const onLost = mock.fn();
    const onRestored = mock.fn();
    const stop = watchContext(canvas, { onLost, onRestored });
    canvas.dispatchEvent(new Event('webglcontextlost'));
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    stop();
    canvas.dispatchEvent(new Event('webglcontextlost'));
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    assert.equal(onLost.mock.callCount(), 1);
    assert.equal(onRestored.mock.callCount(), 1);
  });

  const playbackWith = (status) => ({
    disposed: false,
    getState: () => ({ status }),
    pause: mock.fn(),
    resume: mock.fn(),
  });

  it('pauses a running playback and continues it afterwards', () => {
    const playback = playbackWith(ViewerStatus.RUNNING);
    const release = holdPlayback(playback);
    assert.equal(playback.pause.mock.callCount(), 1);
    assert.equal(playback.resume.mock.callCount(), 0);
    release();
    assert.equal(playback.resume.mock.callCount(), 1);
  });

  it('does not start a playback that the user had paused, or that is idle', () => {
    for (const status of [ViewerStatus.PAUSED, ViewerStatus.IDLE]) {
      const playback = playbackWith(status);
      holdPlayback(playback)();
      assert.equal(playback.pause.mock.callCount(), 0);
      assert.equal(playback.resume.mock.callCount(), 0);
    }
  });

  it('does not touch a playback disposed meanwhile', () => {
    const playback = playbackWith(ViewerStatus.RUNNING);
    const release = holdPlayback(playback);
    playback.disposed = true;
    release();
    assert.equal(playback.resume.mock.callCount(), 0);
  });
});
