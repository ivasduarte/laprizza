/**
 * Public API of the animated kitchen viewer (VIS08).
 *
 * The SPA (WEB10/WEB11) owns routing, authentication, data fetching and plan
 * selection, and drives the viewer only through this interface. The viewer
 * knows nothing about the SPA: it receives pizzas and plans and emits events.
 */

/** Playback mode. Always shown on screen; never switched silently. */
export const ViewerMode = Object.freeze({
  /** Initial development mode: local FIFO queue, fixed 5 s cooking, no AI. */
  STANDALONE: 'standalone',
  /** Final mode: sequence, resources and durations from the selected AI plan. */
  AI_PLAN: 'ai-plan',
});

/** Playback status shown to the user. */
export const ViewerStatus = Object.freeze({
  /** Nothing loaded yet. */
  IDLE: 'idle',
  RUNNING: 'running',
  PAUSED: 'paused',
  /** Required data is missing or stale (e.g. no plan selected). */
  UNAVAILABLE: 'unavailable',
  /** The plan was rejected (invalid contract, unknown resources, version mismatch). */
  BLOCKED: 'blocked',
  /** No scheduled pending or in-flight work remains. */
  FINISHED: 'finished',
});

/** Events emitted by the viewer. All times are simulated seconds from planOrigin. */
export const ViewerEventType = Object.freeze({
  STATUS_CHANGED: 'status-changed',
  /** A plan starts playing (also on replanning): animations resync to `simTime`. */
  PLAN_LOADED: 'plan-loaded',
  ASSEMBLY_STARTED: 'assembly-started',
  ASSEMBLY_FINISHED: 'assembly-finished',
  COOKING_STARTED: 'cooking-started',
  /** Pizza-ready within the two-stage scope (consumed by VIS12); not "served". */
  PIZZA_READY: 'pizza-ready',
});

/**
 * Methods of the KitchenViewer interface (real viewer and test mock).
 * loadPlan(plan) -> { ok, problems }: checked against the kitchen the viewer
 * was created with; an invalid plan leaves the viewer BLOCKED and never falls
 * back to standalone mode.
 * setUnavailable(reason): required data is missing or stale; stops playback.
 * upsertPizzas(items): idempotent by work item id.
 * setSpeed(factor): keeps the current simulated instant.
 * onEvent(listener) -> unsubscribe (a no-op on a disposed viewer).
 * dispose(): releases everything; commands throw afterwards.
 */
export const KITCHEN_VIEWER_METHODS = Object.freeze([
  'loadPlan',
  'startStandalone',
  'upsertPizzas',
  'setSpeed',
  'pause',
  'resume',
  'setUnavailable',
  'onEvent',
  'getState',
  'dispose',
]);

/** True when `candidate` implements the whole KitchenViewer interface. */
export function isKitchenViewer(candidate) {
  return (
    candidate !== null &&
    typeof candidate === 'object' &&
    KITCHEN_VIEWER_METHODS.every(
      (name) => typeof candidate[name] === 'function'
    )
  );
}

/**
 * Minimal synchronous event channel used by the viewer. `clear()` drops every
 * listener, so disposing the viewer cannot leave handlers behind.
 */
export function createViewerEvents() {
  const listeners = new Set();
  return Object.freeze({
    on(listener) {
      if (typeof listener !== 'function') {
        throw new TypeError('Viewer event listener must be a function');
      }
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    emit(event) {
      for (const listener of [...listeners]) listener(event);
    },
    clear() {
      listeners.clear();
    },
    get size() {
      return listeners.size;
    },
  });
}
