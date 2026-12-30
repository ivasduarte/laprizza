# Assembly-Line Animation - Design Diagrams (Mermaid)

The AI-directed assembly-line animation (VIS08) shows the pizza preparation in the 3D kitchen: crusts drop from the dispenser, travel along the belt while the robotic arms deposit the ingredients, and cook in the oven and slot assigned by the AI, following the selected preparation plan (AI07) with its sequence, resources and durations. The assembly employees are shown as labels over the crusts and on a timeline linked to the scene. An optional standalone simulation (local FIFO queue, five seconds of cooking) is available for development and demonstrations. Everything happens in the browser, in the **3D Visualization** module embedded in the **Web Application**: the viewer calls no endpoint. It receives the pizzas and the plan from the Web Application (WEB10, WEB11) through the `KitchenViewer` API, and the kitchen layout and operational resources from the active kitchen configuration ([WEB06 UC3](../kitchen-configuration/get-active-kitchen-configuration.md), BCK13).

Process View (SAD), Level 2, documented as C4 dynamic diagrams of the **Web Application** and **3D Visualization** containers. No back end is involved in the playback, so the diagrams show no components.

## Use Cases

```mermaid
flowchart LR
    manager(["LaPrizza Manager<br/>[Person]"])
    webapp(["Web Application<br/>[Container]"])
    viz3d(["3D Visualization Module<br/>[Container]"])

    v1(["VIS08 UC1 - Run the Standalone Simulation"])
    v2(["VIS08 UC2 - Play the Selected AI Plan"])
    v3(["VIS08 UC3 - Watch the Pizza Preparation"])
    v4(["VIS08 UC4 - Follow Employees and Oven Slots"])
    v5(["VIS08 UC5 - Control the Playback"])

    manager --> v1
    manager --> v3
    manager --> v4
    manager --> v5
    webapp -->|"Provides pizzas and plan"| v2
    viz3d -->|"Animates"| v1
    viz3d -->|"Animates"| v2
    viz3d -->|"Animates"| v3
    viz3d -->|"Re-renders"| v4
    viz3d -->|"Re-renders"| v5

    classDef person fill:#08427b,stroke:#073b6f,color:#fff
    classDef container fill:#438dd5,stroke:#3c7fc0,color:#fff
    class manager person
    class webapp,viz3d container
```

The use cases are described in the Use Case Views: [VIS08](../../analysis/use-case-views.md#vis08-ai-directed-pizza-assembly-line-animation).

## Diagrams

| Use case                                                                            | Trigger                                                             | Pages              | Result                                                                                                   | Document                             |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| [VIS08 UC1 - Run the Standalone Simulation](./run-standalone-simulation.md)         | "Start simulation" and "+ Simulated pizza" buttons                  | `/visualization3d` | Local FIFO plan (10 s assembly, 5 s cooking) played and marked as a simulation                           | `run-standalone-simulation.md`       |
| [VIS08 UC2 - Play the Selected AI Plan](./play-ai-plan.md)                          | Web Application calls `upsertPizzas` then `loadPlan` (WEB10, WEB11) | `/visualization3d` | Plan validated and played, or the viewer blocked with the reason                                         | `play-ai-plan.md`                    |
| [VIS08 UC3 - Watch the Pizza Preparation](./watch-pizza-preparation.md)             | A plan is playing                                                   | `/visualization3d` | Crusts fall, queue on the belt, receive their ingredients and go into their oven slot at the AI instants | `watch-pizza-preparation.md`         |
| [VIS08 UC4 - Follow Employees and Oven Slots](./follow-employees-and-oven-slots.md) | A plan is playing; "Timeline" button                                | `/visualization3d` | Employee labels over the crusts, slot indicators over the ovens, timeline with a cursor                  | `follow-employees-and-oven-slots.md` |
| [VIS08 UC5 - Control the Playback](./control-playback.md)                           | Speed buttons (1×, 2×, 5×, 10×, 20×), "Pause"/"Resume"              | `/visualization3d` | Playback accelerated or paused at the same simulated instant                                             | `control-playback.md`                |

## Viewer modes

The page `/visualization3d` has two modes (BCK17). It always opens in demonstration; users with `preparations:progress` can choose the operational mode (`mode-switch.jsx`, `use-operational-mode.js`).

```mermaid
stateDiagram-v2
    direction LR
    state "Demonstration" as demonstration
    state "Operational" as operational
    [*] --> demonstration
    demonstration --> operational : chosen by the user
    operational --> demonstration : chosen by the user, or permission lost
```

| Mode | Plays | Records |
| ---- | ----- | ------- |
| Demonstration | The standalone simulation, or a plan given to the viewer | Nothing |
| Operational | The Active plan, loaded when the mode starts and when another plan becomes active | Only the transitions that the user confirms in the operational panel ([UC8 - Record the Progress of a Pizza](../customer-orders/record-progress.md)) |

- The operational mode needs an Active plan made for the active kitchen configuration and its current resources, and an assembly line (`unavailability`). When the plan no longer fits, it is blocked and a new plan is offered ([Incompatible plans and replanning](../planning-viewer-integration/README.md#incompatible-plans-and-replanning-web10)).
- A transition can be confirmed only while the Active plan is on screen at 1× and not paused (`reportingBlock`). A plan that finished playing does not block it, because the real work may be late.
- The simulation buttons are not shown in the operational mode, and simulated pizzas never appear in its panel. Each mode has its own playback.
- The events of the viewer are never sent to the back end: the animation does not prove that a pizza was made.
- Leaving or reloading the page returns to demonstration.
- Tests: `operational-mode.test.js`, `e2e/bck17-operational-mode.spec.js` and `e2e/web10-incompatible-plan.spec.js`.

## Playback modes

| Mode                  | Started by                                     | Plan                                                                                                       | Badge                                               |
| --------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Standalone simulation | "Start simulation" (explicit action only)      | Built locally in the shared contract: FIFO arrival order, 10 s assembly, 5 s cooking, starts ≥ 2.5 s apart | "Standalone simulation · FIFO, 5 s baking" (yellow) |
| AI plan               | `loadPlan(plan)` called by the Web Application | The selected AI plan (`result` of the planning contract 1.1), played as it is                              | "AI plan · `<snapshotId>`" (blue)                   |

A missing or invalid AI plan never starts the standalone mode. With an invalid plan the viewer stays in AI mode, with the status **Blocked** and the reason under the badges. When the plan or its kitchen cannot be read on opening, or one of its versions does not exist, the page shows an error message and does not open the viewer. When a later read fails, the plan stays on screen with a warning that it may be out of date.

## Playback states

| Status        | Meaning                                                      | Frames                |
| ------------- | ------------------------------------------------------------ | --------------------- |
| `idle`        | Nothing loaded yet                                           | None                  |
| `running`     | The simulation clock advances and the scene is animated      | Requested every frame |
| `paused`      | The clock is stopped at the current instant                  | None                  |
| `blocked`     | The plan or the scene mapping was rejected (reason shown)    | None                  |
| `unavailable` | Set by `setUnavailable(reason)`; no page calls it today      | None                  |
| `finished`    | No scheduled pending or in-flight work remains               | None                  |

## Plan checks

`validatePlan` (`plan-validator.js`) reports every problem of the received plan; `buildSceneMapping` (`scene-mapping.js`) checks that the scene can show it. Any problem blocks the playback.

| Code                                                            | Rule                                                                                                                |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `NOT_A_PLAN`                                                    | The plan is an object with an `activities` list                                                                     |
| `UNSUPPORTED_VERSION`, `NOT_OK_STATUS`, `UNSUPPORTED_TIME_UNIT` | Contract version 1.1, status `ok`, time unit `seconds`                                                              |
| `INVALID_PLAN_ORIGIN`                                           | `planOrigin` is an ISO-8601 timestamp with timezone                                                                 |
| `INFEASIBLE`                                                    | `diagnostics.feasible` is true (otherwise the AI errors are shown)                                                  |
| `VERSION_MISMATCH`                                              | `kitchenConfigurationId` and `resourceConfigVersion` match the loaded configuration (replanning required)           |
| `INVALID_ACTIVITY`, `DUPLICATE_PIZZA`, `UNKNOWN_PIZZA`          | Each pizza has an assembly and a cooking activity, is planned once and is known to the viewer                       |
| `REJECTED_PIZZA`                                                | The data of the pizza is valid: group, size and components (units can be `null`, except in the dough)               |
| `INVALID_INTERVAL`                                              | Offsets ≥ 0, duration > 0, `end = start + duration`, known state                                                    |
| `BEFORE_RELEASE`, `COOKING_BEFORE_ASSEMBLY`                     | Assembly not before the release; cooking not before the assembly ends                                               |
| `UNKNOWN_RESOURCE`, `WRONG_RESOURCE_TYPE`, `INVALID_SLOT`       | Employee and oven ids exist with the right type; slot within `1..capacity`                                          |
| `DISPATCH_MISMATCH`                                             | The dispatch sequence lists every planned pizza exactly once                                                        |
| `RESOURCE_CONFLICT`                                             | One pizza per employee and per oven slot at a time (half-open intervals)                                            |
| `UNMAPPED_RESOURCE`, `MISSING_LINE_PART`, `NO_ROBOTIC_ARM`      | Every resource `elementId` exists in the kitchen or the line; the line has a dispenser, a platform, a belt and arms |

## Assembly line queue

Every value is a share of the AI duration of the activity, so the animation fits the plan at any duration and speed (`belt-schedule.js`, `deposition-schedule.js`, `oven-animation.js`).

| Step                 | Rule                                                                                                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entry order          | Planned assembly start, then the AI dispatch sequence                                                                                                                                                   |
| Fall                 | 5% of the assembly, from the dispenser chute onto the platform; the chute pushes down 5 cm and back                                                                                                     |
| Wait on the platform | Until the platform is free and the crust ahead is one diameter (0.7 m) into the belt                                                                                                                    |
| Slide                | 5% of the assembly, from the platform onto the belt entry                                                                                                                                               |
| Belt                 | Linear until the planned assembly end; stop point = end of the belt or one diameter behind every earlier crust still on the belt                                                                        |
| No room to wait      | If waiting leaves less than 50% of the assembly for the belt, the crust goes at once and passes 12 cm over a slower crust                                                                               |
| Ingredients          | Each sauce, cheese or topping BOM entry once, by an arm of its role, when the crust is under it; the arm dips for a third of the time under it (0.3 s to 1.5 s)                                         |
| Wait for the oven    | The crust stays at its stop point until its planned cooking start, also when it was assembled before the plan origin; with a full belt, new crusts share the belt entry                                 |
| Transfer to the oven | At the planned cooking start, within 20% of the cooking (at most 1.5 s): arc to an oven in line, L-shaped path along the branch belt to an oven beside it, high arc to an oven elsewhere in the kitchen |
| Cooking              | One indicator per slot above the oven: raw to baked colour and a bar over the AI cooking duration                                                                                                       |
| Ready                | At the planned cooking end the slot empties and the pizza leaves the scene                                                                                                                              |

## Playback controls

| Control           | Values                       | Effect                                                                                                                       |
| ----------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Start simulation  | -                            | Builds and plays the standalone plan from the simulated pizzas (restarts at 0)                                               |
| + Simulated pizza | Enabled in standalone mode   | Adds a local pizza (`sim-N`): 1 to 3 dough units, sauce, cheese, 0 to 3 different toppings; replans from the current instant |
| Pause / Resume    | Enabled while running/paused | Stops or restarts the simulation clock at the same instant                                                                   |
| Speed             | 1×, 2×, 5×, 10×, 20×         | Simulated seconds per real second; the current instant and every activity's progress are kept                                |
| Timeline          | Shown by default             | Shows or hides the timeline of employees and oven slots                                                                      |

## Business rules shown in the diagrams

- **The AI plan governs the playback:** every activity runs at its own offset from the common plan origin, on the employee, oven and slot assigned by the AI, with the AI duration. The dispatch sequence only breaks ties between events at the same instant. The viewer never recalculates durations, imposes FIFO or substitutes baking times.
- **Parallel work stays parallel:** two employees assemble at the same time and several pizzas cook at the same time in one oven, up to its capacity.
- **No silent fallback:** a missing, invalid or incompatible plan (wrong version, unknown pizza or resource, missing 3D element) leaves the viewer blocked with the reason; the standalone mode is started only by its button and is always identified by its badge.
- **Shared simulation clock:** one clock (`simulation-clock.js`) drives every tween; tweens start at the planned instants in simulated milliseconds and are updated with `simTimeMs`. Each tick is capped at 0.1 s of real time, so a hidden tab resumes where it stopped instead of jumping over activities.
- **Acceleration changes only the presentation:** the speed factor (1× to 20× in the panel, up to 60× in the clock) scales every activity consistently and keeps the current instant; the plan, its units and its values are not changed and no operational event is generated.
- **Replanning:** loading a plan while another one plays keeps the current instant; a fresh plan starts at its first activity that is not completed, so completed work is not replayed. Work started before the plan origin keeps its real, negative offsets (contract 1.1): the playback joins it at the origin, already in progress, and the timeline cuts its bar there. A planned activity before the origin is rejected. Every tween is rebuilt from the new plan, so the scene shows each object where the new plan puts it.
- **Stop:** the playback reaches `finished` only after the last planned cooking ends (no scheduled pending or in-flight work).
- **One crust per spot:** crusts never share the platform or, unless the belt is full, the belt entry, and a crust never moves through another one (see the queue table).
- **Employees without human models:** the employee assembling a pizza is a label over its crust and a row of the timeline, in the same colour. Labels of crusts at the same point are placed apart, so all of them can be read.
- **Assembled pizzas waiting for an oven:** a pizza assembled before the plan origin stands on the belt from the start, with its ingredients, until its cooking starts; its assembly has no bar in the timeline, only its cooking. The panel says how many pizzas are assembled and not yet cooking at the simulated instant (`waitingForOven`), whether they were assembled before or during the plan, because all of them are on the belt. The count comes from the plan in the three modes (standalone, AI plan and operational), never from the real executions, and is hidden at zero.
- **On-demand rendering:** the canvas keeps `frameloop="demand"`; the `PlaybackDriver` requests a frame from `useFrame` only while the playback runs, and the status or plan changes request one.
- **Clean-up:** leaving the route disposes the playback (`useKitchenPlayback`): animation tweens, frame and event listeners, pizza actors, slot indicators, labels and their textures are released. A disposed playback accepts subscriptions without emitting (React `StrictMode` remounts children before parents) and rejects commands.
- **Errors stay in the viewer:** a rendering error of the 3D scene is caught by an error boundary around `KitchenScene`, which shows the error and a "Reload the viewer" button; the rest of the SPA keeps working.
- **Access:** the playback runs in the viewer of `/visualization3d`, which requires the `kitchen:read` permission (Manager, Employee). The Kitchen Configuration page shows the viewer without playback.
- **No persistence and no endpoint:** the playback lives in memory and records nothing (the operational panel, outside the playback, does: see [Viewer modes](#viewer-modes)); pizzas, plans and operational data come from the Web Application, and simulated pizzas never leave the browser.

## Related ADRs

| ADR                                                                                                    | Decision                                                                   | Status   |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- | -------- |
| [ADR-0062](../../adr/0062-plan-driven-playback-with-tween-js-on-a-shared-simulation-clock.md)          | Plan-driven playback with tween.js on a shared simulation clock            | Accepted |
| [ADR-0063](../../adr/0063-assembly-line-as-one-queue.md)                                               | Assembly line as one queue: belt schedule, arms by role and oven transfers | Accepted |
| [ADR-0039](../../adr/0039-adoption-of-r3f-for-3d-module-integration.md)                                | Adoption of R3F for 3D module integration                                  | Accepted |
| [ADR-0030](../../adr/0030-active-configuration-endpoint-and-no-fallback-policy.md)                     | Active configuration endpoint and no-fallback policy                       | Accepted |
| [ADR-0019](../../adr/0019-internationalization-of-the-web-application-%28english-and-portuguese%29.md) | Internationalization of the Web Application (English and Portuguese)       | Accepted |

## Notation key

| Notation                       | Meaning                                                                                     |
| ------------------------------ | ------------------------------------------------------------------------------------------- |
| Actor (stick figure)           | Person using the system, with the role shown in the label                                   |
| Participant "Web Application"  | Container (React, Vite) that holds the pages, the playback panel and the timeline           |
| Participant "3D Visualization" | Container (WebGL, Three.js, tween.js) that holds the scene, the playback and the animations |
| Participant label              | `Name`, followed by `[Type: technology]`                                                    |
| Solid arrow                    | Call or request                                                                             |
| Dashed arrow                   | Return value or response                                                                    |
| Arrow to the same participant  | Work done inside that container                                                             |
| Number on an arrow             | Order of the interaction (autonumber)                                                       |
| `alt` / `else` frame           | Alternative flows, only one of them runs                                                    |
| `loop` frame                   | Flow that repeats                                                                           |
| `opt` frame                    | Optional flow                                                                               |
| `Note`                         | Reference to another diagram or a remark                                                    |

## Element catalogue

The diagrams show only containers. The table lists the front-end modules inside them (`frontend/src/features/visualization3d/playback/` unless stated otherwise), for reference.

| Element                                                                | Type                            | Technology                     | Responsibility                                                                                                                                              | Used in            |
| ---------------------------------------------------------------------- | ------------------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| Manager                                                                | Person                          | -                              | Back-office user with the MANAGER role (the Employee, with `kitchen:read`, sees the same viewer)                                                            | UC1, UC3, UC4, UC5 |
| Web Application                                                        | Container                       | React, Vite                    | Hosts the viewer on `/visualization3d` (`KitchenViewer` with `withPlayback`), the playback panel and the timeline; provides pizzas and plans (WEB10, WEB11) | All                |
| 3D Visualization                                                       | Container                       | WebGL, Three.js, R3F, tween.js | Renders the kitchen and animates the assembly line                                                                                                          | All                |
| `kitchen-viewer-api.js`                                                | Module of the 3D Visualization  | JavaScript                     | `KitchenViewer` methods, modes, statuses and event types; `createViewerEvents`                                                                              | All                |
| `kitchen-playback.js`                                                  | Module of the 3D Visualization  | JavaScript, tween.js `Group`   | `KitchenViewer` implementation: registry, validation, mapping, scheduler, clock, tweens, `frame(delta)`, `onFrame`, `dispose`                               | All                |
| `use-kitchen-playback.js`, `playback-driver.jsx`                       | Modules of the 3D Visualization | React, R3F `useFrame`          | One playback per kitchen and line, disposed on change or unmount; one `frame(delta)` per rendered frame                                                     | All                |
| `simulation-clock.js`                                                  | Module of the 3D Visualization  | JavaScript, pure               | Simulated time, speed (1× to 60×, presets), pause, seek, tick cap                                                                                           | UC2, UC3, UC5      |
| `plan-contract.js`, `plan-validator.js`                                | Modules of the 3D Visualization | JavaScript, pure               | Contract constants and runtime checks of the plan                                                                                                           | UC1, UC2           |
| `playback-scheduler.js`                                                | Module of the 3D Visualization  | JavaScript, pure               | Timed events in playback order, emitted once; pizza phase and activity progress                                                                             | UC1, UC2, UC3      |
| `pizza-registry.js`                                                    | Module of the 3D Visualization  | JavaScript, pure               | Pending pizzas by stable work item id, arrival metadata, idempotent upserts, rejected items with reasons                                                    | UC1, UC2           |
| `standalone-plan.js`, `simulated-pizzas.js`                            | Modules of the 3D Visualization | JavaScript, pure               | Standalone FIFO plan in the shared contract; local simulated pizzas; time formatting                                                                        | UC1                |
| `scene-mapping.js`                                                     | Module of the 3D Visualization  | JavaScript, pure               | Resources to 3D elements by `elementId`, line parts (longest belt is the main one), arm groups by role                                                      | UC2, UC3           |
| `line-geometry.js`, `oven-geometry.js`                                 | Modules of the 3D Visualization | JavaScript, Three.js math      | Anchor points of the line and of the ovens (in the line or in the kitchen, converted to the line frame)                                                     | UC3, UC4           |
| `belt-schedule.js`, `deposition-schedule.js`                           | Modules of the 3D Visualization | JavaScript, pure               | Queue of the crusts (fall, wait, slide, belt, stop point, pass-over) and the deposition instants of each ingredient                                         | UC3                |
| `line-animations.jsx`                                                  | Module of the 3D Visualization  | React, Three.js                | Mounts the animations inside the line group (line-local coordinates) and disposes them                                                                      | UC3, UC4           |
| `animations/pizza-actors.js`                                           | Module of the 3D Visualization  | Three.js                       | One group per pizza (crust and its ingredients), created imperatively                                                                                       | UC3                |
| `animations/belt-animation.js`                                         | Module of the 3D Visualization  | tween.js, Three.js             | Crust falls, waits, slides and belt motion; chute pulse; belt slats and rollers; pass-over lift                                                             | UC3                |
| `animations/arm-animation.js`                                          | Module of the 3D Visualization  | tween.js, Three.js             | Arm dips (shoulder and elbow) and ingredient meshes (sauce, cheese, toppings)                                                                               | UC3                |
| `animations/oven-animation.js`                                         | Module of the 3D Visualization  | tween.js, Three.js             | Transfer paths into the ovens and slot indicators                                                                                                           | UC3, UC4           |
| `animations/employee-markers.js`, `timeline-model.js`                  | Modules of the 3D Visualization | Three.js `Sprite`, JavaScript  | Employee labels over the crusts; rows and bars of the timeline; employee colours                                                                            | UC4                |
| `playback-panel.jsx`, `playback-timeline.jsx`, `use-playback-state.js` | Modules of the Web Application  | React                          | Mode and status badges, reason, simulated time, pizzas waiting for an oven, buttons, speed presets, timeline                                                | UC1, UC4, UC5      |
| `shared/ui/feedback/error-boundary.js`                                 | Module of the Web Application   | React                          | Keeps a viewer error inside the viewer                                                                                                                      | All                |
| `shared/i18n/vis08-messages.js`                                        | Module of the Web Application   | i18next                        | Texts of the playback panel and timeline in English and Portuguese                                                                                          | UC1, UC4, UC5      |

## Notes

- **Integration order (WEB11):** the Web Application must send the pizzas of the plan (`upsertPizzas`, same shape as `snapshot.queue.pizzas` of the planning contract) before the plan (`loadPlan(plan.result)`): the validator rejects pizzas the viewer does not know. `usePlanPlayback` (`plan/use-plan-playback.js`) does it, once the scene is ready.
- **Kitchen data required:** the active kitchen configuration must have `operationalResources` with an `elementId` for every employee and oven (BCK13); otherwise the standalone plan is infeasible and the AI plan is blocked.
- **Transient notifications (VIS12):** the three-second readiness overlay must be timed with the simulation clock, not with `setTimeout`, to stay in playback time.
- **Branch belts are not animated:** only the slats and rollers of the main belt move.
- **Ovens hide their inside:** the cooking state is shown by the slot indicators above the ovens.
- The user story names the LaPrizza Manager; the Employee also has `kitchen:read` and sees the same playback.
- Tests (`frontend/test/features/`): `visualization3d-playback-api`, `-simulation-clock`, `-plan-validator`, `-playback-scheduler`, `-pizza-registry`, `-standalone-plan`, `-scene-mapping`, `-kitchen-playback`, `-belt-schedule`, `-belt-animation`, `-arm-animation`, `-oven-animation`, `-employee-timeline`, `-simulated-pizzas` and `test/shared/error-boundary.test.js` (Node, with real tween.js and Three.js objects). The rendering itself is validated manually in the browser.
