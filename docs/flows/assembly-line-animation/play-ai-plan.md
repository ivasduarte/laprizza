# VIS08 UC2 - Play the Selected AI Plan

| Attribute        | Value                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C4 view          | Dynamic diagram, Level 2 (Container)                                                                                                                                                                                                                                                                                                                                                                                        |
| SAD view         | Process View, Level 2                                                                                                                                                                                                                                                                                                                                                                                                       |
| Containers       | Web Application, 3D Visualization                                                                                                                                                                                                                                                                                                                                                                                           |
| Endpoints        | None called by the viewer. The Web Application obtains the pizzas and the selected plan from the back end (WEB10, WEB11) and passes them through the `KitchenViewer` API.                                                                                                                                                                                                                                                   |
| Allowed roles    | Users with the `kitchen:read` permission (MANAGER, EMPLOYEE), who see the playback on `/visualization3d`                                                                                                                                                                                                                                                                                                                    |
| Success response | `loadPlan` returns `{ ok: true, problems: [] }` and the plan plays (mode "AI plan")                                                                                                                                                                                                                                                                                                                                         |
| Error handling   | Invalid, infeasible or incompatible plan, unknown pizza or resource, missing 3D element: `{ ok: false, problems }`, status **Blocked** with the first reason. On opening, a plan or kitchen that cannot be read, or a version that does not exist: the page shows an error message and does not open the viewer. A later read that fails: the plan stays on screen with a warning. Never a fallback to the standalone mode. |
| ADRs             | [ADR-0062](../../adr/0062-plan-driven-playback-with-tween-js-on-a-shared-simulation-clock.md)                                                                                                                                                                                                                                                                                                                               |

## Description

The Web Application (WEB11) has a selected plan, in the versioned planning contract 1.1 shared with the back end and the AI (`ai-scheduling/fixtures/schedule-example.json`). It first sends the pizzas of the plan with `upsertPizzas`: the registry keeps one pizza per work item id (repeated feed updates update it, never create a second one) with its group, size, BOM components and arrival metadata, and rejects invalid items with a reason. It then calls `loadPlan(plan.result)`.

The plan is chosen on `/visualization3d?plan=<id>` (selector of the page, or the link of the generated plan on the AI page), which requires `plans:read`; no plan is ever loaded by itself. The page reads `GET /preparation-plans/:id`, loads the kitchen configuration the plan was calculated with and passes `input.snapshot.queue.pizzas` and `result` on unchanged (`plan/plan-model.js`). It waits for `whenSceneReady`, because the 3D models load after the page. Each plan gets a new viewer, so its clock and pizzas never mix with those of another plan. The page reads the plan and its kitchen configuration again every 15 seconds; a new status does not restart the playback. If a read fails, the plan stays on screen with a warning that it may be out of date.

A plan that can be played but no longer describes the kitchen is shown with the reasons: superseded, expired proposal, kitchen configuration no longer active, resources changed, layout or assembly line changed, preparation rules changed or resource availability changed. The details and metrics of the plan are below the viewer. The plan is always shown with the resources, the layout and the line of its own versions, and it is not shown when one of them does not exist ([Kitchen version of the plan](../planning-viewer-integration/README.md#kitchen-version-of-the-plan-web10)).

The viewer checks the plan (`validatePlan`) against the operational resources and the kitchen/resource configuration version it was created with, and checks the scene mapping. Every problem is reported; any problem stops the playback and the viewer shows **Blocked** with the first reason. A valid plan is played from its first activity that is not completed, never before the plan origin (or from the current instant when it replaces the plan being played): the clock is moved there, the scheduler is created from the plan and `PLAN_LOADED` lets every animation build its tweens at the planned instants. The badge shows "AI plan · `<snapshotId>`".

### Special pizza simulation (WEB11.7)

A user with `plans:generate` can simulate one more pizza on the same page. `useSpecialPizza` (`plan/use-special-pizza.js`) sends it to `POST /preparation-plans/special-pizza-simulations`, one request at a time, and the simulated plan takes the place of the selected one until the user leaves it. `queue` and `result` of the answer go to the viewer unchanged, and the pizza of `specialPizza.pizzaId` is registered with `special: true`. The simulation is marked in the request form, the playback badge, the timeline and the plan details. It has no id, so it is lost when the page is left, and nothing is stored: no order, plan, execution or stock change. A failure is explained and keeps what was on screen.

The form offers the pizzas and sizes of the order menu, read by `useSpecialPizzaOptions` (`plan/use-special-pizza-options.js`). While they are loading, when they could not be read (with "Try again") or when there is no size or no supported dough, it says so and offers nothing in their place. `plan/special-pizza-options.js` also gives the ingredients: active components whose type has a `preparationRole` in the menu and with at least one configured size.

The size and the ingredients can also be chosen in a panel over the canvas (VIS09), which creates a request without sending it: [Choose a Special Pizza](../special-pizza-selection/README.md). The request has a `requestId`; the endpoint uses it, when it is given, for the ids of the pizza and of its group.

```mermaid
sequenceDiagram
    autonumber
    actor manager as Manager
    participant spa as Web Application
    participant api as Back-end API
    participant ai as AI Service
    participant viz as 3D Visualization
    manager->>spa: Choose pizza and size, "Simulate special pizza"
    spa->>api: POST /preparation-plans/special-pizza-simulations
    api->>api: Check the pizza with the order rules, add it to the queue in memory
    api->>ai: POST /service/schedule (simulation: true)
    ai-->>api: Plan with the special pizza
    api-->>spa: 200 { simulated: true, specialPizza, queue, result }
    spa->>viz: upsertPizzas(queue.pizzas, special marked), loadPlan(result)
    viz-->>manager: Playback with the "Simulation" badge
    Note over api: Nothing is stored
```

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
    Note over spa: Plan or kitchen that cannot be read, or version that does not exist:<br/>error message, the viewer is not opened
    activate spa
    spa->>viz: whenSceneReady(listener)
    viz-->>spa: Animations attached (or the kitchen cannot be mapped)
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
    opt A later read of the plan or its kitchen fails (every 15 s)
        spa->>spa: Keep the plan on screen, warn that it may be out of date
    end
    deactivate spa
```

See the [README](./README.md) for the notation key, the plan checks and the element catalogue.
