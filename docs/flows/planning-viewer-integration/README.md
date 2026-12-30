# Planning Data and Viewer Timeline Integration - Design Diagrams (Mermaid and PlantUML)

WEB11 connects the planning inputs, the AI results and the kitchen viewer in the Web Application. A Manager sees the queue and the kitchen a plan will use, generates the plan, reads its metrics and plays it in the 3D kitchen. The plan is always calculated by the AI service and validated by the back end; the Web Application only shows it.

WEB10 adds the pending pizzas to the same page and keeps it correct while it is open: the versions of the plan, the state of the connection, the recovery of the session, the release of the 3D scene and the view restored after a reload.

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
| UC4      | `/visualization3d`                                                   | `GET /orders/menu`, `GET /kitchen-configurations/active`, `POST /preparation-plans/special-pizza-simulations`                                                            | `kitchen:read` and `plans:generate` |

The use cases of WEB10 run on the same page. Their diagram is in the [Use Case Views](../../analysis/use-case-views.md#web10-viewer-integration-and-session-recovery).

| Use case (WEB10) | Endpoints | Permission | Section |
| --- | --- | --- | --- |
| UC1 - Open the Viewer with a Valid Session | `POST /auth/refresh`, then the reads of the page | `kitchen:read` | [Lifecycle of the viewer](#lifecycle-of-the-viewer-web10) |
| UC2 - Follow the Pending Pizzas | `GET /pizza-queue?status=QUEUED,IN_PROGRESS` | `orders:queue:read` | [Pending pizzas](#pending-pizzas-in-the-viewer-web10) |
| UC3 - Recover from a Connection or Session Failure | The same, and `POST /auth/refresh` | `orders:queue:read` | [Failure and recovery](#failure-and-recovery-web10) |
| UC4 - Handle an Incompatible Plan | `GET /preparation-plans?status=ACTIVE`, `GET /preparation-plans/:id`, `GET /kitchen-configurations/active` | `preparations:progress`; `plans:generate` for the new plan | [Incompatible plans](#incompatible-plans-and-replanning-web10) |
| UC5 - Restore the View after a Reload | The reads of the page | `kitchen:read`; `plans:read` for the plan | [Restore after a reload](#restore-after-a-reload-web10) |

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
    manager->>spa: Choose method, budget and horizon, "Generate plan"
    spa->>api: POST /preparation-plans (Idempotency-Key)
    api->>api: Read the queue and the kitchen again, build the snapshot
    api->>ai: POST /service/schedule { request, snapshot }
    ai-->>api: Plan (contract 1.1)
    api->>api: Store it as PROPOSED, with its input
    api-->>spa: 201 Plan
    spa-->>manager: Versions, method, runtime, origin, objective by priority, tables, activities, diagnostics
    manager->>spa: "View this plan in the 3D kitchen"
    spa->>api: GET /preparation-plans/:id, then its kitchen and assembly line
    api-->>spa: Plan with input and result, kitchen configuration and line with their histories
    spa->>spa: Take the versions of the plan (kitchenOfPlan, lineOfPlan)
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
| Calculation time                             | `result.algorithm.runtimeMs`                         | Shown in milliseconds, `< 1 ms` when 0     |
| Clock times                                  | `result.planOrigin` + offset in seconds              | Only conversion made (`timeAt`)            |
| Pizzas and components                        | `input.snapshot.queue` of the plan                   | Passed to the viewer unchanged             |
| Kitchen layout                               | Its version `inputVersions.layoutVersion`            | Read from `content.layoutHistory`          |
| Assembly line                                | Its version `inputVersions.assemblyLineVersion`      | Read from `content.layoutHistory` of the line |
| Resources and preparation definitions        | Its version `inputVersions.resourceConfigVersion`    | Read from `content.resourceConfigHistory`  |
| Orders, executions and stock                 | Back end                                             | Never written by these pages               |

## Choice of the method (AI12)

The Manager chooses the method and its budget before generating the plan. `ALGORITHMS` in `preparation-model.js` has the same names and limits as `generationAlgorithmSchema` in the back end.

| Method | Text in the page | Budget |
| --- | --- | --- |
| `baseline` | Baseline (arrival order) | None |
| `exhaustive` | Exhaustive search | Time limit, 1 to 30 s, default 10 |
| `constructive` | Shortest tables first | None |
| `insertion-local-search` | Insertion with local search | Time limit, 1 to 30 s, default 10; evaluation limit, 1 to 1,000,000, default 20,000 |
| `best-of-both` | Best of both heuristics | The same, for the insertion |

With `best-of-both`, the plan details show the heuristic that was chosen and the total waiting and readiness gap of each one ([Best of Both](../ai-preparation-scheduling/best-of-both.md)).

```plantuml
@startuml
title AI12.5 - Choice of the Method - C4 Component, Level 3 (Logical View), Web Application
!pragma layout smetana
left to right direction
skinparam componentStyle rectangle
skinparam shadowing false

rectangle "Web Application\n[Container: React, Vite]" as spa {
  component "**PreparationPanel**\n[React]" as panel
  component "**GeneratedPlan**\n[React]" as generated
  component "**Visualization3dPage**\n[React]" as page
  component "**PlanDetails**\n[React]" as details
  component "**preparation-model**\n[JavaScript]" as form
  component "**plan-details-model**\n[JavaScript]" as model
  component "**preparation-api**\n[JavaScript]" as client
  interface " " as iForm
  interface " " as iGenerated
  interface " " as iClient
  interface " " as iDetails
  interface " " as iModel
}
component "**Back-end API**\n[Container: Node.js, Express]" as api
interface " " as iApi

panel --( iForm
iForm -- form : ALGORITHMS, validateGeneration,\ntoGenerationRequest
panel --( iGenerated
iGenerated -- generated : plan
panel --( iClient
iClient -- client : generate
client --( iApi
iApi -- api : POST /preparation-plans
generated --( iDetails
page --( iDetails
iDetails -- details : plan
details --( iModel
iModel -- model : objectiveRows, searchNotes,\ntableRows, diagnosticsOf
@enduml
```

The same tab compares the plans of several methods before one is generated ([Compare the Plans of Several Methods](../ai-preparation-scheduling/compare-plans.md)).

- **Only what the method accepts.** The form shows and sends the parameters of the chosen method. An invalid budget is marked in its field and nothing is sent.
- **What is shown.** Both objective totals by priority, the waiting time and the gap of each table, feasibility, calculation time and how the search ended. When the budget ends first, a warning says so. "x of y orders tried" is only shown for the exhaustive search, the only one that knows the total.
- **One plan format.** The plans of every method are stored in the same way, so the viewer plays them without knowing the method, and the list of plans shows its name.

| Test | Checks |
| --- | --- |
| `frontend/test/ai/preparation-model.test.js`, `plan-details-model.test.js` | Methods, limits, request, errors next to the field, texts of the search in both languages |
| `frontend/test/e2e/ai12-method-selection.spec.js` | Choice, invalid budget, request sent, results, infeasible plan, link to the viewer |
| `frontend/test/e2e/web11-planning-viewer.spec.js` | The plan of a heuristic is chosen and played |
| `backend/test-flows/planning-viewer-test-flow.http` | Requests 4.7 to 4.9: plans of both heuristics, generated and read as the viewer does |

## State of a plan in the viewer

| Situation                                                                              | Result                                |
| -------------------------------------------------------------------------------------- | ------------------------------------- |
| Valid and current                                                                      | Plays                                 |
| Resources changed (`resourceConfigVersion`)                                            | Plays with its own version, warning   |
| Layout or assembly line changed                                                        | Plays in its own layout, warning      |
| Plan without a layout version                                                          | Plays in the current layout, warning  |
| A version of the plan is not in the history, or the kitchen cannot be read             | **Not shown**, with the reason        |
| Unknown pizza or resource, resource without its 3D element, invalid times or conflicts | **Blocked** with the reason           |
| Rules or availability changed, kitchen no longer active, plan superseded or expired    | Plays with a warning                  |
| The state could not be read again                                                      | Plays with a warning, and tries again |

## Kitchen version of the plan (WEB10)

A plan keeps the id of its kitchen and the versions of its resources, its layout and its assembly line. The viewer shows it only with those exact versions ([ADR-0072](../../adr/0072-replay-a-plan-in-its-own-versions.md)).

### In the Web Application

```plantuml
@startuml
title WEB10 - Kitchen version of the plan - C4 Level 3 (Component), Web Application
!pragma layout smetana
left to right direction
skinparam componentStyle rectangle

component "Visualization3dPage\n[React]" as page
component "KitchenViewer\n[React]" as viewer
component "useKitchenConfiguration\n[React hook]" as loader
component "usePlanAssemblyLine\n[React hook]" as line
component "plan-model\n[JavaScript]" as model
component "useKitchenPlayback\n[React hook]" as playback
component "Back-end API\n[Container: Express]" as api

interface " " as props
interface " " as load
interface " " as version
interface " " as planLine
interface " " as lineVersion
interface " " as create
interface " " as rest
interface " " as restLine

page --( props
props -- viewer : plan, latestKitchen
viewer --( load
load -- loader : loadById
viewer --( version
version -- model : kitchenOfPlan
viewer --( planLine
planLine -- line : usePlanAssemblyLine
line --( lineVersion
lineVersion -- model : lineOfPlan
viewer --( create
create -- playback : playback
loader --( rest
rest -- api : GET kitchen-configurations/:id
line --( restLine
restLine -- api : GET assembly-line-configurations/:id
@enduml
```

### In the back end

```plantuml
@startuml
title WEB10 - Versions of the layout - C4 Level 3 (Component), Back-end API
!pragma layout smetana
left to right direction
skinparam componentStyle rectangle

component "KitchenConfigurationService\n[Application]" as kitchens
component "AssemblyLineConfigurationService\n[Application]" as lines
component "PlanGenerationService\n[Application]" as plans
component "SchedulePlanningService\n[Application]" as schedule
component "planning-kitchen\n[Application]" as planning
component "layout-version\n[Domain]" as versions
component "AssemblyLineConfigurationRepository\n[Infrastructure]" as lineRepository

interface " " as kitchenVersion
interface " " as lineVersion
interface " " as calculate
interface " " as loadKitchen
interface " " as readVersion
interface " " as findLine
interface " " as updateLine

kitchens --( kitchenVersion
kitchenVersion -- versions : withLayoutVersion
lines --( lineVersion
lineVersion -- versions : withLayoutVersion
lines --( updateLine
updateLine -- lineRepository : update(id, data, __v)
plans --( calculate
calculate -- schedule : calculatePlan
schedule --( loadKitchen
loadKitchen -- planning : toPlanningKitchen
planning --( readVersion
readVersion -- versions : layoutVersionOf
planning --( findLine
findLine -- lineRepository : findById
@enduml
```

- **Three versions, each with its own history.** Resources and preparation definitions (`resourceConfigVersion`, BCK13), layout of the kitchen (`layoutVersion`) and layout of the assembly line (`layoutVersion` of the line, `assemblyLineVersion` in the plan). The back end sets them; the values of a request are ignored.
- **What makes a new layout version.** Kitchen: dimensions, walls, floor, elements or the placement of the line. Line: dimensions or elements.
- **Activation does not check the layout.** The calculation does not use it, so a proposal can still be activated after an element is moved.
- **Demonstration mode** uses the versions of the chosen plan. **Operational mode** always uses the kitchen as it is now, so a plan of an old version never reports real work.
- **Another line since then.** When the kitchen now has another assembly line, the viewer reads the line the plan was made with. If that line was deleted, the plan is shown without it, with a message.
- **Plans from before the layout versions** have no `layoutVersion`. They are shown in the current layout, with a warning.

## Incompatible plans and replanning (WEB10)

The Active plan is only executed in the active configuration, with the resource version it was calculated with. The operational mode reads both every 10 seconds, whatever plan or kitchen the page shows, and stops as soon as they differ. The back end makes the same check for every pizza that is started and for every cooking (`KITCHEN_CONFIGURATION_MISMATCH`), so an old page can never go around it.

```plantuml
@startuml
title WEB10 - Incompatible plans and replanning - C4 Level 3 (Component), Web Application
!pragma layout smetana
left to right direction
skinparam componentStyle rectangle

component "KitchenViewer\n[React]" as viewer
component "ModeSwitch\n[React]" as mode
component "OperationalPanel\n[React]" as panel
component "ReplanAction\n[React]" as replan
component "useOperationalMode\n[React hook]" as hook
component "operational-mode\n[JavaScript]" as rules
component "plan-model\n[JavaScript]" as model
component "AiPage\n[React]" as ai
component "Back-end API\n[Container: Express]" as api

interface " " as useMode
interface " " as modeProps
interface " " as panelProps
interface " " as missing
interface " " as viewerReplan
interface " " as modeReplan
interface " " as check
interface " " as rest
interface " " as route

viewer --( useMode
useMode -- hook : useOperationalMode
viewer --( modeProps
modeProps -- mode : unavailable
viewer --( panelProps
panelProps -- panel : unavailable
viewer --( missing
missing -- model : missingPart
viewer --( viewerReplan
viewerReplan -- replan : render
mode --( modeReplan
modeReplan -- replan : render
hook --( check
check -- rules : unavailability
hook --( rest
rest -- api : GET preparation-plans,\nGET kitchen-configurations/active
replan --( route
route -- ai : /ai?tab=preparation
@enduml
```

| Situation | Reason shown | Operational mode | Demonstration mode | New plan offered |
| --- | --- | --- | --- | --- |
| Another kitchen is active | `kitchenReplaced` | **Blocked** | Plays, with a warning | Yes |
| The resources of the active kitchen changed | `resourcesChanged` | **Blocked** | Plays in its own version, with a warning | Yes |
| Only the layout changed | - | Allowed | Plays in its own version, with a warning | No |
| The page shows a plan of a kitchen that is not active | `otherKitchen` | Blocked until the active plan is chosen | Plays | No |
| There is no active kitchen, or it could not be read | `noActiveKitchen`, `failed` | Blocked | Plays | No |
| A version of the chosen plan is not available | `versionUnavailable` (resources, layout, line or unknown) | Own check, with the Active plan | **Not played** | Yes |
| The kitchen of the chosen plan no longer exists | `kitchenGone` | Own check, with the Active plan | **Not played** | Yes |

- **A confirmation that is already open** is blocked too, and shows the reason.
- **Replanning** (`replan-action.jsx`) opens the plan form of WEB11 for who has `plans:generate`. The others are told to ask a manager. Nothing is generated or activated by itself.
- **The new plan has to be activated** before the execution continues. The pages of WEB09 for saving and activating plans do not exist yet: until then it is done with the API.
- **When the new plan is active**, the page loads the active kitchen again and the operational mode continues, without a reload by the user.

## Pending pizzas in the viewer (WEB10)

`/visualization3d` lists the pizzas still to start below the kitchen, with or without a plan. The list and the operational mode read the same feed (`GET /pizza-queue?status=QUEUED,IN_PROGRESS`) with one shared request, every 10 seconds, and with a growing wait after failures ([ADR-0071](../../adr/0071-polling-for-the-pending-order-feed.md)). Reading never changes the queue or the plan being played.

```plantuml
@startuml
title WEB10 - Pending pizzas in the viewer - C4 Level 3 (Component), Web Application
!pragma layout smetana
left to right direction
skinparam componentStyle rectangle

component "Visualization3dPage\n[React]" as page
component "PendingPizzasPanel\n[React]" as pending
component "OperationalPanel\n[React]" as panel
component "PendingFeedState\n[React]" as state
component "usePendingFeed\n[React hook]" as hook
component "pending-feed\n[JavaScript]" as rules
component "pending-feed-sync\n[JavaScript]" as sync
component "ResyncButton\n[React]" as button
component "pending-feed-api\n[JavaScript]" as feedApi
component "http-client\n[JavaScript]" as client
component "Back-end API\n[Container: Express]" as api

interface " " as pendingProps
interface " " as stateProps
interface " " as useFeed
interface " " as view
interface " " as reconcile
interface " " as buttonProps
interface " " as syncRead
interface " " as read
interface " " as get
interface " " as rest

page --( pendingProps
pendingProps -- pending : render
pending --( stateProps
panel --( stateProps
stateProps -- state : feed
pending --( useFeed
panel --( useFeed
useFeed -- hook : usePendingFeed
hook --( view
view -- rules : feedView, isRetryable
pending --( buttonProps
state --( buttonProps
buttonProps -- button : feed
hook --( syncRead
syncRead -- sync : read, nextReadMs
sync --( reconcile
reconcile -- rules : reconcileFeed,\nretryDelayMs
sync --( read
read -- feedApi : read
feedApi --( get
get -- client : api.get
client --( rest
rest -- api : GET pizza-queue
@enduml
```

| State (`FeedView`) | When | What is shown | Next read |
| --- | --- | --- | --- |
| `loading` | No answer yet | Loading indicator | - |
| `ready` | The last read succeeded | The pizzas, or a text when there are none | 10 s |
| `failed` | Network, timeout, 5xx, 408, 429 | The error, "Resync" and the last pizzas read | After 2, 4, 8, 16, 32 and then 60 s, less up to half |
| `failed` | Other refusal, such as 400 | The same | Only with "Resync" |
| `sessionExpired` | 401 that the renewal of the token did not solve | Login page, which returns to the same address | After the login |
| `forbidden` | No `orders:queue:read`, or 403 | The reason, without pizzas | None by itself |

- **An expired token** is not an ended session: the HTTP client renews it and repeats the request, and nothing is shown.
- **The errors appear only in the list.** The requests are silent, so a failure does not open a new message every 10 seconds.
- **No repeated pizzas.** Each answer replaces the list, with one row per `workItemId` (`reconcileFeed`). When the answer is full (500 rows), the pizzas known after its end are kept and the list says that it may be incomplete.
- **"Resync"** reads at once. Repeated clicks share the same request.
- **Hidden tab.** Nothing is read, and the feed is read at once when the tab is visible again or the network is back.
- **403 while the page is open.** The HTTP client reads the user again. The pizzas already read are hidden, and the rest of the page still works.
- **Operational mode.** The progress of a pizza can only be recorded with current data ([Missing and old data](#missing-and-old-data-in-the-viewer-web10)).

## Failure and recovery (WEB10)

```plantuml
@startuml
title WEB10 UC2 and UC3 - Pending pizzas, failure and recovery - C4 Dynamic, Level 2 (Container)
autonumber
actor "Manager or Employee\n[Person]" as staff
participant "Web Application\n[Container: React, Vite]" as spa
participant "Back-end API\n[Container: Node.js, Express]" as api

loop Every 10 s, while the tab is visible
    spa -> api : GET /pizza-queue?status=QUEUED,IN_PROGRESS
    alt 200
        api --> spa : Complete queue (500 pizzas at most)
        spa -> spa : One row per workItemId (reconcileFeed)
        spa --> staff : Pizzas, "Live" and time of the read
    else Network, timeout, 5xx, 408 or 429
        spa --> staff : Last pizzas with a warning,\n"Reconnecting", then "Stale" after 30 s
        note right of spa
            Recording is blocked.
            Next read after 2, 4, 8, 16, 32
            and then 60 s, less up to half,
            or at once with "Resync".
        end note
    else 401
        api --> spa : Token expired or session ended
        spa -> api : POST /auth/refresh
        alt Renewed
            api --> spa : New access token
            spa -> api : The same read again
            api --> spa : Complete queue
        else Refused
            api --> spa : 401
            spa --> staff : Login page, which returns to the same address
        end
    else 403
        api --> spa : Permission lost
        spa --> staff : Reason, without pizzas
    end
end
@enduml
```

## Missing and old data in the viewer (WEB10)

The page shows the status of its connection with the pizza queue and the time of the last successful read. What was read before is still shown, but always with a warning, and nothing can be recorded with it.

```plantuml
@startuml
title WEB10 - Missing and old data - C4 Level 3 (Component), Web Application
!pragma layout smetana
left to right direction
skinparam componentStyle rectangle

component "Visualization3dPage\n[React]" as page
component "FeedStatusIndicator\n[React]" as indicator
component "KitchenViewer\n[React]" as viewer
component "OperationalPanel\n[React]" as panel
component "usePendingFeed\n[React hook]" as hook
component "useFeedStatus\n[React hook]" as status
component "useOperationalMode\n[React hook]" as mode
component "pending-feed\n[JavaScript]" as rules
component "operational-mode\n[JavaScript]" as modeRules
component "plan-model\n[JavaScript]" as model

interface " " as indicatorProps
interface " " as viewerProps
interface " " as useFeed
interface " " as useStatus
interface " " as statusRule
interface " " as useMode
interface " " as sceneRule
interface " " as checked

page --( indicatorProps
indicatorProps -- indicator : render
page --( viewerProps
viewerProps -- viewer : plan, latestKitchen
page --( checked
checked -- model : refreshFailed,\nlastCheckedAt
indicator --( useFeed
panel --( useFeed
useFeed -- hook : status, lastSyncAt,\nisCurrent
hook --( useStatus
useStatus -- status : useFeedStatus
status --( statusRule
statusRule -- rules : feedStatus
viewer --( useMode
useMode -- mode : sceneStale
mode --( sceneRule
sceneRule -- modeRules : isSceneStale
@enduml
```

| Status shown | When (`feedStatus`) | Pizzas on screen | Record progress |
| --- | --- | --- | --- |
| Connecting | No successful read yet | None | No |
| Live | The last read succeeded, 30 s ago or less | Current | Yes |
| Reconnecting | The last read failed and is repeated; 30 s or less | With the time they were read | No |
| Stale | More than 30 s without a successful read, or the failure is not repeated | With the time they were read | No |
| Offline | The browser has no network | With the time they were read | No |

| Data | Missing | Old |
| --- | --- | --- |
| Chosen plan | Not played, with the reason | Played, with a warning and the time of the last check |
| Kitchen or versions of the plan | Not played, with the reason | Same as the plan |
| Active kitchen, without a plan | "No active kitchen configuration"; when the read failed, the error with "Try again" | Warning, with "Load the current kitchen" |
| Active plan, in the operational mode | The reason next to the mode | Recording blocked |
| Pizza queue | Loading, error, offline or permission message | Warning in each list, recording blocked |

- **A chosen plan keeps playing when it cannot be checked.** It is the record of what was planned and never says what the kitchen is doing now.
- **Recording needs current data.** The panel and an open confirmation show the reason (`notCurrent`) and are enabled again after the next successful read.
- **Without a session or permission** there is no status: the list says why.
- **Only the status is announced** by screen readers, not the time, which changes at every read.

## Lifecycle of the viewer (WEB10)

Leaving `/visualization3d` releases everything the page created, so entering it again starts from zero.

```plantuml
@startuml
title WEB10 - Lifecycle of the viewer - C4 Level 3 (Component), Web Application
!pragma layout smetana
left to right direction
skinparam componentStyle rectangle

component "Visualization3dPage\n[React]" as page
component "KitchenViewer\n[React]" as viewer
component "KitchenScene\n[React, React Three Fiber]" as scene
component "ViewerContextLost\n[React]" as message
component "useKitchenConfiguration\n[React hook]" as loader
component "useKitchenPlayback\n[React hook]" as playback
component "useSceneTextures\n[React hook]" as textures
component "texture-cache\n[JavaScript]" as cache
component "context-loss\n[JavaScript]" as context
component "http-client\n[JavaScript]" as client

interface " " as viewerProps
interface " " as sceneProps
interface " " as load
interface " " as create
interface " " as keep
interface " " as retain
interface " " as watch
interface " " as messageProps
interface " " as get

page --( viewerProps
viewerProps -- viewer : plan, key
viewer --( sceneProps
sceneProps -- scene : config, playback
viewer --( load
load -- loader : loadActive, loadById
loader --( get
get -- client : api.get with AbortSignal
viewer --( create
create -- playback : playback, disposed on exit
page --( keep
viewer --( keep
keep -- textures : useSceneTextures
textures --( retain
retain -- cache : retain, release
scene --( watch
watch -- context : watchContext,\nholdPlayback
scene --( messageProps
messageProps -- message : onReload
@enduml
```

| Resource | Released on exit by |
| --- | --- |
| Animation loop, renderer, WebGL context, geometries | React Three Fiber, when the `Canvas` unmounts |
| Materials and the texture copies of each object | `WithMaterial` (`scene-materials.jsx`) |
| Downloaded textures, shared by the objects | `texture-cache.js`, when the last viewer leaves |
| Playback: clock, tweens, pizzas, listeners | `useKitchenPlayback` |
| Camera controls, lighting panel, full screen | The `useEffect` of each component |
| Timers of the feed, the plan and the operational mode | Their hooks and TanStack Query |
| Pending reads of the kitchen and its line | `useKitchenConfiguration`, with an `AbortSignal` |
| Other pending reads, and the special pizza simulation | TanStack Query and `useSpecialPizza`, with an `AbortSignal` |

There is no audio in the viewer yet (VIS13 and VIS14): it has to be released in the same way.

```plantuml
@startuml
!pragma layout smetana
title WEB10 - WebGL context of the viewer (KitchenScene)
hide empty description

state "Drawing" as drawing
state "Context lost" as lost : message over the view,\nrunning playback paused

[*] --> drawing : Canvas mounted
drawing --> lost : webglcontextlost
lost --> drawing : webglcontextrestored /\ndraw again, continue the playback
lost --> drawing : "Reload the 3D view" /\nnew Canvas, continue the playback
drawing --> [*] : leave the page
lost --> [*] : leave the page
@enduml
```

- **The plan continues at the same instant** after the view is back. A playback that the user had paused stays paused.
- **While the context is lost** nothing can be recorded in the operational mode, because the playback is paused.
- **three.js** uploads the geometries and textures again. The reflections are drawn only once, so `SceneEnvironment` is mounted again.
- **Reloading the view** keeps the plan and the camera position.
- **Another language** only changes the texts: `useKitchenConfiguration` keeps the key of an error and translates it when it is shown, so the kitchen is not loaded again and the playback stays at its instant.

## Restore after a reload (WEB10)

| State | Where it is kept | After a reload |
| --- | --- | --- |
| Chosen plan and highlighted pizza | In the address (`?plan=<id>&pizza=<id>`) | The same ones, read again |
| Camera position | `sessionStorage`, `laprizza.viewerCamera` (`camera-memory.js`) | The same view, in the same kitchen and layout version |
| Plan, kitchen, assembly line, pending pizzas | Only in memory | Always read again from the back end |
| Operational mode, speed, special pizza | Only in memory | Demonstration mode, 1x, without the special pizza |

```plantuml
@startuml
title WEB10 - Restore after a reload - C4 Level 3 (Component), Web Application
!pragma layout smetana
left to right direction
skinparam componentStyle rectangle

component "Visualization3dPage\n[React]" as page
component "KitchenViewer\n[React]" as viewer
component "KitchenScene\n[React, React Three Fiber]" as scene
component "CameraControls\n[React, Three.js]" as controls
component "camera-memory\n[JavaScript]" as memory
component "Web Browser\n[Execution environment]" as browser

interface " " as address
interface " " as viewerProps
interface " " as sceneProps
interface " " as controlsProps
interface " " as key
interface " " as remember
interface " " as storage

page --( address
address -- browser : ?plan, ?pizza
page --( viewerProps
viewerProps -- viewer : plan, pizzaId
viewer --( sceneProps
sceneProps -- scene : config
scene --( key
key -- memory : cameraViewKey
scene --( controlsProps
controlsProps -- controls : setup, viewKey
controls --( remember
remember -- memory : readCamera, rememberCamera
memory --( storage
storage -- browser : sessionStorage
@enduml
```

- **What is stored** is the id of the kitchen, its layout version and two points (camera and target). Tokens, plans, orders and customer data are never stored.
- **The plan starts again** from its beginning, because its clock is not stored.
- **When it is written:** 250 ms after the camera stops, and when the page is left. "Reset view" removes it.
- **Another kitchen or layout** starts with the initial view, because the camera could be inside an object. The limits of the camera also apply to a restored position.
- **A plan that no longer exists** shows the reason. Another one is never chosen in its place.

## Test coverage of WEB10

| Subject | Unit (`frontend/test/features`) | End to end (`frontend/test/e2e`) | Test flow (`backend/test-flows`) |
| --- | --- | --- | --- |
| Access denied | `viewer-route` | `web10-viewer-access`, `web10-pending-feed` | `viewer-access` |
| Version matching | `visualization3d-plan-model` | `web11-planning-viewer` (old plan) | `planning-viewer` |
| Incompatible plan | `operational-mode` | `web10-incompatible-plan` | `planning-viewer-incompatible-plan` |
| Deduplication | `pending-feed`, `pending-feed-sync` | `web10-pending-feed` | `pending-feed` |
| Reconnection | `pending-feed-sync` | `web10-pending-feed` | - |
| Session recovery | `viewer-route` | `web10-pending-feed`, `web10-viewer-access` | `viewer-session-recovery` |
| Missing and old data | `pending-feed`, `operational-mode`, `visualization3d-plan-model` | `web10-stale-data` | `viewer-unavailable-data` |
| Service outage and recovery | `pending-feed-sync` | `web10-outage-recovery` | - |
| Restore after a reload | `camera-memory` | `web10-restore-view` | - |
| Route exit and re-entry, clean-up | `visualization3d-lifecycle` | `web10-viewer-lifecycle`, `web10-outage-recovery` | - |

The last subjects have no test flow because they only exist in the browser: a flow sends requests to a server that has to be running.

## Element catalogue

| Element                                                                                                              | Type                        | Responsibility                                                                               |
| -------------------------------------------------------------------------------------------------------------------- | --------------------------- | -------------------------------------------------------------------------------------------- |
| `features/ai/preparation/preparation-panel.jsx`, `planning-inputs.jsx`, `preparation-model.js`, `preparation-api.js` | Web Application, React      | Inputs, form, limits and generation with an Idempotency-Key                                  |
| `features/ai/preparation/plan-details.jsx`, `plan-details-model.js`, `plan-diagnostics.jsx`                          | Web Application, React      | Details, metrics and diagnostics, shared by both pages                                       |
| `features/visualization3d/visualization3d-page.jsx`, `plan/plan-selector.jsx`, `plan/plan-notes.jsx`                 | Web Application, React      | Choice of the plan, warnings and periodic refresh                                            |
| `features/visualization3d/plan/plan-model.js`, `use-plan-assembly-line.js`, `use-plan-playback.js`                                                | Web Application, JavaScript | Input of the viewer, kitchen and line versions of the plan, warnings, loading after the scene is ready |
| `features/visualization3d/plan/special-pizza-form.jsx`, `use-special-pizza.js`, `special-pizza.js`                   | Web Application, React      | Special pizza simulation                                                                     |
| `features/visualization3d/plan/use-special-pizza-options.js`, `special-pizza-options.js`, `special-pizza-options-state.jsx` | Web Application, React | Options of the special pizza, read from `GET /orders/menu`, with their loading, empty and error states. The choice in the panel is in [Choose a Special Pizza](../special-pizza-selection/README.md) (VIS09) |
| `features/visualization3d/operational/operational-mode.js`, `use-operational-mode.js`, `mode-switch.jsx`, `plan/replan-action.jsx` | Web Application, React | Check of the Active plan with the active configuration, reason and replanning action |
| `features/orders/pending-pizzas-panel.jsx`, `pending-feed-state.jsx`, `resync-button.jsx`, `use-pending-feed.js`, `pending-feed-sync.js`, `pending-feed-api.js`, `pending-feed.js`, `use-feed-status.js`, `feed-status-indicator.jsx` | Web Application, React | Status of the connection. Read of the pending pizzas, with its loading, empty, error, session and permission states, reconnection and deduplication |
| `features/visualization3d/camera-memory.js`, `camera-controls.jsx` | 3D Visualization | Camera position kept for the tab and restored in the same kitchen and layout |
| `features/visualization3d/context-loss.js`, `texture-cache.js`, `use-scene-textures.js`, `kitchen-scene.jsx`, `viewer-overlays.jsx` | 3D Visualization | Loss of the WebGL context and release of the shared textures |
| `features/visualization3d/playback/`                                                                                 | 3D Visualization            | Validation, shared clock and animation (VIS08)                                               |
| `backend/src/domain/layout/layout-version.domain.js` | Back-end API, domain | Versions and history of the layout of a kitchen and of an assembly line |
| `backend/src/application/planning/planning-kitchen.js` | Back-end API, application | Kitchen of a calculation, with the versions of its layout and line |
| `ai-scheduling/fixtures/schedule-example.json`                                                                       | JSON                        | Shared example of request, snapshot and result                                               |

## Notes

- **Not in WEB11:** saving, activating and comparing plans (WEB09), choosing the ingredients in the viewer ([VIS09](../special-pizza-selection/README.md)), and sending that request and the tracking of the special pizza in the scene (VIS10).
- **Operational mode (BCK17):** the chosen plan, its warnings, its details and the special pizza belong to the demonstration mode. The operational mode only plays the Active plan, in its own playback, and choosing another plan returns to the demonstration mode.
- **Speed:** the speed factor only changes the presentation ([Control the Playback](../assembly-line-animation/control-playback.md)).
- **Tests:**
  - Front end: `test/ai/preparation-model.test.js`, `test/ai/plan-details-model.test.js`, `test/features/visualization3d-plan-model.test.js`, `visualization3d-ai-plan-speed.test.js`, `visualization3d-special-pizza.test.js`, `visualization3d-special-pizza-options.test.js`, `visualization3d-special-pizza-selection.test.js`, `visualization3d-special-pizza-overlay.test.js`, `visualization3d-special-pizza-bom.test.js`, `visualization3d-special-pizza-order.test.js`, `visualization3d-kitchen-playback.test.js`, `operational-mode.test.js`, `pending-feed.test.js`, `pending-feed-sync.test.js`, `visualization3d-lifecycle.test.js`, `camera-memory.test.js`.
  - Back end: `test/domain/layout-version.domain.test.js`, `test/application/planning-kitchen.test.js`, `plan-generation.service.test.js`, `kitchen-configuration.service.test.js`, `assembly-line-configuration.service.test.js`, `test/api/special-pizza-side-effects.test.js`; with a real MongoDB, `test-integration/infrastructure/special-pizza-api.integration.test.js`.
  - Contract: `backend/test/contract/schedule-contract.schema.test.js` and the Prolog tests read the same example as the front end.
  - End to end, mocked API: `frontend/test/e2e/web11-preparation-plan.spec.js`, `web11-planning-viewer.spec.js`, `web10-incompatible-plan.spec.js`, `web10-pending-feed.spec.js`, `web10-stale-data.spec.js`, `web10-viewer-lifecycle.spec.js`, `web10-outage-recovery.spec.js`, `web10-restore-view.spec.js`, `vis09-special-pizza-overlay.spec.js`.
  - Integration, real API, database and AI service: `backend/test-flows/planning-viewer-test-flow.http`, `planning-viewer-incompatible-plan-test-flow.http`, `pending-feed-test-flow.http`, `viewer-unavailable-data-test-flow.http`, `viewer-session-recovery-test-flow.http`, `special-pizza-options-test-flow.http`, `special-pizza-simulation-test-flow.http`.
