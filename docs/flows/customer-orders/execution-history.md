# UC11 and UC12 - Consult and Correct the Preparation History (BCK18)

| Attribute | Value |
| --------- | ----- |
| C4 view | Dynamic diagram, Level 3 (Component) |
| SAD view | Process View, Level 3 |
| Containers | Web Application, Back-end API, Database |
| Endpoints | `GET /preparation-executions`, `GET /preparation-executions/{executionId}`, `POST /preparation-executions/{executionId}/corrections` + `Idempotency-Key` |
| Page | `/execution-history` |
| Allowed roles | MANAGER: `executions:read` to consult, `executions:correct` to correct; Guests 401, other roles 403 |
| Success response | 200 OK |
| Error handling | 400, 401, 403, 404, 409, 422 ([Errors](#errors)) |
| ADRs | [ADR-0072](../../adr/0072-corrections-appended-to-the-corrected-execution.md), [ADR-0065](../../adr/0065-activity-progress-embedded-in-the-execution.md) |

## UC11 - Consult the History

One row per started pizza, the most recent start first. Reading it records nothing. It has no contacts nor dietary data of the client.

| Filter | Meaning |
| ------ | ------- |
| `from`, `to` | Start of the pizza in `[from, to)`. ISO 8601 with an explicit offset |
| `orderId` | Order |
| `resourceId` | Assembly employee or oven really used |
| `status` | `IN_PROGRESS` or `COMPLETED`. A waiting pizza has no execution |
| `page`, `pageSize` | From 1; 25 by default, at most 100. The answer has `total` |

| Value | Definition |
| ----- | ---------- |
| `waitingSeconds` | Client submission to the end of the cooking of the pizza; `null` before that |
| `queuedSeconds` | Part of it before the assembly started |
| `order.waitingSeconds` | Client submission to the end of the last cooking, as in AI07; `null` while a pizza of the order is unfinished |
| `order.readyAt` | Completion of the last pizza |
| `activities[].differences` | Durations and delays against the plan, stored by [BCK17](./record-progress.md#differences-from-the-plan) |
| `order.markerAssignment` | Marker with `assignedAt` and `releasedAt`, kept after another order uses it |

## UC12 - Correct a Completed Execution

The only way to change a completed execution.

| Field (body) | Rule |
| ------------ | ---- |
| `revision` | Required: the one on screen. Another one is 409 `EXECUTION_CHANGED` |
| `reason` | Required, at most 500 characters |
| `assembly` | `employeeId`, `startedAt`, `endedAt`: only the ones to correct |
| `cooking` | `ovenId`, `slot`, `startedAt`, `endedAt`: only the ones to correct |
| Any other field | 400 `VALIDATION_ERROR` |

```mermaid
---
title: "UC12 - Correct a Completed Execution - C4 Dynamic, Level 3 (Component)"
---
sequenceDiagram
    autonumber
    actor manager as LaPrizza Manager<br/>[Person]
    box rgba(120,150,200,0.15) Back-end API [Container: Node.js, Express]
        participant route as Route (Joi & Permissions)<br/>[Component: execution-history.routes.js]
        participant service as ExecutionHistoryService<br/>[Component: Service]
        participant domain as ExecutionCorrectionDomain<br/>[Component: Domain]
        participant plans as PreparationPlanRepository<br/>[Component: Repository]
        participant orders as OrderRepository<br/>[Component: Repository]
    end
    box rgba(200,160,100,0.15) Database [Container: MongoDB]
        participant db as orders, preparation plans<br/>[Collections]
    end

    manager->>route: POST /preparation-executions/{executionId}/corrections { revision, reason, ... }
    activate route
    route->>route: requirePermission(EXECUTIONS_CORRECT), then id, Idempotency-Key and body
    route->>service: correctExecution(...), through the controller
    activate service
    service->>orders: findByExecutionId(executionId)
    orders->>db: findOne
    orders-->>service: order or null
    alt Unknown execution
        service-->>route: 404 EXECUTION_NOT_FOUND
    else Retry of a stored correction
        service-->>route: the same result
    else Another revision
        service-->>route: 409 EXECUTION_CHANGED with the current execution
    else New correction
        service->>plans: findPlanByVersion of the assembly and of the cooking
        plans-->>service: plans
        service->>domain: correctExecution(...)
        domain->>domain: Completed, reason, changes, resources, chronology and new differences
        domain-->>service: old and new values, or DomainError
        alt Refused by the domain
            service-->>route: 409 / 422, nothing changed
        else Accepted
            service->>orders: storeCorrection(...)
            orders->>db: findOneAndUpdate: values and correction, same revision
            orders-->>service: updated order, or null when another correction was first
            service-->>route: corrected execution, or 409
        end
    end
    deactivate service
    route-->>manager: 200 with the execution, or the error
    deactivate route
```

| Rule | Where |
| ---- | ----- |
| Only a `COMPLETED` pizza, with a reason and at least one different value. | `execution-correction.domain.js` |
| Submission ≤ assembly start < assembly end ≤ cooking start < cooking end ≤ completion. Nothing can be in the future. | `assertChronology` |
| The employee, the oven and the slot must exist in the kitchen of the plan. Their availability is not checked: a correction records what really happened. | `assertResourcesExist` |
| The differences are calculated again with the plan version of each activity. | `correctExecution` |
| The pizza, the order, the marker, the saved plan, the users who recorded the events and the departures declared at the start never change. | `storeCorrection` |
| Of several simultaneous corrections of the same revision, one is stored. | `storeCorrection`, ADR-0072 |

Correcting a pizza of an order that is still open makes stale the plans calculated before (`execution_changed`), as its [completion](./complete-preparation.md#rules) does.

## Errors

| Status | Code |
| ------ | ---- |
| 400 | `VALIDATION_ERROR`, `IDEMPOTENCY_KEY_REQUIRED`, `BAD_REQUEST` (invalid execution id) |
| 401 / 403 | No valid session / without the permission |
| 404 | `EXECUTION_NOT_FOUND` |
| 409 | `PIZZA_NOT_COMPLETED`, `EXECUTION_CHANGED`, `INVALID_CHRONOLOGY` (each with `details.execution`), `IDEMPOTENCY_KEY_REUSED` |
| 422 | `CORRECTION_WITHOUT_CHANGES`, `EMPLOYEE_NOT_FOUND`, `OVEN_NOT_FOUND`, `OVEN_SLOT_NOT_FOUND` (each with `details.execution`) |

## Web Application

| Module (`frontend/src/features/orders/history/`) | Responsibility |
| ------------------------------------------------ | -------------- |
| `execution-history-page.jsx` | Filters, table and pages; each row links to the pizza in `/orders?id&pizza` |
| `execution-details.jsx` | One preparation, its marker, activities and corrections |
| `correction-form.jsx` | Correction with a reason. Only the fields the user changed are sent |
| `execution-history.js` | Query, durations and body of the correction, without React |

A repeated submission after a lost answer uses the same key, so the correction is stored once.

## Tests by Acceptance Criterion

| Criterion | Tests |
| --------- | ----- |
| AC1 Filters, waiting time, durations and differences | `execution-history.integration.test.js` (filters and pages), `execution-history.service.test.js` |
| AC3 Read-only, except authorized corrections with a reason, old and new values | `execution-correction.domain.test.js`, `execution-history.service.test.js`, `execution-history.integration.test.js` (simultaneous corrections), `api.execution-history.test.js` |
| Web Application | `execution-history.test.js`, `registry-permissions.test.js`, `e2e/bck18-execution-history.spec.js`, `e2e/web03-role-navigation.spec.js` |
