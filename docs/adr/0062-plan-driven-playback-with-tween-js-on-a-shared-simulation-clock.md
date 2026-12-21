# Plan-Driven Playback with tween.js on a Shared Simulation Clock

* Status: accepted
* Deciders: Development Team
* Date: 2026-12-21

Technical Story: [VIS08] AI-Directed Pizza Assembly-Line Animation

## Context and Problem Statement

VIS08 asks the 3D viewer to animate the assembly line following the preparation plan selected by the AI (AI07): the activities run at their offsets from the common plan origin, on the resources the AI assigned, with the AI cooking durations, parallel work stays parallel and FIFO is never imposed. The playback must support an explicit, visible acceleration factor that keeps the current simulated instant and the progress of every activity, a plan may be replaced in the middle of the playback (special pizza, replanning, VIS10/AI08), and missing or invalid plan data must block the playback instead of producing an invented sequence or a default baking time. An optional standalone mode (local FIFO queue, five seconds of cooking) is allowed during development, but must be identified visibly and never activated silently. We must decide how the viewer turns a plan into animation, where time comes from and how the two modes share the work.

## Decision Drivers

* Follow the AI plan exactly: start/end offsets, resources, slots and durations, with no recalculation and no FIFO in AI mode.
* One clock for every preparation activity and transient notification, so ordering and resource use stay consistent at any speed.
* Changing the speed, pausing, loading a plan mid-way or replanning must show each object where the plan puts it at that instant.
* Invalid or incompatible data blocks the playback with a reason; no silent fallback to the standalone mode.
* tween.js is the animation library recommended by SGRAI and chosen by the team (the course teacher asked for it).
* Logic testable in Node without a browser or WebGL (Mock Node.js approach of the project).

## Considered Options

* Tweens started "now" on each event, driven by the wall clock (the usual tween.js usage)
* Poses computed every frame as pure functions of the simulated time, without tween.js
* tween.js tweens started at the planned instants and updated with one shared simulation clock

## Decision Outcome

Chosen option: "tween.js tweens started at the planned instants and updated with one shared simulation clock".

* `simulation-clock.js` holds the only time source: `simTime` (simulated seconds from the plan origin) advances by `realDelta × speed`, with the speed between 1× and 60× (presets 1, 2, 5, 10, 20) and each tick capped at 0.1 s of real time (a hidden tab resumes where it stopped). `setSpeed`, `pause` and `resume` keep the current instant.
* Every animation tween is created with `start(activityStartOffset × 1000)`, the planned instant in simulated milliseconds, and every frame calls `group.update(clock.simTimeMs)`. A tween created late (plan loaded mid-way) therefore jumps to the right progress on its first update, and a speed change needs no rebuilding.
* Sequences are chained tweens (`.chain()`, `.delay()`), which start at the exact end of the previous tween. `repeat`/`yoyo` is not used: in tween.js 23 it restarts at the frame time, not at the planned instant, so the motion would depend on the frame rate.
* `playback-scheduler.js` turns the plan into events (assembly started/finished, cooking started, pizza ready) ordered by instant, then work that ends before work that starts, then the AI dispatch sequence; each event is emitted once, with its planned instant. `FINISHED` is reached only when no pending or in-flight work remains.
* `plan-validator.js` checks the contract before playback (version, status, units, origin, feasibility, kitchen/resource version, intervals, precedence, release, resources, slots, dispatch sequence, resource conflicts) and reports every problem; `scene-mapping.js` maps the resources to 3D elements through their `elementId`. Any problem leaves the viewer `BLOCKED` with the first reason shown; nothing is repaired or defaulted.
* The standalone mode builds a plan in the same contract (`standalone-plan.js`, `simulation: true`, algorithm `standalone-fifo`): FIFO arrival order, 10 s assembly, 5 s cooking, starts at least 2.5 s apart (one crust dispenser). It goes through the same validator, scheduler and animations, and is started only by an explicit action; the mode is always shown in a badge.
* `kitchen-playback.js` implements the `KitchenViewer` API (`loadPlan`, `startStandalone`, `upsertPizzas`, `setSpeed`, `pause`, `resume`, `setUnavailable`, `onEvent`, `getState`, `dispose`) without React or WebGL; the SPA (WEB10/WEB11) drives the viewer only through it. A `PlaybackDriver` inside the R3F `Canvas` calls `frame(delta)` once per rendered frame and requests frames only while the playback runs (the canvas keeps `frameloop="demand"`).

### Positive Consequences

* The scene at any simulated instant depends only on the plan and `simTime`: the same image at 1× or 20×, after a pause or after a replanning.
* The AI plan is never rewritten: acceleration changes only the presentation, and the viewer emits no operational event.
* One playback path for both modes; the standalone mode cannot hide a missing AI plan.
* About 200 Node tests cover the clock, scheduler, validator, standalone plan, controller and animations with real tween.js and Three.js objects.

### Negative Consequences

* Tweens have to be created with planned start times instead of "now", which is not the usual tween.js pattern and must be followed by every new animation.
* A completed tween is removed from its group, so the playback cannot go backwards; a replanning removes every tween and rebuilds them from the new plan.
* Effects that need to react to other moving objects (a crust passing over another) are computed in a per-frame hook after the tweens, not as tweens.

## Pros and Cons of the Options

### Tweens started "now", driven by the wall clock

* Good, because it is the usual tween.js pattern.
* Bad, because a speed change, a pause or a plan loaded mid-way would need every running tween to be rebuilt with recomputed durations.
* Bad, because the pose would depend on when the events were processed, not on the plan.

### Pure functions of the simulated time, without tween.js

* Good, because every pose is a pure function, trivial to test, with nothing to dispose.
* Bad, because the team was asked to use tween.js, and chaining and easing would be rewritten by hand.

### tween.js started at the planned instants, one simulation clock

* Good, because it keeps the determinism of the pure functions with the tween.js chaining and easing.
* Good, because the same clock drives the animations, the timeline and the future transient notifications (VIS12).
* Bad, because `repeat`/`yoyo` cannot be used and every tween must be started at its planned instant.

## Links

* [ADR-0063](./0063-assembly-line-as-one-queue.md) - Assembly line as one queue: belt schedule, arms by role and oven transfers
* [ADR-0039](./0039-adoption-of-r3f-for-3d-module-integration.md) - Adoption of R3F for 3D module integration
* [ADR-0030](./0030-active-configuration-endpoint-and-no-fallback-policy.md) - Active configuration endpoint and no-fallback policy
* [tween.js user guide](https://github.com/tweenjs/tween.js/blob/main/docs/user_guide.md)
