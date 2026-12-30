# Compare the Plans of Several Methods (AI12.14)

| Attribute | Value |
| --------- | ----- |
| Use case | UC5 - Compare the Plans of Several Methods |
| Actor | LaPrizza Manager (`planning:execute`) |
| C4 views | Component, Level 3 (Logical View) and Dynamic, Level 3 (Process View) |
| Containers | Web Application, Back-end API, AI Scheduling Module |
| Endpoint | `POST /planning/schedule/comparison`, which calls `POST /service/schedule` once per method |
| Code | Back end: `comparePlans`, `bestAlgorithms` in `schedule-planning.service.js`. Web Application: `comparison-panel.jsx`, `comparison-model.js`, `plan-gantt.jsx` in `features/ai/preparation` |
| Changes | None. Nothing is saved |

The Manager chooses two or more methods in the "Preparation plan" tab and sees their plans in one Gantt chart, with a row per employee and per oven slot.

## Main flow

1. The page sends the chosen methods in one request.
2. The back end checks the permission and the body.
3. It reads the pending pizzas and the active kitchen **once**.
4. It asks the AI Scheduling Module for one plan per method, with the same snapshot and the same plan origin.
5. It answers with the plans, in the order of the request, and the names of the best ones.
6. The page shows the totals of each method and the chart.

```plantuml
@startuml
title AI12.14 - Compare the Plans of Several Methods - C4 Dynamic, Level 3 (Process View)
autonumber
actor "Manager\n[Person]" as manager
box "Web Application [Container: React, Vite]"
participant "ComparisonPanel\n[React]" as panel
participant "PlanGantt\n[React]" as gantt
end box
box "Back-end API [Container: Node.js, Express]"
participant "Route\n[Component: Joi and permissions]" as route
participant "SchedulePlanningService\n[Component]" as service
participant "PizzaQueueService\n[Component]" as queue
participant "AiServiceClient\n[Component]" as client
end box
participant "AI Scheduling Module\n[Container: SWI-Prolog]" as ai

manager -> panel : chooses the methods, Compare plans
panel -> route : POST /api/v2/planning/schedule/comparison\n{ algorithms }
route -> service : comparePlans({ algorithms })
service -> service : loadKitchenConfiguration()
service -> queue : listPendingOrders()
queue --> service : pending pizzas
loop Each method, one after the other
  service -> client : calculate('schedule', request, snapshot)
  client -> ai : POST /service/schedule
  ai --> client : plan
  client --> service : plan
end
service -> service : bestAlgorithms(plans)
service --> route : { snapshotId, planOrigin, best, plans }
route --> panel : 200 OK
panel -> gantt : comparison
gantt --> manager : one row per employee and oven slot,\none lane per method
@enduml
```

## Request and answer

| Field of the body | Rule |
| ----------------- | ---- |
| `algorithms` | From 2 to 5, each name at most once |
| `algorithms[].name`, `parameters` | As in [`POST /planning/schedule`](./schedule-contract.md), but `timeLimitSeconds` is at most 30 |

| Field of the answer | Value |
| ------------------- | ----- |
| `snapshotId`, `planOrigin` | The same in every plan |
| `best[]` | Methods with the best feasible plan: least total waiting and then least total readiness gap. Several when they are equal, none when no plan is feasible |
| `plans[].algorithm` | Name and effective parameters |
| `plans[].result` | The plan, with the result of the [Scheduling Contract](./schedule-contract.md), or `null` |
| `plans[].error` | `null`, or `{ code: "AI_SEARCH_BUDGET_EXHAUSTED" }` when the exhaustive search evaluated nothing in time |

| Situation | Answer |
| --------- | ------ |
| Fewer than two methods, a repeated one, or an invalid parameter | 400 `VALIDATION_ERROR`; nothing is read |
| No token, no permission | 401, 403 `FORBIDDEN` |
| No active kitchen, nothing to plan | 409, with the codes of `POST /planning/schedule` |
| Incomplete data | 422 `AI_INVALID_DATA` |
| AI Scheduling Module unavailable or late in one of the methods | 503 or 504 for the whole comparison |

## Decisions

| Decision | Alternative | Reason |
| -------- | ----------- | ------ |
| One request that reads the data once | One `POST /planning/schedule` per method | A new order between two requests would change the queue and the plan origin, and the plans would not be comparable |
| Methods one after the other | In parallel | Parallel calculations share the processor and change `runtimeMs`. The answer takes the sum of the times, so each search is limited to 30 s |
| One chart with a lane per method in each resource | One chart per method | The same employee or slot is compared line by line, on one scale, and the chart fits narrow screens |
| One colour, and one table highlighted at a time | One colour per table | A queue can have more tables than distinguishable colours. The marker is written on the bar |
| Not saved | A stored plan per method | Only one plan is used. The Manager generates it with the chosen method (`POST /preparation-plans`), which reads the data again |

## Gantt chart

| Element | Meaning |
| ------- | ------- |
| Row | An employee (assembly) or an oven slot (cooking) that at least one plan uses |
| Lane | One method. It is empty when its plan does not use that resource |
| Bar | One activity, from its start to its end, with the delivery marker. Striped when it had already started |
| Scale | Minutes and seconds from `planOrigin`, the same for every lane. Started work can be before 0:00 |
| Highlight | Marks the pizzas of one table in every lane, from the list or by clicking a bar |

- A long plan makes the chart wider, and it scrolls sideways with the names always visible.
- "Times of every pizza" has the same values in a table, for screen readers and keyboard use.
- A method without a plan is explained in the summary and has no lane. Blocked pizzas have no bar and are listed in the warnings of the plan.
- The times are the ones of the result. The browser calculates no schedule.

## Components

```plantuml
@startuml
!pragma layout smetana
title AI12.14 - Comparison of Plans - C4 Component, Level 3 (Logical View), Web Application
left to right direction
skinparam componentStyle rectangle
skinparam shadowing false

rectangle "Web Application\n[Container: React, Vite]" as spa {
  component "**PreparationPanel**\n[React]" as preparation
  component "**ComparisonPanel**\n[React]" as panel
  component "**PlanGantt**\n[React]" as gantt
  component "**comparison-model**\n[JavaScript]" as model
  component "**preparation-model**\n[JavaScript]" as form
  component "**preparation-api**\n[JavaScript]" as client
  interface " " as iPanel
  interface " " as iGantt
  interface " " as iModel
  interface " " as iForm
  interface " " as iClient
}
component "**Back-end API**\n[Container: Node.js, Express]" as api
interface " " as iApi

preparation --( iPanel
iPanel -- panel : ComparisonPanel
panel --( iGantt
iGantt -- gantt : comparison
panel --( iClient
iClient -- client : compare
panel --( iModel
gantt --( iModel
iModel -- model : toComparisonRequest,\nsummaryRows, ganttOf
model --( iForm
iForm -- form : ALGORITHMS,\nintegerError
client --( iApi
iApi -- api : POST /planning/schedule/comparison
@enduml
```

## Tests

| Test | Checks |
| ---- | ------ |
| `backend/test/application/schedule-planning.service.test.js` | One reading, same snapshot, one calculation at a time, method without a plan, errors, best plans |
| `backend/test/api/api.planning.schedule.test.js`, `planning-schedule.openapi.test.js`, `api.authorization-matrix.test.js` | Body, limits, permission, documented answers |
| `frontend/test/ai/comparison-model.test.js` | Request, limits, timeout, rows, lanes, scale, texts in both languages |
| `frontend/test/e2e/ai12-plan-comparison.spec.js` | Choice, request, chart, highlight, times, method without a plan, nothing to plan |
| `backend/test-flows/planning-schedule-test-flow.http` | 3.9 (four methods with real plans), 4.3.3 and 4.3.4 (errors) |
