# AI07 UC1 - Propose a Preparation Plan

| Attribute | Value |
|---|---|
| C4 view | Dynamic diagram, Level 3 (Component) |
| SAD view | Process View, Level 3 |
| Containers | Back-end API, Database, AI Scheduling Module |
| Endpoint | `POST /planning/schedule` with body `{ algorithm: { name, parameters? } }` (back end), which calls `POST /service/schedule` with `{ request, snapshot }` and `X-Api-Key` (AI Scheduling Module) |
| Allowed roles | MANAGER (permission `planning:execute`); the back end calls the AI Scheduling Module with its service identity |
| Success response | 200 OK, `{ status: "ok", contractVersion: "1.1", simulation: false, timeUnit: "seconds", planOrigin, versions, algorithm, dispatchSequence[], activities[], tables[], objective, diagnostics }` |
| Error handling | 401/403; 400 `VALIDATION_ERROR` / `MALFORMED_JSON`; 409 `KITCHEN_CONFIGURATION_NOT_ACTIVE`, `NO_PENDING_PIZZAS`, `NO_PLANNABLE_PIZZAS` (`details { leftOut, warnings }`); 422 `AI_INVALID_DATA` (`details { kind, problems }`), 422 `AI_SEARCH_BUDGET_EXHAUSTED`; 503 `AI_SERVICE_UNAVAILABLE` (`details.reason`, `Retry-After: 5`); 504 `AI_SERVICE_TIMEOUT`. Nothing is saved, on success or on error. |
| ADRs | [ADR-0020](../../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md), [ADR-0018](../../adr/0018-secrets-management-strategy.md), [ADR-0053](../../adr/0053-permission-based-authorization-matrix.md) |

## Description

The Manager asks for a preparation plan of the pending pizzas with one of the five algorithms: `baseline` (acceptance order), `exhaustive` (every permutation within `timeLimitSeconds`, UC3), `constructive`, `insertion-local-search` or `best-of-both` (the heuristics of AI12, [Selection by name](./heuristic-interface.md#selection-by-name)). There is no page for it yet, so the request is sent through the API (Swagger UI or `backend/test-flows/planning-schedule-test-flow.http`).

The back end:

1. `requirePermission(Permission.PLANNING_EXECUTE)` checks the session and the permission (401 or 403).
2. `validateScheduleBody` validates the body with `scheduleRequestSchema`: `algorithm.name` is one of the five names (`scheduleAlgorithmSchema`); `exhaustive` accepts only `timeLimitSeconds` between 1 and 300, `insertion-local-search` and `best-of-both` also `maxEvaluations` between 1 and 1000000, and `baseline` and `constructive` no parameter. Missing parameters default to `{}`. An invalid body answers 400 `VALIDATION_ERROR` with every problem, and nothing is read.
3. `SchedulePlanningService.proposePlan` calls `calculatePlan`:
   1. `loadKitchenConfiguration` reads the active kitchen configuration and projects it with `toSnapshotKitchenConfiguration` (BCK13): `id`, `resourceConfigVersion`, `operationalResources`, `activeRuleVersion` (the latest rule version), `resourceAvailabilityOverrides`. Without an active configuration: 409 `KITCHEN_CONFIGURATION_NOT_ACTIVE`, and the AI service is not called.
   2. `PizzaQueueService.listPendingOrders` reads every pizza, of any status, of the orders that still have a `QUEUED` or `IN_PROGRESS` pizza (`listWorkItemsOfPendingOrders`, at most 200 orders, oldest first, never cutting an order). The roles of the components come from one `findByIds` of their types (`preparationRoleOf`: `BASE_DOUGH` → `DOUGH`, `BASE_SAUCE` → `SAUCE`, `CHEESE`, `TOPPING`; a custom type → `null`).
   3. `splitPlannable` groups the pizzas by order. `listExecutions` first reads the executions of the started pizzas (`findExecutionsByWorkItemIds`). An order with started pizzas is planned with all of them as fixed work; it is left out and reported when one has no execution data (`work_already_started`) a component has no role (`component_without_preparation_role`) or a size has no timing rule in the active kitchen (`size_without_preparation_rule`; not checked when the kitchen has no size rule at all, which stays a 422 of the AI service). An order with only work in progress is included, because it occupies resources. No waiting pizza and nothing left out: 409 `NO_PENDING_PIZZAS`. No waiting pizza can be planned and some order was left out: 409 `NO_PLANNABLE_PIZZAS` with `details { leftOut, warnings }`.
   4. Builds the request (`planOrigin` = the time the data was read, the algorithm with its effective parameters, with the defaults of `withEffectiveParameters`: `timeLimitSeconds: 10` for `exhaustive`, `insertion-local-search` and `best-of-both`, and `maxEvaluations: 20000` for the last two, `simulation: false`) and the snapshot (`meta { snapshotId (UUID), retrievedAt, simulated: false }`, the kitchen configuration and `toSchedulingQueue(plannable)`: groups `{ id, orderId, deliveryMarker, confirmedAt }` and pizzas `{ id, groupId, acceptanceSeq, releaseAt, status, execution (started pizzas only), sizeId, components[{ id, role, stockUnits }] }`).
4. `AiServiceClient.calculate('schedule', request, snapshot)` sends `POST {AI_SERVICE_URL}/service/schedule` with `X-Api-Key`, never the user's token. It waits `AI_SERVICE_TIMEOUT_SECONDS` (15 s), or `timeLimitSeconds + 10 s` when that is longer (`timeoutFor`).

The AI Scheduling Module checks the key, validates the body and calculates the plan ([UC2](./request-schedule.md)). It answers 200 with the plan, or 400 / 422 with every problem.

Back in the back end, a 200 is returned with the queue warnings added to `diagnostics.warnings` (`queue_truncated` first, then one `order_left_out` per order left out). A 422 is passed on with its code and details. A 400 of the AI service is a contract mismatch (the back end validates the same request) and, like a refused connection, an invalid answer, a rejected key or a 500, becomes 503 `AI_SERVICE_UNAVAILABLE` with `details.reason` and `Retry-After: 5`. No answer in time is 504 `AI_SERVICE_TIMEOUT`.

The plan is a proposal: nothing is saved, and no order, execution, stock or queue entry changes. Saving and activating a plan is BCK14, which reuses `calculatePlan`.

## Diagram

```mermaid
---
title: "UC1 - Propose a Preparation Plan - C4 Dynamic, Level 3 (Component)"
---
sequenceDiagram
    autonumber
    actor manager as Manager<br/>[Person]
    box rgba(120,150,200,0.15) Back-end API [Container: Node.js, Express]
        participant route as Route (Joi & Permissions)<br/>[Component: Router and middleware]
        participant controller as PlanningController<br/>[Component: Controller]
        participant service as SchedulePlanningService<br/>[Component: Service]
        participant data as AiDataService<br/>[Component: Service]
        participant queue as PizzaQueueService<br/>[Component: Service]
        participant orders as OrderRepository<br/>[Component: Repository, MongoDB]
        participant types as PizzaComponentTypeRepository<br/>[Component: Repository, MongoDB]
        participant client as AiServiceClient<br/>[Component: fetch]
    end
    box rgba(170,130,190,0.15) AI Scheduling Module [Container: SWI-Prolog]
        participant server as AI HTTP Server<br/>[Component: SWI-Prolog HTTP server]
        participant plan as Schedule Plan<br/>[Component: Prolog rules]
    end

    activate manager
    manager->>route: POST /api/v2/planning/schedule { algorithm: { name, parameters } }, Bearer token
    activate route
    route->>route: requirePermission(Permission.PLANNING_EXECUTE) and scheduleRequestSchema
    alt 401 / 403 / invalid body
      route-->>manager: 401 / 403 / 400 VALIDATION_ERROR (nothing is read)
    else Accepted
      route->>controller: proposeSchedule(req, res, next, schedulePlanningService, params)
      activate controller
      controller->>service: proposePlan({ algorithm })
      activate service
      service->>data: toSnapshotKitchenConfiguration(active kitchen configuration)
      activate data
      data-->>service: { id, resourceConfigVersion, operationalResources, activeRuleVersion, resourceAvailabilityOverrides } or null
      deactivate data
      alt No active kitchen configuration
        service-->>controller: AppError 409 KITCHEN_CONFIGURATION_NOT_ACTIVE
      else Active
        service->>queue: listPendingOrders()
        activate queue
        queue->>orders: listWorkItemsOfPendingOrders({ maxOrders: 200 })
        activate orders
        orders-->>queue: { rows (every pizza of the pending orders), truncated, maxOrders }
        deactivate orders
        queue->>types: findByIds(type ids of the components)
        activate types
        types-->>queue: Component types
        deactivate types
        queue->>queue: preparationRoleOf(type) → role of each component
        queue-->>service: { items, truncated, maxOrders }
        deactivate queue
        opt Some pizza has started
          service->>orders: listExecutions(started ids) → findExecutionsByWorkItemIds
          activate orders
          orders-->>service: Map of executions (employeeId, startedAt)
          deactivate orders
        end
        service->>service: splitPlannable(items, executions) → plannable, leftOut
        alt Nothing pending / nothing plannable
          service-->>controller: AppError 409 NO_PENDING_PIZZAS / NO_PLANNABLE_PIZZAS { leftOut, warnings }
        else Pizzas to plan
          service->>service: request { planOrigin, algorithm, simulation: false }, snapshot { meta, kitchenConfiguration, queue: toSchedulingQueue(plannable, executions) }
          service->>client: calculate('schedule', request, snapshot)
          activate client
          client->>server: POST /service/schedule { request, snapshot }, X-Api-Key (timeout = timeoutFor)
          activate server
          server->>plan: schedule_response(Input, Status, Body) (UC2)
          activate plan
          plan-->>server: 200 plan / 400 VALIDATION_ERROR / 422 AI_INVALID_DATA, AI_SEARCH_BUDGET_EXHAUSTED
          deactivate plan
          server-->>client: Status and JSON body
          deactivate server
          alt 200
            client-->>service: Plan
          else 422
            client-->>service: AppError 422 (same code and details)
          else 400, 401/403, 500, connection refused, invalid answer
            client-->>service: AppError 503 AI_SERVICE_UNAVAILABLE (details.reason, Retry-After 5)
          else No answer in time
            client-->>service: AppError 504 AI_SERVICE_TIMEOUT
          end
          deactivate client
          service->>service: withWarnings(plan, queue_truncated + order_left_out)
        end
      end
      service-->>controller: Plan or error
      deactivate service
      controller-->>route: 200 OK or error
      deactivate controller
      route-->>manager: 200 OK (proposal) / 4xx / 5xx
    end
    deactivate route
    deactivate manager

    Note over service,plan: Nothing is saved. Orders, executions, stock and the queue never change.
```

See the [README](./README.md) for the notation key and the element catalogue.
