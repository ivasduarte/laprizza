# VIS08 UC2 - Play the Selected AI Plan

| Attribute        | Value                                                                                                                                                                                                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C4 view          | Dynamic diagram, Level 2 (Container)                                                                                                                                                                                                                                            |
| SAD view         | Process View, Level 2                                                                                                                                                                                                                                                           |
| Containers       | Web Application, 3D Visualization                                                                                                                                                                                                                                               |
| Endpoints        | None called by the viewer. The Web Application obtains the pizzas and the selected plan from the back end (WEB10, WEB11) and passes them through the `KitchenViewer` API.                                                                                                       |
| Allowed roles    | Users with the `kitchen:read` permission (MANAGER, EMPLOYEE), who see the playback on `/visualization3d`                                                                                                                                                                        |
| Success response | `loadPlan` returns `{ ok: true, problems: [] }` and the plan plays (mode "AI plan")                                                                                                                                                                                             |
| Error handling   | Invalid, infeasible or incompatible plan, unknown pizza or resource, missing 3D element: `{ ok: false, problems }`, status **Blocked** with the first reason. Missing or stale data: `setUnavailable(reason)`, status **Unavailable**. Never a fallback to the standalone mode. |
| ADRs             | [ADR-0062](../../adr/0062-plan-driven-playback-with-tween-js-on-a-shared-simulation-clock.md)                                                                                                                                                                                   |

## Description

The Web Application (WEB11) has a selected plan, in the versioned planning contract 1.1 shared with the back end and the AI (`ai-scheduling/fixtures/schedule-example.json`). It first sends the pizzas of the plan with `upsertPizzas`: the registry keeps one pizza per work item id (repeated feed updates update it, never create a second one) with its group, size, BOM components and arrival metadata, and rejects invalid items with a reason. It then calls `loadPlan(plan.result)`.

The viewer checks the plan (`validatePlan`) against the operational resources and the kitchen/resource configuration version it was created with, and checks the scene mapping. Every problem is reported; any problem stops the playback and the viewer shows **Blocked** with the first reason. A valid plan is played from its first activity that is not completed, never before the plan origin (or from the current instant when it replaces the plan being played): the clock is moved there, the scheduler is created from the plan and `PLAN_LOADED` lets every animation build its tweens at the planned instants. The badge shows "AI plan · `<snapshotId>`".

## Diagram

```mermaid
---
title: "VIS08 UC2 - Play the Selected AI Plan - C4 Dynamic, Level 2 (Container)"
---
sequenceDiagram
    autonumber
    participant spa as Web Application<br/>[Container: React, Vite]
    participant viz as 3D Visualization<br/>[Container: WebGL, Three.js, tween.js]

    Note over spa: Pizzas and selected plan obtained from the back end (WEB10, WEB11)
    activate spa
    spa->>viz: upsertPizzas(snapshot.queue.pizzas)
    activate viz
    viz->>viz: Registry: add or update by work item id, keep arrival metadata
    viz-->>spa: { added, updated, rejected }
    spa->>viz: loadPlan(plan.result)
    viz->>viz: Scene mapping: every elementId, dispenser, platform, belt, arms
    viz->>viz: validatePlan(plan, resources, known pizza ids, kitchen/resource version)
    alt Any problem
        viz->>viz: Stop the playback, remove the tweens
        viz-->>spa: { ok: false, problems }, status "blocked" + first reason
        Note over spa: Badge "Blocked" and the reason, no standalone fallback
    else Valid plan
        alt Replaces the AI plan being played
            viz->>viz: Start at the current instant
        else Fresh plan
            viz->>viz: Start at the first activity not completed
        end
        viz->>viz: Seek the clock, create the scheduler (events once, ties by dispatch sequence)
        viz->>viz: Emit PLAN_LOADED: animations rebuild their tweens at the planned instants
        viz->>viz: Update the tweens once (the scene shows the plan even while paused)
        viz-->>spa: { ok: true, problems: [] }, status "running", mode "ai-plan"
        Note over viz: The plan is played as in UC3 - Watch the Pizza Preparation
    end
    deactivate viz
    opt Data missing or stale later (WEB10)
        spa->>viz: setUnavailable(reason)
        viz-->>spa: Status "unavailable" + reason
    end
    deactivate spa
```

See the [README](./README.md) for the notation key, the plan checks and the element catalogue.
