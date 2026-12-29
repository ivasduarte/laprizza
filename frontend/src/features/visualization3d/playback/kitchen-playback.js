import { Group } from '@tweenjs/tween.js';
import {
  ViewerEventType,
  ViewerMode,
  ViewerStatus,
  createViewerEvents,
} from './kitchen-viewer-api.js';
import { ActivityState } from './plan-contract.js';
import { validatePlan } from './plan-validator.js';
import { createPlaybackScheduler } from './playback-scheduler.js';
import { createPizzaRegistry } from './pizza-registry.js';
import { buildSceneMapping } from './scene-mapping.js';
import { createSimulationClock } from './simulation-clock.js';
import { buildStandalonePlan } from './standalone-plan.js';

/**
 * KitchenViewer implementation (VIS08): joins the pizza registry, plan
 * validation, scene mapping, scheduler, simulation clock and tween group.
 *
 * It has no React or WebGL code: the scene calls `frame(delta)` once per
 * rendered frame, and the animations listen to the events and add their
 * tweens to `tweens`, started at the planned instants (simulated ms).
 *
 * @param options.kitchen Active kitchen configuration ({ id, content }).
 * @param options.assemblyLine Placed assembly line ({ content: { elements } }).
 * @param options.now ISO timestamp provider for the standalone plan origin.
 */
export function createKitchenPlayback({
  kitchen,
  assemblyLine,
  now = () => new Date().toISOString(),
}) {
  const content = kitchen?.content ?? {};
  const resources = content.operationalResources ?? [];
  const kitchenRef = {
    id: kitchen?.id,
    // Same default as the back end (ai-data.service): version 1 when absent.
    resourceConfigVersion: content.resourceConfigVersion ?? 1,
  };
  const mapping = buildSceneMapping({
    resources,
    kitchenElements: content.elements ?? [],
    lineElements: assemblyLine?.content?.elements ?? [],
  });

  const events = createViewerEvents();
  const sceneListeners = new Set();
  // Internal hook for the animations: called after the tweens of each frame.
  const frameListeners = new Set();
  const afterTweens = () => {
    tweens.update(clock.simTimeMs);
    for (const listener of [...frameListeners]) listener(clock.simTime);
  };
  const registry = createPizzaRegistry();
  const clock = createSimulationClock();
  const tweens = new Group();
  const state = {
    mode: null,
    status: ViewerStatus.IDLE,
    reason: null,
    problems: [],
    plan: null,
    scheduler: null,
    sceneReady: false,
    disposed: false,
  };

  const setStatus = (status, reason = null, problems = []) => {
    state.problems = problems;
    if (state.status === status && state.reason === reason) return;
    state.status = status;
    state.reason = reason;
    events.emit({
      type: ViewerEventType.STATUS_CHANGED,
      simTime: clock.simTime,
      status,
      reason,
    });
  };

  const stopPlayback = () => {
    tweens.removeAll();
    state.plan = null;
    state.scheduler = null;
  };

  const forward = (event) =>
    events.emit({
      ...event,
      special: registry.get(event.pizzaId)?.special ?? false,
    });

  /** Validates and starts `plan`; `from` is null for a fresh plan. */
  const play = (plan, from) => {
    if (!mapping.ok) {
      stopPlayback();
      setStatus(
        ViewerStatus.BLOCKED,
        mapping.problems[0].message,
        mapping.problems
      );
      return { ok: false, problems: mapping.problems };
    }
    const outcome = validatePlan(plan, {
      resources,
      knownPizzaIds: registry.ids(),
      rejectedPizzas: registry.rejections(),
      expectedVersions: {
        kitchenConfigurationId: kitchenRef.id,
        resourceConfigVersion: kitchenRef.resourceConfigVersion,
      },
    });
    if (!outcome.ok) {
      stopPlayback();
      setStatus(
        ViewerStatus.BLOCKED,
        outcome.problems[0].message,
        outcome.problems
      );
      return outcome;
    }
    const start = from ?? firstUnfinishedInstant(plan);
    tweens.removeAll();
    clock.seek(start);
    state.plan = plan;
    state.scheduler = createPlaybackScheduler(plan, {
      from: start,
      emit: forward,
    });
    events.emit({ type: ViewerEventType.PLAN_LOADED, simTime: start, plan });
    afterTweens(); // the scene shows the new plan at once, even while paused
    setStatus(clock.paused ? ViewerStatus.PAUSED : ViewerStatus.RUNNING);
    return outcome;
  };

  const standalonePlan = (from, previous) =>
    buildStandalonePlan({
      pizzas: registry.inArrivalOrder(),
      resources,
      kitchen: kitchenRef,
      planOrigin: previous?.planOrigin ?? now(),
      from,
      previous,
    });

  const live = (name) => {
    if (state.disposed)
      throw new Error(`KitchenViewer.${name} called after dispose`);
  };

  return {
    loadPlan(plan) {
      live('loadPlan');
      // Replacing the AI plan being played keeps the current instant.
      const replacing = state.mode === ViewerMode.AI_PLAN && state.scheduler;
      state.mode = ViewerMode.AI_PLAN;
      return play(plan, replacing ? clock.simTime : null);
    },

    startStandalone() {
      live('startStandalone');
      state.mode = ViewerMode.STANDALONE;
      clock.seek(0);
      return play(standalonePlan(0, null), 0);
    },

    upsertPizzas(items) {
      live('upsertPizzas');
      const outcome = registry.upsert(items);
      // Standalone mode plans locally; in AI mode only a new AI plan changes the work.
      if (
        state.mode === ViewerMode.STANDALONE &&
        outcome.added.length &&
        state.plan
      ) {
        play(standalonePlan(clock.simTime, state.plan), clock.simTime);
      }
      return outcome;
    },

    setSpeed(factor) {
      live('setSpeed');
      clock.setSpeed(factor);
    },

    pause() {
      live('pause');
      clock.pause();
      if (state.status === ViewerStatus.RUNNING) setStatus(ViewerStatus.PAUSED);
    },

    resume() {
      live('resume');
      clock.resume();
      if (state.status === ViewerStatus.PAUSED) setStatus(ViewerStatus.RUNNING);
    },

    setUnavailable(reason) {
      live('setUnavailable');
      stopPlayback();
      setStatus(ViewerStatus.UNAVAILABLE, reason);
    },

    /**
     * A disposed viewer emits nothing: subscribing to it is a no-op, so a
     * component effect that runs after disposal (React StrictMode remounts
     * children before parents) does not break the page.
     */
    /** Animation hook: `listener(simTime)` after the tweens of every frame. */
    onFrame(listener) {
      if (state.disposed) return () => {};
      frameListeners.add(listener);
      return () => frameListeners.delete(listener);
    },

    onEvent(listener) {
      if (state.disposed) return () => {};
      return events.on(listener);
    },

    /**
     * Called by the scene when its animations are attached (the 3D models load
     * after the page). A plan already loaded is announced again, so animations
     * attached late show it at the current instant.
     */
    attachScene() {
      if (state.disposed) return;
      state.sceneReady = true;
      if (state.plan) {
        events.emit({
          type: ViewerEventType.PLAN_LOADED,
          simTime: clock.simTime,
          plan: state.plan,
        });
        afterTweens();
      }
      for (const listener of [...sceneListeners]) listener();
      sceneListeners.clear();
    },

    /**
     * Calls `listener` once, when a plan can be shown: now if the scene is
     * attached, or if it never will be because the kitchen cannot be mapped.
     */
    whenSceneReady(listener) {
      if (state.disposed) return () => {};
      if (state.sceneReady || !mapping.ok) {
        listener();
        return () => {};
      }
      sceneListeners.add(listener);
      return () => sceneListeners.delete(listener);
    },

    get disposed() {
      return state.disposed;
    },

    getState() {
      return {
        mode: state.mode,
        status: state.status,
        reason: state.reason,
        problems: state.problems,
        simTime: clock.simTime,
        speed: clock.speed,
        planId: state.plan?.versions?.snapshotId ?? null,
        simulation: state.plan?.simulation ?? null,
      };
    },

    /**
     * Advances playback by `realDelta` real seconds. Called once per rendered
     * frame; returns true while another frame is needed.
     */
    frame(realDelta) {
      if (state.disposed || state.status !== ViewerStatus.RUNNING) return false;
      clock.tick(realDelta);
      state.scheduler.advanceTo(clock.simTime);
      afterTweens();
      if (state.scheduler.finished) {
        setStatus(ViewerStatus.FINISHED);
        return false;
      }
      return true;
    },

    /** Read-only access for the animations. */
    get tweens() {
      return tweens;
    },
    get plan() {
      return state.plan;
    },
    get mapping() {
      return mapping;
    },
    /** Kitchen configuration the viewer was created with. */
    get kitchen() {
      return kitchen;
    },
    get pizzas() {
      return registry;
    },
    get simTime() {
      return clock.simTime;
    },

    dispose() {
      if (state.disposed) return;
      state.disposed = true;
      stopPlayback();
      events.clear();
      frameListeners.clear();
      sceneListeners.clear();
      registry.clear();
    },
  };
}

/**
 * Where a fresh plan starts: the earliest activity not yet completed, so fixed
 * completed work is not replayed and in-progress work is shown in progress.
 * Work started before the plan origin (negative offset) is joined at the origin.
 */
function firstUnfinishedInstant(plan) {
  const starts = plan.activities.flatMap(({ assembly, cooking }) =>
    [assembly, cooking]
      .filter((activity) => activity.state !== ActivityState.COMPLETED)
      .map((activity) => activity.startOffset)
  );
  return starts.length ? Math.max(0, Math.min(...starts)) : 0;
}
