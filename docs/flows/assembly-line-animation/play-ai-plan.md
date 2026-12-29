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

The plan is chosen on `/visualization3d?plan=<id>` (selector of the page, or the link of the generated plan on the AI page), which requires `plans:read`; no plan is ever loaded by itself. The page reads `GET /preparation-plans/:id`, loads the kitchen configuration the plan was calculated with and passes `input.snapshot.queue.pizzas` and `result` on unchanged (`plan/plan-model.js`). It waits for `whenSceneReady`, because the 3D models load after the page. Each plan gets a new viewer, so its clock and pizzas never mix with those of another plan. The page reads the plan and its kitchen configuration again every 15 seconds; a new status does not restart the playback. If a read fails, the plan stays on screen with a warning that it may be out of date.

A plan that can be played but no longer describes the kitchen is shown with the reasons: superseded, expired proposal, kitchen configuration no longer active, resources changed, layout or assembly line changed, preparation rules changed or resource availability changed. The details and metrics of the plan are below the viewer. The plan is always shown with the resources, the layout and the line of its own versions, and it is not shown when one of them does not exist ([Kitchen version of the plan](../planning-viewer-integration/README.md#kitchen-version-of-the-plan-web10)).

The viewer checks the plan (`validatePlan`) against the operational resources and the kitchen/resource configuration version it was created with, and checks the scene mapping. Every problem is reported; any problem stops the playback and the viewer shows **Blocked** with the first reason. A valid plan is played from its first activity that is not completed, never before the plan origin (or from the current instant when it replaces the plan being played): the clock is moved there, the scheduler is created from the plan and `PLAN_LOADED` lets every animation build its tweens at the planned instants. The badge shows "AI plan · `<snapshotId>`".

### Special pizza simulation (WEB11.7)

A user with `plans:generate` can simulate one more pizza on the same page. `useSpecialPizza` (`plan/use-special-pizza.js`) sends it to `POST /preparation-plans/special-pizza-simulations`, one request at a time, and the simulated plan takes the place of the selected one until the user leaves it. `queue` and `result` of the answer go to the viewer unchanged, and the pizza of `specialPizza.pizzaId` is registered with `special: true`. The simulation is marked in the request form, the playback badge, the timeline and the plan details. It has no id, so it is lost when the page is left, and nothing is stored: no order, plan, execution or stock change. A failure is explained and keeps what was on screen.

The form offers the pizzas and sizes of the order menu, read by `useSpecialPizzaOptions` (`plan/use-special-pizza-options.js`). While they are loading, when they could not be read (with "Try again") or when there is no size or no supported dough, it says so and offers nothing in their place. `plan/special-pizza-options.js` also gives the ingredients: active components whose type has a `preparationRole` in the menu and with at least one configured size.

The size and ingredients of a special pizza are chosen in a panel on top of the canvas (VIS09), opened with "Special pizza" in the toolbar of the viewer by users with `plans:generate`, in the demonstration mode only. `Visualization3dPage` keeps the selection while the page is open and passes `plan/special-pizza-overlay.jsx` through `KitchenViewer` to `KitchenScene`, which shows it beside the canvas in the DOM. `plan/special-pizza-overlay-model.js` gives the buttons of each component type, the summary and the allergens. The camera only listens to the canvas and to keys pressed on the view itself, so the panel needs no listener of its own and moves nothing.

`plan/special-pizza-bom.js` (`resolveBom`) resolves the selection for its size: the dough units and one entry per ingredient, with the stock units of `GET /orders/menu` (`components[].prices[].stockUnits`). The same function checks a selection made by hand and one started from a pizza of the menu. The panel shows the dough units and the number of ingredients of a valid recipe, or else every problem with the name of what causes it:

- **Selection:** no size or no dough, or a size or ingredient that is no longer available.
- **Size configuration:** an ingredient without a configuration for the size, or a dough without dough units for it.
- **Preparation times:** no active kitchen, no timing rule for the size, or a parameter of the rule missing. `useKitchenTiming` reads them from `GET /kitchen-configurations/active` and uses the highest `preparationRuleVersions` version, the one the back end sends to the AI service. Until they are read the recipe is not valid.

A missing value is never replaced by a default. A recipe of the menu that breaks the rules is refused before it changes the selection; the ingredients that are not available come with their names in `pizzas[].unavailableComponents`. The back end and the AI service still check the pizza when it is simulated.

"Special Order!" creates the request of a valid selection (`plan/special-pizza-order.js`). While the selection is not valid the button is disabled and described by the reasons shown above it. The request is only a simulation:

- **Id:** a UUID v4 (`requestId`), created with the first press and kept while the selection does not change, also when the panel is closed. A changed selection has no request until the button is pressed again, and then it has another id.
- **Group:** the pizza is `special-{requestId}`, alone in the group `special-group-{requestId}`, with `simulated: true` and `deliveryMarker: null`. The back end builds the same ids from `requestId`, so the pizza of the panel is the pizza of the plan.
- **Body:** `body` is what `POST /preparation-plans/special-pizza-simulations` receives: a `PERSONALIZED` pizza with the chosen size and ingredients. `pizzaProductId` is required by the endpoint; it is the pizza of the menu the selection started from, or else the first one offered in the size.

Creating the request calls no endpoint: `Visualization3dPage` keeps it in memory. Sending it to the AI and the highlight and tracking in the 3D scene are part of VIS10, with the same hook: `simulate(order.body)`.

A special pizza has no operational effect: no order, stock change, execution, delivery marker or plan. Each level has a test for it:

| Level | Test | What it checks |
| --- | --- | --- |
| Panel | `frontend/test/e2e/vis09-special-pizza-overlay.spec.js` | Every request of the browser, whatever its method, from opening the panel to leaving the page: only reads (`GET`), apart from the session |
| Request | `frontend/test/features/visualization3d-special-pizza-order.test.js` | Creating the request calls nothing; sending it calls only the simulation endpoint |
| Back end | `backend/test/api/special-pizza-side-effects.test.js` | The whole application with repositories that only answer reads: a simulated, repeated, refused or failed special pizza calls no other method |
| Real system | `backend/test-flows/special-pizza-simulation-test-flow.http` | Orders, queue, stock, executions, plans and the Active plan are the same before and after; the special pizza has no execution and cannot be started |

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
    opt Data missing or stale later (WEB10)
        spa->>viz: setUnavailable(reason)
        viz-->>spa: Status "unavailable" + reason
    end
    deactivate spa
```

See the [README](./README.md) for the notation key, the plan checks and the element catalogue.
