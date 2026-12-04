/**
 * Render quality of the 3D viewer. "auto" starts high and drops to normal when the frame
 * rate stays low while the camera moves (and goes back up when it is fast again).
 *
 * The viewer renders on demand (only when something changes), so the frame rate is only
 * measured over consecutive frames: a gap longer than MAX_FRAME_GAP seconds means the
 * scene was idle, not slow.
 */
export const Quality = Object.freeze({
  AUTO: 'auto',
  HIGH: 'high',
  NORMAL: 'normal',
});

/** What each level turns on. */
export const QUALITY_SETTINGS = Object.freeze({
  [Quality.HIGH]: Object.freeze({
    dpr: [1, 2],
    contactShadows: true,
    environment: true,
  }),
  [Quality.NORMAL]: Object.freeze({
    dpr: 1,
    contactShadows: false,
    environment: false,
  }),
});

const MAX_FRAME_GAP = 0.25;
const WINDOW = 45; // consecutive frames per measurement
const LOW_FPS = 30;
const HIGH_FPS = 55;
const CALM_WINDOWS = 3; // fast windows needed to go back to high

/** Initial state of the frame rate sampler. */
export const initialSampler = () => ({ frames: 0, seconds: 0, fastWindows: 0 });

/**
 * Adds one frame and tells which level "auto" should use now.
 *
 * @param {{frames: number, seconds: number, fastWindows: number}} sampler - changed in place.
 * @param {number} delta - seconds since the previous frame.
 * @param {'high'|'normal'} current - level in use.
 * @returns {'high'|'normal'} the level to use.
 */
export function sampleFrame(sampler, delta, current) {
  if (!(delta > 0) || delta > MAX_FRAME_GAP) return current; // idle, not slow
  sampler.frames += 1;
  sampler.seconds += delta;
  if (sampler.frames < WINDOW) return current;

  const fps = sampler.frames / sampler.seconds;
  sampler.frames = 0;
  sampler.seconds = 0;
  if (fps < LOW_FPS) {
    sampler.fastWindows = 0;
    return Quality.NORMAL;
  }
  if (fps >= HIGH_FPS && current === Quality.NORMAL) {
    sampler.fastWindows += 1;
    if (sampler.fastWindows >= CALM_WINDOWS) {
      sampler.fastWindows = 0;
      return Quality.HIGH;
    }
  }
  return current;
}

/** Level in use for a choice of the toolbar ("auto" follows the measured level). */
export const effectiveQuality = (choice, measured) =>
  choice === Quality.AUTO ? measured : choice;
