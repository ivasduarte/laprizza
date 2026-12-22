import {
  ViewerEventType,
  ViewerMode,
  ViewerStatus,
  createViewerEvents,
} from '../../src/features/visualization3d/playback/kitchen-viewer-api.js';

/**
 * Test double of the KitchenViewer (VIS08), so WEB10/WEB11 can be tested
 * without the 3D scene. Records every call; `loadPlanResult` sets what
 * loadPlan answers and `emit` simulates a viewer event.
 */
export function createKitchenViewerMock({
  loadPlanResult = { ok: true, problems: [] },
} = {}) {
  const events = createViewerEvents();
  const calls = [];
  const pizzas = new Map();
  const state = { mode: null, status: ViewerStatus.IDLE, simTime: 0, speed: 1 };
  let disposed = false;

  const record = (name, ...args) => {
    if (disposed) throw new Error(`KitchenViewer.${name} called after dispose`);
    calls.push({ name, args });
  };
  const setStatus = (status, reason) => {
    state.status = status;
    events.emit({
      type: ViewerEventType.STATUS_CHANGED,
      simTime: state.simTime,
      status,
      reason,
    });
  };

  return {
    calls,
    pizzas,
    emit: (event) => events.emit(event),
    get listenerCount() {
      return events.size;
    },
    get disposed() {
      return disposed;
    },

    loadPlan(plan) {
      record('loadPlan', plan);
      state.mode = ViewerMode.AI_PLAN;
      setStatus(
        loadPlanResult.ok ? ViewerStatus.RUNNING : ViewerStatus.BLOCKED,
        loadPlanResult.ok ? undefined : loadPlanResult.problems[0]?.message
      );
      return loadPlanResult;
    },
    startStandalone() {
      record('startStandalone');
      state.mode = ViewerMode.STANDALONE;
      setStatus(ViewerStatus.RUNNING);
    },
    upsertPizzas(items) {
      record('upsertPizzas', items);
      for (const item of items) pizzas.set(item.id, item);
    },
    setSpeed(factor) {
      record('setSpeed', factor);
      state.speed = factor;
    },
    pause() {
      record('pause');
      setStatus(ViewerStatus.PAUSED);
    },
    resume() {
      record('resume');
      setStatus(ViewerStatus.RUNNING);
    },
    setUnavailable(reason) {
      record('setUnavailable', reason);
      setStatus(ViewerStatus.UNAVAILABLE, reason);
    },
    onEvent(listener) {
      if (disposed) return () => {};
      record('onEvent', listener);
      return events.on(listener);
    },
    getState() {
      return { ...state };
    },
    dispose() {
      record('dispose');
      events.clear();
      disposed = true;
    },
  };
}
