# UC8 - Record the Progress of a Pizza (BCK17)

| Attribute | Value |
| --------- | ----- |
| C4 view | Dynamic diagram, Level 3 (Component) |
| SAD view | Process View, Level 3 |
| Containers | Web Application, Back-end API, Database |
| Endpoints | `POST /pizza-queue/{workItemId}/assembly/end`, `/cooking/start`, `/cooking/end` (each with `Idempotency-Key`) and `GET /pizza-queue/{workItemId}/execution` |
| Allowed roles | EMPLOYEE, MANAGER: `preparations:progress` to record, `orders:queue:read` to read; Guests 401, other roles 403 |
| Success response | 200 OK with the current execution, also on a retry |
| Error handling | 400, 401, 403, 404, 409, 422 ([Errors](#errors)) |
| ADRs | [ADR-0065](../../adr/0065-activity-progress-embedded-in-the-execution.md), [ADR-0066](../../adr/0066-one-document-per-oven-slot.md), [ADR-0067](../../adr/0067-one-open-assembly-per-employee.md) |

## Description

After the [start of a pizza](./start-preparation.md) (BCK16), the staff record three events, in this order: end of the assembly, start of the cooking in an oven slot and end of the cooking. Each event keeps its user, its time and the resource really used, and is compared with the plan. The saved plan never changes.

| Request | Rule |
| ------- | ---- |
| `workItemId` (path) | `{orderId}-{item}-{unit}`; otherwise 400. |
| `Idempotency-Key` (header) | Required UUID, scoped to the pizza. One key serves one event. |
| `executionId` (body) | Required: the execution the user is looking at. Another one is 409 `EXECUTION_MISMATCH`. |
| `ovenId`, `slot` (body) | Required in `/cooking/start` only. `slot` starts at 1. |
| Any other field | 400 `VALIDATION_ERROR`: the times, the user and the plan version are never accepted. |

## Boundary with BCK18

BCK17 records what happened in the kitchen. It never changes the stock, the pizza status, the order status or the delivery marker: a cooked pizza stays `IN_PROGRESS`. BCK18 does the rest:

- [Completion of the pizza](./complete-preparation.md) (`IN_PROGRESS` to `COMPLETED`), order readiness and release of the delivery marker.
- [History of the executions and corrections](./execution-history.md) of a completed one. BCK17 has no corrections: the time is always the one of the server and an event cannot be undone.

The execution that BCK17 returns has `completedAt`, which is `null` until the pizza is completed.

## States

```mermaid
---
title: "Activities of an execution, while the pizza is IN_PROGRESS"
---
stateDiagram-v2
    direction LR
    state "Assembly IN_PROGRESS<br/>Cooking PLANNED" as assembling
    state "Assembly COMPLETED<br/>Cooking PLANNED" as assembled
    state "Assembly COMPLETED<br/>Cooking IN_PROGRESS" as cooking
    state "Assembly COMPLETED<br/>Cooking COMPLETED" as cooked
    [*] --> assembling : start (BCK16), employee reserved
    assembling --> assembled : assembly/end, employee released
    assembled --> cooking : cooking/start, oven slot reserved
    cooking --> cooked : cooking/end, oven slot released
    cooked --> [*] : completion (BCK18)
```

The status of an activity (`ActivityStatus`) is not stored: `activitiesOf` derives it from the recorded times.

## Sequence

The three events share the steps of `recordEvent`. The oven slot is only part of the cooking.

```mermaid
---
title: "UC8 - Record the Progress of a Pizza - C4 Dynamic, Level 3 (Component)"
---
sequenceDiagram
    autonumber
    actor staff as Restaurant Staff / Manager<br/>[Person]
    box rgba(120,150,200,0.15) Back-end API [Container: Node.js, Express]
        participant route as Route (Joi & Permissions)<br/>[Component: preparation-executions.routes.js]
        participant controller as Controller<br/>[Component: preparation-executions.controller.js]
        participant service as ActivityProgressService<br/>[Component: Service]
        participant domain as ActivityProgressDomain<br/>[Component: Domain]
        participant resources as OvenSlotService and<br/>AssemblyEmployeeService<br/>[Component: Services]
        participant orders as OrderRepository<br/>[Component: Repository]
        participant plans as Plan, control and kitchen readers<br/>[Component: Repositories]
    end
    box rgba(200,160,100,0.15) Database [Container: MongoDB]
        participant db as orders, ovenSlots, assemblyEmployees, plans<br/>[Collections]
    end

    staff->>route: POST /pizza-queue/{workItemId}/{event} { executionId, ... }
    activate route
    route->>route: requirePermission(PREPARATIONS_PROGRESS), then pizza id, Idempotency-Key and body
    alt Not authenticated, not allowed or invalid
        route-->>staff: 401 / 403 / 400
    else Valid
        route->>controller: progressHandler(recordEvent)
        activate controller
        controller->>service: endAssembly / startCooking / endCooking
        activate service
        service->>orders: findByWorkItemId(workItemId)
        orders->>db: findOne
        db-->>orders: order or null
        orders-->>service: order or null
        alt Unknown pizza
            service-->>controller: 404 PIZZA_NOT_FOUND
        else Key already used for this pizza
            service-->>controller: current execution, or 409 IDEMPOTENCY_KEY_REUSED
        else New event
            service->>plans: plan of the start (assembly), Active plan and kitchen (cooking start)<br/>or plan of the cooking (cooking end)
            plans-->>service: plan, kitchen
            service->>domain: endAssembly / startCooking / endCooking
            domain-->>service: record with the differences from the plan, or DomainError
            alt Refused by the domain
                service-->>controller: 409 / 422 with the current execution, nothing changed
            else Accepted
                opt Start of the cooking
                    service->>resources: reserve(ovenSlot)
                    resources->>db: findOneAndUpdate on the slot
                    resources-->>service: reservation, or 409 OVEN_SLOT_OCCUPIED
                end
                service->>orders: storeAssemblyEnd / storeCookingStart / storeCookingEnd
                orders->>db: findOneAndUpdate: same execution, still in the expected state
                db-->>orders: updated order or null
                orders-->>service: updated order or null
                alt Stored
                    opt End of an activity
                        service->>resources: release(employee) or release(ovenSlot)
                    end
                    service-->>controller: { created: true, execution }
                else Another request was first
                    opt Start of the cooking
                        service->>resources: cancel(ovenSlot, reservation)
                    end
                    service-->>controller: its result for a retry, or 409
                end
            end
        end
        deactivate service
        controller-->>staff: 200 with the execution, or the error
        deactivate controller
    end
    deactivate route
```

## Rules

| Rule | Where |
| ---- | ----- |
| Order: the assembly ends once; the cooking starts after it and once; the cooking ends once. An end is later than its start. | `activity-progress.domain.js` |
| The end of the assembly is compared with the plan version of the start of the pizza; the cooking, with the plan that was Active when it started. | `endAssembly`, `startCooking`, `endCooking` |
| The cooking starts only for a pizza of the Active plan and in the kitchen of that plan. An open activity can always end, even after a replan or a change of kitchen. | `activity-progress.domain.js` |
| The oven must be available and have the slot at that time. Another oven or slot than the planned one is accepted and recorded as a difference; it needs no reason. | `assertSlotUsable`, `ovenDifferences` |
| One oven slot holds one pizza at a time, across all orders. | `oven-slot.service.js`, ADR-0066 |
| One employee has one open assembly at a time. The end of the assembly frees the employee. | `assembly-employee.service.js`, ADR-0067 |
| Of several simultaneous requests for the same event, one is stored. | Conditional writes of `order.repository.js`, ADR-0065 |
| A write without an answer is checked by reading the execution again. | `orderIfStored` |

### Differences from the plan

Stored with each activity as `differences`; `null` until the assembly ends or the cooking starts.

| Field | Content |
| ----- | ------- |
| `startDelaySeconds`, `endDelaySeconds` | Real time minus planned time: positive is late, negative is early. The end is `null` while the activity is open. |
| `plannedDurationSeconds`, `actualDurationSeconds` | Durations in seconds. |
| `resources` | `DIFFERENT_EMPLOYEE`, `DIFFERENT_OVEN` or `DIFFERENT_SLOT`; empty when the planned resource was used. |

The next plan reads the recorded activities as fixed work ([contract 2.1](../ai-preparation-scheduling/schedule-contract.md#21-execution-of-a-started-pizza)).

## Errors

A refused event changes nothing. The refusals marked with * have the current execution in `details.execution`, so that the client can show it.

| Status | Code |
| ------ | ---- |
| 400 | `VALIDATION_ERROR`, `IDEMPOTENCY_KEY_REQUIRED`, `BAD_REQUEST` (invalid pizza id) |
| 401 / 403 | No valid session / without the permission |
| 404 | `PIZZA_NOT_FOUND`; `EXECUTION_NOT_FOUND` (read of a pizza that has not started) |
| 409 | `PIZZA_NOT_STARTED`\*, `EXECUTION_MISMATCH`\*, `EXECUTION_CHANGED`\*, `ASSEMBLY_ALREADY_ENDED`\*, `ASSEMBLY_NOT_ENDED`\*, `COOKING_ALREADY_STARTED`\*, `COOKING_NOT_STARTED`\*, `COOKING_ALREADY_ENDED`\*, `INVALID_CHRONOLOGY`\*, `COOKING_NOT_IN_ACTIVE_PLAN`\*, `KITCHEN_CONFIGURATION_MISMATCH`\*, `OVEN_UNAVAILABLE`\*, `OVEN_SLOT_UNAVAILABLE`\*, `OVEN_SLOT_OCCUPIED` (`details`: `ovenId`, `slot`, `workItemId`), `IDEMPOTENCY_KEY_REUSED` |
| 422 | `OVEN_NOT_FOUND`\*, `OVEN_SLOT_NOT_FOUND`\* |

## Web Application

Users with `preparations:progress` record the progress in two pages. Both use the modules of `frontend/src/features/orders/progress/`:

| Module | Responsibility |
| ------ | -------------- |
| `pizza-progress.js` | Next step of a pizza (`nextTransition`), the completion of BCK18 included, planned slot, delay (`planDelay`), idempotency keys and request |
| `use-pizza-progress.js` | Reads the execution of each started pizza every 10 s until it is completed |
| `pizza-progress-state.jsx`, `pizza-progress-action.jsx` | Current activity with its delay, and the button of the next step |
| `confirm-transition-dialog.jsx` | The only component that sends an event |

| Page | Use |
| ---- | --- |
| `/pizza-queue` (`pizza-queue-page.jsx`) | Progress without the 3D viewer |
| `/visualization3d`, operational mode (`operational-panel.jsx`) | Progress next to the plan being played ([viewer modes](../assembly-line-animation/README.md#viewer-modes)) |

```mermaid
---
title: "Recording one step"
---
flowchart TD
    row["Row of a started pizza:<br/>activity, delay and one button"] --> dialog["Confirmation dialog<br/>(cooking start: planned slot selected)"]
    dialog --> send["requestTransition with the key of this step"]
    send --> answer{"Answer"}
    answer -- "200" --> done["Close, notify and show the new state"]
    answer -- "Refusal" --> refusal["Show the text of the code<br/>and read the execution again"]
    answer -- "No answer" --> unknown["Say that it can be confirmed again"]
    refusal --> dialog
    unknown --> dialog
```

- Only the next valid step is offered. "Not in the active plan" replaces the start of the cooking when the Active plan does not have the pizza.
- The key of a step lives while the page is open, so confirming again after a lost answer records one event. `useSubmit` blocks a double click.
- The delay is the one of the last recorded event, in whole minutes. The start of an open assembly is compared in the browser with the Active plan, when it is still the plan of that start.
- Playing, pausing or accelerating the 3D scene never records anything.

## Tests by Acceptance Criterion

| Criterion | Tests |
| --------- | ----- |
| AC1 Start and end of each activity with resource, state and user, by authorized operations, in a valid order | `activity-progress.domain.test.js`, `activity-progress.service.test.js`, `preparation-execution.permissions.test.js`, `api.preparation-executions.test.js`, `oven-slot.*` and `assembly-employee.*` tests, flow 2 to 5 |
| AC2 Events linked to the execution; retries record once; stale or conflicting events are refused | `activity-progress.integration.test.js` (10 simultaneous requests), `oven-slot.integration.test.js`, `order.repository.test.js`, flow 3.6, 4.2 to 4.4, 5.5 to 5.7, 5.10 and 5.11 |
| AC3 Delays and differences from the plan, which never changes | `activity-progress.domain.test.js`, `activity-progress.integration.test.js` (saved plans), flow 6.2 |
| AC4 Operational mode chosen explicitly; the demonstration records nothing | Front end: `operational-mode.test.js`, `e2e/bck17-operational-mode.spec.js` |

The steps of the web application are covered by `pizza-progress.test.js` and `e2e/bck17-queue-progress.spec.js` (front end): next step, delay, keyboard, double click, refusal and permission. The planning is covered by `execution-port.test.js`.

The flow is `test-flows/preparation-progress-test-flow.http`. It creates its own order and leaves no slot or employee occupied, so it can be repeated. It replaces the Active plan, ends the assemblies that its employee had open and leaves its pizzas cooked but not completed: agree with the team before running it on the shared database.
