# Planning Data and Viewer Timeline Integration - Design Diagrams (Mermaid)

WEB11 connects the planning inputs, the AI results and the kitchen viewer in the Web Application. A Manager sees the queue and the kitchen a plan will use, generates the plan, reads its metrics and plays it in the 3D kitchen. The plan is always calculated by the AI service and validated by the back end; the Web Application only shows it.

Process View (SAD), Level 2, documented as C4 dynamic diagrams of the **Web Application**, **Back-end API**, **AI Scheduling Module** and **3D Visualization** containers. The contract is in [Scheduling Contract](../ai-preparation-scheduling/schedule-contract.md), the playback in [Play the Selected AI Plan](../assembly-line-animation/play-ai-plan.md) and the demonstration in [Demonstration Scenarios](./demo-scenarios.md).

## Use Cases

```mermaid
flowchart LR
    manager(["LaPrizza Manager<br/>[Person]"])
    employee(["Employee<br/>[Person]"])

    uc1(["UC1 - Generate a Plan from the Current Queue"])
    uc2(["UC2 - Read the Details and Metrics of a Plan"])
    uc3(["UC3 - Play a Plan in the 3D Kitchen"])
    uc4(["UC4 - Simulate a Special Pizza"])

    manager --> uc1
    manager --> uc2
    manager --> uc3
    manager --> uc4
    employee --> uc2
    employee --> uc3
    uc1 -.->|"Includes"| uc2
    uc4 -.->|"Includes"| uc3

    classDef person fill:#08427b,stroke:#073b6f,color:#fff
    class manager,employee person
```

| Use case | Page                                                                 | Endpoints                                                                                                                          | Permission                          |
| -------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| UC1      | `/ai?tab=preparation`                                                | `GET /pizza-queue`, `GET /preparation-plans/missing-work`, `GET /ai-data/snapshot`, `POST /preparation-plans`                      | `plans:generate`                    |
| UC2      | `/ai?tab=preparation` after generating, `/visualization3d?plan=<id>` | `GET /preparation-plans/:id`                                                                                                       | `plans:read`                        |
| UC3      | `/visualization3d?plan=<id>`                                         | `GET /preparation-plans`, `GET /preparation-plans/:id`, `GET /kitchen-configurations/:id`, `GET /assembly-line-configurations/:id` | `kitchen:read` and `plans:read`     |
| UC4      | `/visualization3d`                                                   | `GET /orders/menu`, `POST /preparation-plans/special-pizza-simulations`                                                            | `kitchen:read` and `plans:generate` |

## From the queue to the 3D kitchen

```mermaid
---
title: "WEB11 UC1 to UC3 - From the Queue to the 3D Kitchen - C4 Dynamic, Level 2 (Container)"
---
sequenceDiagram
    autonumber
    actor manager as Manager<br/>[Person]
    participant spa as Web Application<br/>[Container: React, Vite]
    participant api as Back-end API<br/>[Container: Node.js, Express]
    participant ai as AI Scheduling Module<br/>[Container: SWI-Prolog]
    participant viz as 3D Visualization<br/>[Container: Three.js, tween.js]

    manager->>spa: Open "Preparation plan"
    spa->>api: GET /pizza-queue, /preparation-plans/missing-work, /ai-data/snapshot
    api-->>spa: Waiting pizzas, orders that cannot be planned, active kitchen
    manager->>spa: Choose method and horizon, "Generate plan"
    spa->>api: POST /preparation-plans (Idempotency-Key)
    api->>api: Read the queue and the kitchen again, build the snapshot
    api->>ai: POST /service/schedule { request, snapshot }
    ai-->>api: Plan (contract 1.1)
    api->>api: Store it as PROPOSED, with its input
    api-->>spa: 201 Plan
    spa-->>manager: Versions, method, origin, objective by priority, tables, activities, diagnostics
    manager->>spa: "View this plan in the 3D kitchen"
    spa->>api: GET /preparation-plans/:id, then its kitchen and assembly line
    api-->>spa: Plan with input and result, kitchen configuration, line
    spa->>viz: upsertPizzas(input.snapshot.queue.pizzas), loadPlan(result)
    alt The plan does not match the kitchen or is invalid
        viz-->>spa: Blocked, with the reason
    else Valid plan
        viz-->>spa: Running
        loop Every 15 seconds
            spa->>api: GET the plan and its kitchen
            api-->>spa: Current state
            spa-->>manager: Warning when the plan is out of date
        end
    end
```

## Where each value comes from

| Value                                        | Source                                               | Web Application                            |
| -------------------------------------------- | ---------------------------------------------------- | ------------------------------------------ |
| Sequence, resources, start, end and duration | `result` of the AI service                           | Passed to the viewer unchanged             |
| Waiting, readiness gap and totals            | `result.tables`, `result.objective`                  | Shown in the order of `objective.priority` |
| Clock times                                  | `result.planOrigin` + offset in seconds              | Only conversion made (`timeAt`)            |
| Pizzas and components                        | `input.snapshot.queue` of the plan                   | Passed to the viewer unchanged             |
| Kitchen and versions                         | Configuration `inputVersions.kitchenConfigurationId` | Compared with the versions of the plan     |
| Orders, executions and stock                 | Back end                                             | Never written by these pages               |

## State of a plan in the viewer

| Situation                                                                                          | Result                                |
| -------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Valid and current                                                                                  | Plays                                 |
| Resources changed (`resourceConfigVersion`), unknown pizza or resource, invalid times or conflicts | **Blocked** with the reason           |
| Rules or availability changed, kitchen no longer active, plan superseded or expired                | Plays with a warning                  |
| The state could not be read again                                                                  | Plays with a warning, and tries again |

## Element catalogue

| Element                                                                                                              | Type                        | Responsibility                                                  |
| -------------------------------------------------------------------------------------------------------------------- | --------------------------- | --------------------------------------------------------------- |
| `features/ai/preparation/preparation-panel.jsx`, `planning-inputs.jsx`, `preparation-model.js`, `preparation-api.js` | Web Application, React      | Inputs, form, limits and generation with an Idempotency-Key     |
| `features/ai/preparation/plan-details.jsx`, `plan-details-model.js`, `plan-diagnostics.jsx`                          | Web Application, React      | Details, metrics and diagnostics, shared by both pages          |
| `features/visualization3d/visualization3d-page.jsx`, `plan/plan-selector.jsx`, `plan/plan-notes.jsx`                 | Web Application, React      | Choice of the plan, warnings and periodic refresh               |
| `features/visualization3d/plan/plan-model.js`, `use-plan-playback.js`                                                | Web Application, JavaScript | Input of the viewer, warnings, loading after the scene is ready |
| `features/visualization3d/plan/special-pizza-form.jsx`, `use-special-pizza.js`, `special-pizza.js`                   | Web Application, React      | Special pizza simulation                                        |
| `features/visualization3d/playback/`                                                                                 | 3D Visualization            | Validation, shared clock and animation (VIS08)                  |
| `ai-scheduling/fixtures/schedule-example.json`                                                                       | JSON                        | Shared example of request, snapshot and result                  |

## Notes

- **Not in WEB11:** saving, activating and comparing plans (WEB09), session recovery (WEB10), ingredient buttons (VIS09) and the tracking of the special pizza in the scene (VIS10).
- **Operational mode (BCK17):** the chosen plan, its warnings, its details and the special pizza belong to the demonstration mode. The operational mode only plays the Active plan, in its own playback, and choosing another plan returns to the demonstration mode.
- **Speed:** the speed factor only changes the presentation ([Control the Playback](../assembly-line-animation/control-playback.md)).
- **Tests:**
  - Front end: `test/ai/preparation-model.test.js`, `test/ai/plan-details-model.test.js`, `test/features/visualization3d-plan-model.test.js`, `visualization3d-ai-plan-speed.test.js`, `visualization3d-special-pizza.test.js`, `visualization3d-kitchen-playback.test.js`.
  - Contract: `backend/test/contract/schedule-contract.schema.test.js` and the Prolog tests read the same example as the front end.
  - End to end, mocked API: `frontend/test/e2e/web11-preparation-plan.spec.js`, `web11-planning-viewer.spec.js`.
  - Integration, real API, database and AI service: `backend/test-flows/planning-viewer-test-flow.http`.
