/**
 * Shared simulation clock of the kitchen viewer (VIS08).
 *
 * One clock drives every preparation animation and transient notification, so
 * ordering, dependencies and resource use stay consistent at any speed.
 * simTime is in simulated seconds from the plan origin; tween groups are
 * updated with `simTimeMs`, never with the wall clock.
 *
 * The speed factor changes only the presentation: it never alters the plan,
 * its time units or any operational timestamp.
 */

export const MIN_SPEED = 1;
export const MAX_SPEED = 60;
/** Speed factors offered by the playback controls. */
export const SPEED_PRESETS = Object.freeze([1, 2, 5, 10, 20]);
/**
 * Longest real time (seconds) one tick may advance. A hidden tab or a slow
 * frame resumes where it stopped instead of jumping over planned activities.
 */
export const MAX_REAL_DELTA = 0.1;

export function createSimulationClock({ simTime = 0, speed = MIN_SPEED } = {}) {
  assertSimTime(simTime);
  assertSpeed(speed);
  const state = { simTime, speed, paused: false };

  return {
    get simTime() {
      return state.simTime;
    },
    get simTimeMs() {
      return state.simTime * 1000;
    },
    get speed() {
      return state.speed;
    },
    get paused() {
      return state.paused;
    },

    /** Advances by `realDelta` real seconds × speed; returns the new simTime. */
    tick(realDelta) {
      if (!Number.isFinite(realDelta) || realDelta < 0) {
        throw new RangeError(`Invalid real delta: ${realDelta}`);
      }
      if (!state.paused) {
        state.simTime += Math.min(realDelta, MAX_REAL_DELTA) * state.speed;
      }
      return state.simTime;
    },

    /** Changes the speed factor, keeping the current simulated instant. */
    setSpeed(factor) {
      assertSpeed(factor);
      state.speed = factor;
    },

    pause() {
      state.paused = true;
    },

    resume() {
      state.paused = false;
    },

    /** Moves to a simulated instant (e.g. when a new plan is loaded). */
    seek(simTime) {
      assertSimTime(simTime);
      state.simTime = simTime;
    },
  };
}

function assertSpeed(factor) {
  if (!Number.isFinite(factor) || factor < MIN_SPEED || factor > MAX_SPEED) {
    throw new RangeError(
      `Speed factor must be between ${MIN_SPEED} and ${MAX_SPEED}: ${factor}`
    );
  }
}

function assertSimTime(simTime) {
  if (!Number.isFinite(simTime) || simTime < 0) {
    throw new RangeError(`Invalid simulated time: ${simTime}`);
  }
}
