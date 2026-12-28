# UC7 - Start a Pizza Preparation (BCK16)

| Attribute | Value |
| --------- | ----- |
| C4 view | Dynamic diagram, Level 3 (Component) |
| SAD view | Process View, Level 3 |
| Containers | Back-end API, Database |
| Endpoint | `POST /pizza-queue/{workItemId}/start` + `Idempotency-Key` |
| Allowed roles | EMPLOYEE, MANAGER (permission `preparations:start`); Guests 401, other roles 403 |
| Success response | 201 Created with the execution; 200 OK with the same execution on a retry |
| Error handling | 400, 401, 403, 404, 409, 422 ([Errors](#errors)) |
| ADRs | [ADR-0064](../../adr/0064-preparation-execution-embedded-in-the-work-item.md), [ADR-0059](../../adr/0059-order-consistency-without-multi-document-transactions.md), [ADR-0067](../../adr/0067-one-open-assembly-per-employee.md) |

## Description

A staff member tells the system that a kitchen employee has started a pizza. The back end checks the pizza against the Active plan, deducts its stock once and stores the execution. This is the only operation that starts a pizza: reading the queue, a plan or the 3D viewer never does.

| Request | Rule |
| ------- | ---- |
| `workItemId` (path) | `{orderId}-{item}-{unit}`; otherwise 400. |
| `Idempotency-Key` (header) | Required UUID, scoped to the pizza. |
| `employeeId` (body) | Required, 1 to 100 characters. |
| `reason` (body) | Optional, at most 500 characters. Required by the domain when the start departs from the plan. |
| Any other field | 400 `VALIDATION_ERROR`: the start time, the user and the plan version are never accepted. |

The answer is 201 with the execution (`id`, `workItemId`, `planVersion`, `startedAt`, `startedBy`, `employeeId`, `departures`, `reason`), or 200 with the same execution on a retry.

## Boundary with BCK17 and BCK18

| Story | Records | State change | In the code |
| ----- | ------- | ------------ | ----------- |
| **BCK16** (this document) | Start of the assembly: execution id, plan version, start time, responsible user, actual employee, departures and reason. Deducts the stock. | Pizza `QUEUED` to `IN_PROGRESS`; order to `IN_PREPARATION` | Implemented |
| **BCK17** | Progress: end of the assembly, and the cooking with its oven, slot and times | None: the pizza is already `IN_PROGRESS` | Implemented: [UC8 - Record the Progress of a Pizza](./record-progress.md) |
| **BCK18** | Completion of the pizza | Pizza `IN_PROGRESS` to `COMPLETED`; order to `READY` when every pizza is completed, which releases the delivery marker | Implemented: [UC10 - Complete a Pizza](./complete-preparation.md) |

A started pizza stays `IN_PROGRESS`, also after its cooking has ended, until it is completed (BCK18); its order stays `IN_PREPARATION` until its last pizza is completed. The planning reads the recorded activities as fixed work ([contract 2.1](../ai-preparation-scheduling/schedule-contract.md#21-execution-of-a-started-pizza)).

## States

```mermaid
---
title: "States changed by the start of a pizza"
---
stateDiagram-v2
    state "Pizza (work item)" as pizza {
        direction LR
        [*] --> QUEUED : order accepted (BCK12)
        QUEUED --> IN_PROGRESS : startWorkItem (BCK16)
        IN_PROGRESS --> COMPLETED : BCK18
        COMPLETED --> [*]
    }
    state "Order" as order {
        direction LR
        [*] --> CONFIRMED : order accepted (BCK12)
        CONFIRMED --> IN_PREPARATION : first pizza started (BCK16)
        IN_PREPARATION --> IN_PREPARATION : another pizza started (BCK16)
        IN_PREPARATION --> READY : every pizza COMPLETED (BCK18)
    }
```

`startWorkItem` stores both changes in one conditional write. A refused start changes neither. The complete life cycle of the order is in [Order and Pizza States](./README.md#order-and-pizza-states).

## Sequence

```mermaid
---
title: "UC7 - Start a Pizza Preparation - C4 Dynamic, Level 3 (Component)"
---
sequenceDiagram
    autonumber
    actor staff as Restaurant Staff / Manager<br/>[Person]
    box rgba(120,150,200,0.15) Back-end API [Container: Node.js, Express]
        participant route as Route (Joi & Permissions)<br/>[Component: preparation-executions.routes.js]
        participant controller as Controller<br/>[Component: preparation-executions.controller.js]
        participant service as PreparationExecutionService<br/>[Component: Service]
        participant domain as PreparationExecutionDomain<br/>[Component: Domain]
        participant employees as AssemblyEmployeeService<br/>[Component: Service]
        participant stock as StockService<br/>[Component: Service]
        participant orders as OrderRepository<br/>[Component: Repository]
        participant plans as Plan, control and kitchen readers<br/>[Component: Repositories]
    end
    box rgba(200,160,100,0.15) Database [Container: MongoDB]
        participant db as orders, assemblyEmployees, stock, plans, kitchens<br/>[Collections]
    end

    staff->>route: POST /pizza-queue/{workItemId}/start { employeeId, reason }
    activate route
    route->>route: requirePermission(PREPARATIONS_START), then pizza id, Idempotency-Key and body
    alt Not authenticated, not allowed or invalid
        route-->>staff: 401 / 403 / 400
    else Valid
        route->>controller: start(req, res, next, service)
        activate controller
        controller->>service: startExecution({ workItemId, employeeId, reason, userId, idempotencyKey })
        activate service
        service->>orders: findByWorkItemId(workItemId)
        orders->>db: findOne
        db-->>orders: order or null
        orders-->>service: order or null
        alt Unknown pizza
            service-->>controller: 404 PIZZA_NOT_FOUND
        else Already started with this key
            service->>service: replay: same user and same request?
            service-->>controller: { created: false, execution } or 409 IDEMPOTENCY_KEY_REUSED
        else New start
            service->>orders: findOpenAssemblyId(employeeId)
            orders-->>service: pizza that the employee is assembling, or null
            par Read the current data
                service->>plans: findControl(), findPlanById(activePlanId)
                plans-->>service: Active plan or null
            and
                service->>plans: loadKitchenConfiguration()
                plans-->>service: active kitchen
            and
                service->>orders: listOrdersWithQueuedPizzas()
                orders-->>service: waiting pizzas
            end
            service->>domain: createExecution({ order, activePlan, kitchen, queuedPizzaIds, openAssemblyId, ... })
            activate domain
            domain->>domain: Pizza, plan, kitchen and employee checks, then departures and reason
            domain-->>service: execution or DomainError
            deactivate domain
            alt Refused by the domain
                service-->>controller: 404 / 409 / 422, nothing changed
            else Employee reserved by a simultaneous start of another pizza
                service->>employees: reserve(employeeId, { executionId, workItemId })
                employees->>db: findOneAndUpdate on the employee
                employees-->>service: 409 EMPLOYEE_BUSY
                service-->>controller: 409, nothing changed
            else Accepted
                service->>employees: reserve(employeeId, { executionId, workItemId })
                employees->>db: findOneAndUpdate on the employee
                employees-->>service: reservation
                service->>stock: deductPizzaStock(components)
                stock->>db: one conditional $inc per product
                stock-->>service: done, or 409 STOCK_INSUFFICIENT (products restored)
                opt Stock deducted
                    service->>orders: startWorkItem({ order, execution, request })
                    orders->>db: findOneAndUpdate: pizza QUEUED and stock not deducted
                    db-->>orders: updated order or null
                    orders-->>service: updated order or null
                    opt Nothing written (null)
                        service->>stock: restorePizzaStock(components)
                    end
                end
                alt Stored
                    service-->>controller: { created: true, execution }
                else Short stock or nothing written
                    service->>employees: cancel(employeeId, reservation)
                    service->>orders: findByWorkItemId(workItemId)
                    orders-->>service: order as it is now
                    service-->>controller: execution of a concurrent retry, or 409
                end
            end
        end
        deactivate service
        controller-->>staff: 201 (created), 200 (retry) or the error
        deactivate controller
    end
    deactivate route
```

## Decision

```mermaid
flowchart TD
    A["workItemId, employeeId, reason, userId, Idempotency-Key"] --> B{"Pizza already started<br/>with this key?"}
    B -->|"Yes, same user and request"| R["Same execution, created: false"]
    B -->|"Yes, other user or request"| K["409 IDEMPOTENCY_KEY_REUSED"]
    B -->|No| C["Load the Active plan (activePlanId of the control document),<br/>the active kitchen, the waiting pizzas and<br/>the open assembly of the employee"]
    C --> D{"createExecution"}
    D -->|Refused| X["Domain error, nothing changed"]
    D -->|Accepted| U{"Employee reserved?"}
    U -->|"No, another pizza has them"| V["409 EMPLOYEE_BUSY, nothing changed"]
    U -->|"No, a retry of this pizza has them"| W["Wait up to 500 ms for its result"]
    U -->|Yes| E{"deductPizzaStock"}
    E -->|Short| Y["Free the employee,<br/>409 STOCK_INSUFFICIENT, nothing changed"]
    E -->|Deducted| F{"startWorkItem: order CONFIRMED or IN_PREPARATION,<br/>pizza QUEUED, stock not deducted?"}
    F -->|Yes| G["One write: pizza IN_PROGRESS, stockDeducted, execution;<br/>order IN_PREPARATION. created: true"]
    F -->|No| H["Free the employee, restorePizzaStock, then the execution of a<br/>concurrent retry or 409 PIZZA_NOT_QUEUED"]
```

`createExecution` checks in this order and stops at the first refusal:

1. The pizza exists (`PIZZA_NOT_FOUND`), its order can start (`ORDER_NOT_STARTABLE`) and it is waiting (`PIZZA_NOT_QUEUED`).
2. There is an Active plan (`NO_ACTIVE_PLAN`) and it includes the pizza (`PIZZA_NOT_IN_ACTIVE_PLAN`).
3. The active kitchen is the one of the plan (`KITCHEN_CONFIGURATION_MISMATCH`).
4. The employee is an assembly employee of that kitchen (`EMPLOYEE_NOT_FOUND`) and is available now (`EMPLOYEE_UNAVAILABLE`) and has no other open assembly (`EMPLOYEE_BUSY`).
5. Departures from the plan have a reason (`DEPARTURE_REASON_REQUIRED`, `DEPARTURE_REASON_TOO_LONG`).

| Departure | When |
| --------- | ---- |
| `DIFFERENT_EMPLOYEE` | The employee is not the planned one. |
| `DIFFERENT_ORDER` | A pizza planned earlier for the same planned employee is still waiting. |
| `OUTSIDE_TIME_TOLERANCE` | The start differs from the planned start by more than the tolerance. |

## Rules

- The start time comes from the server clock, `startedBy` from the authenticated user and `planVersion` from the Active plan; the request provides none of them.
- `startWorkItem` is one conditional write ([ADR-0064](../../adr/0064-preparation-execution-embedded-in-the-work-item.md)); the stock is described in [Stock](../stock/README.md#stock-of-a-started-pizza-bck16).
- `PREPARATION_START_TOLERANCE_MINUTES` is the accepted deviation from the planned start, before or after it (default 2, `DEFAULT_START_TOLERANCE_MINUTES`). An invalid value stops the start-up of the back end.
- One employee has one open assembly at a time, also under simultaneous starts ([ADR-0067](../../adr/0067-one-open-assembly-per-employee.md)). `EMPLOYEE_BUSY` identifies the open pizza (`details.employeeId`, `details.workItemId`). Assemblies that were already open when the rule was introduced count too. The employee is free again when the [end of the assembly](./record-progress.md) is recorded.
- The permission is `preparations:start`, granted to EMPLOYEE and MANAGER.
- If the write fails without an answer, the order is read again: the stock is restored and the employee freed only when the start was not stored. If that cannot be checked, the stock stays deducted and the log says what to verify.

## Errors

| Status | Code |
| ------ | ---- |
| 400 | `VALIDATION_ERROR`, `IDEMPOTENCY_KEY_REQUIRED`, `BAD_REQUEST` (invalid pizza id) |
| 401 / 403 | No valid session / without `preparations:start` |
| 404 | `PIZZA_NOT_FOUND` |
| 409 | `ORDER_NOT_STARTABLE`, `PIZZA_NOT_QUEUED`, `NO_ACTIVE_PLAN`, `PIZZA_NOT_IN_ACTIVE_PLAN`, `KITCHEN_CONFIGURATION_MISMATCH`, `EMPLOYEE_UNAVAILABLE`, `EMPLOYEE_BUSY`, `STOCK_INSUFFICIENT`, `IDEMPOTENCY_KEY_REUSED` |
| 422 | `EMPLOYEE_NOT_FOUND`, `DEPARTURE_REASON_REQUIRED` (`details.departures`), `DEPARTURE_REASON_TOO_LONG` (over HTTP the 400 comes first) |

## Web Application

The page `/pizza-queue` (`pizza-queue-page.jsx`) shows a "Preparation" column to users with `preparations:start` or `preparations:progress`:

| Pizza | Column |
| ----- | ------ |
| `QUEUED`, in the Active plan | "Start" button, which opens `start-pizza-dialog.jsx` |
| `QUEUED`, not in the Active plan | "Not in the active plan" |
| `IN_PROGRESS` | Next step of the pizza, with `preparations:progress` ([UC8](./record-progress.md#web-application)) |

If the plan cannot be read, the button stays available and the API decides.

```mermaid
---
title: "Start dialog of the pizza queue page"
---
flowchart TD
    open["Start: new Idempotency-Key,<br/>planned employee selected"] --> send["requestStart (start-pizza.js)"]
    send --> answer{"Answer"}
    answer -- "200 / 201" --> done["Close, notify and read the queue again"]
    answer -- "422 DEPARTURE_REASON_REQUIRED" --> ask["Show the departures and ask for the reason"]
    ask --> send
    answer -- "Other refusal" --> refusal["Show the text of the error code;<br/>404 and 409 read the queue again"]
    refusal --> send
```

- The key lives as long as the dialog, so sending again after a timeout returns the same execution.
- `useSubmit` blocks a second submission while one is running, so a double click sends one request.
- The reason is only sent for departures the user has already seen. Choosing another employee asks again.
- The list of employees comes from the active kitchen (`operationalResources` of type `ASSEMBLY_EMPLOYEE`). It does not filter by availability: the API refuses with `EMPLOYEE_UNAVAILABLE` or `EMPLOYEE_BUSY`. The text of `EMPLOYEE_BUSY` has the id of the open pizza.

## Stored Execution

| Field of `workItems[].execution` | Content |
| -------------------------------- | ------- |
| `id` | Execution id. |
| `planVersion` | Version of the Active plan at the start. |
| `startedAt` | Actual start time. |
| `startedBy` | Authenticated user responsible for the start. |
| `employeeId` | Kitchen employee who prepares the pizza. |
| `departures` | `DIFFERENT_EMPLOYEE`, `DIFFERENT_ORDER`, `OUTSIDE_TIME_TOLERANCE`; empty when the plan was followed. |
| `reason` | Reason of the departures (at most 500 characters), or `null`. |
| `request` | `{ key, requestHash }` of the Idempotency-Key, when one was sent. Never returned. |
| `assembly` | End of the assembly (BCK17), absent until then: `endedAt`, `endedBy`, `planVersion`, `differences`, `endRequest` (never returned). |
| `cooking` | Cooking (BCK17), absent until it starts: `ovenId`, `slot`, `startedAt`, `startedBy`, `endedAt`, `endedBy`, `planVersion`, `differences`, `startRequest` and `endRequest` (never returned). |

`execution` is absent while the pizza has not started. `findExecutionsByWorkItemIds` returns the executions by pizza id and adds `workItemId`. The execution is not part of the order nor queue DTOs.

The progress fields are described in [ADR-0065](../../adr/0065-activity-progress-embedded-in-the-execution.md). `activity-progress.service.js` writes them.

## Tests by Acceptance Criterion (#438)

| Criterion | Tests |
| --------- | ----- |
| AC1 Unique execution with the Active plan version, start time and user | `preparation-execution.domain.test.js`, `preparation-execution.service.test.js` (stores the start), flow 4.2 |
| AC2 Only eligible pending work starts | `preparation-execution.domain.test.js` (refusals), `preparation-execution.service.test.js` (refusals change nothing, stock shortage), flow 2.5 and 2.6 |
| AC3 One execution per pizza | `preparation-execution.integration.test.js` (10 simultaneous starts), `order.repository.integration.test.js`, flow 4.3 to 4.5 |
| AC4 `IN_PROGRESS` with the actual employee | `preparation-execution-api.integration.test.js`, `execution-port.test.js`, flow 5.1 |
| AC5 Departures flagged, with a reason | `preparation-execution.domain.test.js`, `api.preparation-executions.test.js`, flow 4.1 and 4.2 |
| AC6 Only an authenticated operation starts a pizza | `preparation-execution.permissions.test.js`, `api.preparation-executions.test.js` (401, 403, no `GET` starts), front end `visualization3d-kitchen-playback.test.js` (playing and replaying a plan sends no request; no module of the 3D page contains the start call), flow 2.1, 2.2 and 3.7 |

One open assembly per employee (BCK17) is covered by `assembly-employee.*` tests, `preparation-execution.service.test.js`, `preparation-execution.integration.test.js` (simultaneous starts, assemblies open before the rule, recovery) and flow 2.6, 2.7 and 4.5 of `preparation-progress-test-flow.http`.

The start dialog is covered by `start-pizza.test.js` (front end): request, departures, reason, busy employee, double click and texts in both languages.

The flow is `test-flows/preparation-execution-test-flow.http`. It creates its own order and leaves the stock as it was, so it can be repeated. It replaces the Active plan, ends the assemblies that its employee had open, and its pizza stays `IN_PROGRESS`, not completed: agree with the team before running it on the shared database.
