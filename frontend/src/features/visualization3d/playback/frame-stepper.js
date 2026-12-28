/**
 * Advances a playback once per rendered frame (WEB11.6).
 *
 * The canvas renders on demand, so nothing is drawn while the playback is paused, blocked or
 * waiting for a plan, and the first frame afterwards measures all that idle time. That frame
 * advances nothing: the playback starts or resumes at its exact instant, at any speed.
 *
 * @param playback - createKitchenPlayback(...).
 * @returns {(realDelta: number) => boolean} true while another frame is needed.
 */
export function createFrameStepper(playback) {
  let idle = true;
  return (realDelta) => {
    const running = playback.frame(idle ? 0 : realDelta);
    idle = !running;
    return running;
  };
}
