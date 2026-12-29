import { ViewerStatus } from './playback/kitchen-viewer-api.js';

/**
 * WEB10: the browser can take the WebGL context away (driver restart, too many contexts) and give
 * it back later. three.js asks for it back and uploads everything again; this only tells the viewer.
 *
 * @param {EventTarget} canvas
 * @param {{onLost: () => void, onRestored: () => void}} listeners
 * @returns {() => void} Stops listening. Call it before the renderer is disposed, which also loses
 *   the context.
 */
export function watchContext(canvas, { onLost, onRestored }) {
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  return () => {
    canvas.removeEventListener('webglcontextlost', onLost);
    canvas.removeEventListener('webglcontextrestored', onRestored);
  };
}

/**
 * Stops a running playback while nothing can be drawn, so no planned activity passes unseen.
 * @returns {() => void} Continues at the same instant. It does nothing when the playback was not
 *   running, or was disposed meanwhile.
 */
export function holdPlayback(playback) {
  if (
    playback.disposed ||
    playback.getState().status !== ViewerStatus.RUNNING
  ) {
    return () => {};
  }
  playback.pause();
  return () => {
    if (!playback.disposed) playback.resume();
  };
}
