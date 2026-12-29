/**
 * WEB10: camera position of the 3D viewer, kept in sessionStorage so that a reload shows the same
 * view. It lives as long as the browser tab and holds only the id of the kitchen, its layout
 * version and two points: never tokens, plans or orders, which are always read from the back end.
 */
const KEY = 'laprizza.viewerCamera';

/** The position is written when the camera has been still for this long (ms). */
export const SAVE_DELAY_MS = 250;

function defaultStorage() {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

const isPoint = (point) =>
  [point?.x, point?.y, point?.z].every((value) => Number.isFinite(value));
const pointOf = ({ x, y, z }) => ({ x, y, z });

/**
 * Which view a position belongs to. In another kitchen, or in another version of its layout, the
 * camera could be inside an object, so there the initial view is used.
 */
export function cameraViewKey(kitchen) {
  if (!kitchen?.id) return null;
  return `${kitchen.id}:${kitchen.content?.layoutVersion ?? 1}`;
}

/** @returns {{position: object, target: object}|null} Null without a valid position of that view. */
export function readCamera(viewKey, storage = defaultStorage()) {
  if (!viewKey) return null;
  try {
    const saved = JSON.parse(storage?.getItem(KEY) ?? 'null');
    if (saved?.view !== viewKey) return null;
    if (!isPoint(saved.position) || !isPoint(saved.target)) return null;
    return { position: pointOf(saved.position), target: pointOf(saved.target) };
  } catch {
    return null;
  }
}

/**
 * Saves the camera of one view. Only the last view is kept. Storage that is full or not allowed is
 * ignored: the viewer works the same, without the restored position.
 *
 * @param {string|null} viewKey
 * @param {() => {position: object, target: object}} getPose
 * @returns {{changed: () => void, flush: () => void, forget: () => void}} `changed`: the camera
 *   moved; `flush`: writes a pending position now; `forget`: back to the initial view.
 */
export function rememberCamera(viewKey, getPose, storage = defaultStorage()) {
  let timer = null;

  function flush() {
    if (timer === null) return;
    clearTimeout(timer);
    timer = null;
    const { position, target } = getPose();
    try {
      storage?.setItem(
        KEY,
        JSON.stringify({
          view: viewKey,
          position: pointOf(position),
          target: pointOf(target),
        })
      );
    } catch {
      // The position is only a convenience.
    }
  }

  return {
    changed() {
      if (!viewKey) return;
      clearTimeout(timer);
      timer = setTimeout(flush, SAVE_DELAY_MS);
    },
    flush,
    forget() {
      clearTimeout(timer);
      timer = null;
      try {
        storage?.removeItem(KEY);
      } catch {
        // Nothing to forget.
      }
    },
  };
}
