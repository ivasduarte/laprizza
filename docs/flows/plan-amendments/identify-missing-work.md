# UC1 - Identify Missing Work (BCK15)

| Attribute | Value |
| --------- | ----- |
| C4 view | Dynamic diagram, Level 3 (Component) |
| SAD view | Process View, Level 3 |
| Containers | Back-end API, Database |
| Endpoint | `GET /preparation-plans/missing-work` |
| Allowed roles | EMPLOYEE, MANAGER (permission `plans:read`); Guests 401, other roles 403 |
| Success response | 200 OK, also when nothing is missing (`items` empty) |
| Error handling | 401, 403 |
| ADRs | [ADR-0059](../../adr/0059-order-consistency-without-multi-document-transactions.md) |

## Description

Lists every `QUEUED` pizza that the Active plan does not allocate, by acceptance order. Each pizza says why it is missing and whether a new plan can include it now. The operation is read-only.

| Field | Content |
| ----- | ------- |
| `generatedAt` | Time of the answer. |
| `activePlanId`, `activePlanVersion` | The Active plan, or `null`. |
| `count`, `plannableCount` | Missing pizzas, and how many of them a new plan can include. |
| `truncated`, `maxOrders` | Whether there were more pending orders than the ones read. |
| `items[]` | `workItemId`, `acceptanceSeq`, `enqueuedAt`, `groupId`, `order` (`id`, `confirmedAt`, `deliveryType`, `deliveryMarker`), `item` (`kind`, `pizza`, `size`), `reason`, `plannable`, `blocked`. No customer data. |

| `reason` | When |
| -------- | ---- |
| `NO_ACTIVE_PLAN` | There is no Active plan. |
| `NOT_IN_ACTIVE_PLAN` | There is one, but it does not have the pizza. |

`blocked` is `null` when the pizza is plannable. Otherwise it has the reason for which the generation leaves the whole order out:

| `blocked.reason` | When |
| ---------------- | ---- |
| `work_already_started` | A pizza of the order started and has no execution data. |
| `component_without_preparation_role` | A component type has no preparation role (`componentTypes`). |
| `size_without_preparation_rule` | The active kitchen has no timing rule for the size (`sizes`). |

## Sequence

```mermaid
---
title: "UC1 - Identify Missing Work - C4 Dynamic, Level 3 (Component)"
---
sequenceDiagram
    autonumber
    actor staff as Restaurant Staff / Manager<br/>[Person]
    box rgba(120,150,200,0.15) Back-end API [Container: Node.js, Express]
        participant route as Route (Permissions)<br/>[Component: plan-amendments.routes.js]
        participant service as MissingWorkService<br/>[Component: Service]
        participant queue as PizzaQueueService<br/>[Component: Service]
        participant plans as Plan, control and kitchen readers<br/>[Component: Repositories]
        participant port as listExecutions<br/>[Component: execution-port.js]
        participant split as splitPlannable<br/>[Component: schedule-planning.service.js]
    end

    staff->>route: GET /preparation-plans/missing-work
    activate route
    route->>route: requirePermission(PLANS_READ), else 401 / 403
    route->>service: getMissingWork()
    activate service
    par Read the current data
        service->>queue: listPendingOrders()
        queue-->>service: pizzas of the pending orders, any status
    and
        service->>plans: findControl()
        plans-->>service: activePlanId or null
    and
        service->>plans: loadKitchenConfiguration()
        plans-->>service: active kitchen or null
    end
    opt There is an Active plan
        service->>plans: findPlanById(activePlanId)
        plans-->>service: Active plan
    end
    opt Some pizzas have started
        service->>port: listExecutions(startedIds)
        port-->>service: real executions (BCK16, BCK17)
    end
    service->>split: splitPlannable(items, executions, sizes with a rule)
    split-->>service: orders left out, with the reason
    service->>service: keep the QUEUED pizzas outside the Active plan, by acceptanceSeq
    service-->>route: missing work
    deactivate service
    route-->>staff: 200 OK
    deactivate route
```

## Rules

- The Active plan is the one of the control document (`activePlanId`), whatever the status stored in the plan.
- "Plannable" uses the same function as the plan generation (`splitPlannable`), so the list and the next plan agree.
- Without an active kitchen the sizes are not checked.
- The missing work is solved with a [plan amendment](./amend-plan.md) without availability changes, or with a new plan (BCK14).

## Web Application

The tab "Preparation plan" of the page `/ai` reads this list to show which waiting orders cannot be planned, before the Manager generates a plan ([WEB11](../planning-viewer-integration/README.md)).

## Tests by Acceptance Criterion

| Criterion | Tests |
| --------- | ----- |
| AC1 List pending pizza items without an Active plan | `missing-work.service.test.js`, `api.plan-amendments.test.js` (missing work, permissions), flow 2.1 to 2.3, 5.8 |

The other criteria are in [Amend a Preparation Plan](./amend-plan.md#tests-by-acceptance-criterion).
