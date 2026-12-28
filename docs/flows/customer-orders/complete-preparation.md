# UC10 - Complete a Pizza (BCK18)

| Attribute | Value |
| --------- | ----- |
| C4 view | Dynamic diagram, Level 3 (Component) |
| SAD view | Process View, Level 3 |
| Containers | Web Application, Back-end API, Database |
| Endpoint | `POST /pizza-queue/{workItemId}/complete` + `Idempotency-Key` |
| Allowed roles | EMPLOYEE, MANAGER (`preparations:progress`); Guests 401, other roles 403 |
| Success response | 200 OK with the completed pizza, also on a retry |
| Error handling | 400, 401, 403, 404, 409 ([Errors](#errors)) |
| ADRs | [ADR-0071](../../adr/0071-pizza-completion-in-one-write-with-the-order-as-owner-of-the-marker.md), [ADR-0059](../../adr/0059-order-consistency-without-multi-document-transactions.md) |

## Description

After the [cooking ends](./record-progress.md) (BCK17), the staff confirm that the pizza is ready. The pizza becomes `COMPLETED`. With the last pizza, its order becomes `READY` and its delivery marker can be used by another order. The stock and the saved plans do not change.

| Request | Rule |
| ------- | ---- |
| `workItemId` (path) | `{orderId}-{item}-{unit}`; otherwise 400. |
| `Idempotency-Key` (header) | Required UUID, scoped to the pizza. |
| `executionId` (body) | Required: the execution the user is looking at. |
| Any other field | 400 `VALIDATION_ERROR`: the time and the user are never accepted. |

## Pizza-Ready, Order-Ready and Order-Served

The answer has the three moments apart, in `readiness`.

| Moment | When | Delivery marker |
| ------ | ---- | --------------- |
| `pizzaReady` | The pizza is `COMPLETED` | In use while another pizza of the order is unfinished |
| `orderReady` | Every pizza of the order is `COMPLETED`: order `READY` | Released in the same write (`deliveryMarker.releasedAt`); the assignment stays in the order |
| `orderServed` | Order `SERVED`. Physical serving is outside the model, so no operation sets it | - |

`item.status` uses the rule of the order (`deriveOrderStatus`) over the pizzas of that item. Saving or changing a plan, and playing or finishing a simulation, never complete a pizza nor release a marker.

## Sequence

```mermaid
---
title: "UC10 - Complete a Pizza - C4 Dynamic, Level 3 (Component)"
---
sequenceDiagram
    autonumber
    actor staff as Restaurant Staff / Manager<br/>[Person]
    box rgba(120,150,200,0.15) Back-end API [Container: Node.js, Express]
        participant route as Route (Joi & Permissions)<br/>[Component: preparation-executions.routes.js]
        participant controller as Controller<br/>[Component: execution-history.controller.js]
        participant service as ExecutionHistoryService<br/>[Component: Service]
        participant domain as ExecutionCompletionDomain<br/>[Component: Domain]
        participant orders as OrderRepository<br/>[Component: Repository]
        participant markers as DeliveryMarkerRepository<br/>[Component: Repository]
    end
    box rgba(200,160,100,0.15) Database [Container: MongoDB]
        participant db as orders, deliveryMarkers<br/>[Collections]
    end

    staff->>route: POST /pizza-queue/{workItemId}/complete { executionId }
    activate route
    route->>route: requirePermission(PREPARATIONS_PROGRESS), then pizza id, Idempotency-Key and body
    alt Not authenticated, not allowed or invalid
        route-->>staff: 401 / 403 / 400
    else Valid
        route->>controller: complete(req, res, next, service)
        activate controller
        controller->>service: completePizza({ workItemId, executionId, userId, idempotencyKey })
        activate service
        loop Until stored, up to 3 attempts
            service->>orders: findByWorkItemId(workItemId)
            orders->>db: findOne
            db-->>orders: order or null
            orders-->>service: order or null
            alt Unknown pizza
                service-->>controller: 404 PIZZA_NOT_FOUND
            else Retry of a stored completion
                service->>markers: release(code, orderId), when the order released it
                service-->>controller: the same result
            else New completion
                service->>domain: completePizza({ order, workItemId, completedAt, completedBy })
                domain-->>service: record and order status, or DomainError
                alt Refused by the domain
                    service-->>controller: 409, nothing changed
                else Accepted
                    service->>orders: storeCompletion(...)
                    orders->>db: findOneAndUpdate: pizza IN_PROGRESS, other pizzas as read
                    db-->>orders: updated order or null
                    orders-->>service: updated order, or null to read again
                end
            end
        end
        opt Last pizza of a table order
            service->>markers: release(code, orderId)
            markers->>db: updateOne: only if this order holds it
        end
        service-->>controller: completed pizza
        deactivate service
        controller-->>staff: 200 with the pizza, or the error
        deactivate controller
    end
    deactivate route
```

## Rules

| Rule | Where |
| ---- | ----- |
| The assembly and the cooking must have ended. The refusal lists what is missing (`details.pendingStages`). | `execution-completion.domain.js` |
| Only a pizza of an order `IN_PREPARATION`, once. | `completePizza`, `storeCompletion` |
| Two last pizzas completed at the same time: the order is `READY` and the marker is released once. | `storeCompletion`, ADR-0071 |
| The marker is freed only if this order still holds it. | `delivery-marker.repository.js` `release` |
| A marker that was not freed is recovered by the next order that asks for it. | `order.service.js` `reserveMarker` |
| The answer has no waiting times, departures nor corrections: the staff cannot read the history. | `execution-history.dto.js` `toCompletionDto` |

A completion changes started work, so the proposed and saved plans, and the plan amendments, calculated before it cannot be activated (`execution_changed`): a new one is needed.

## Errors

A refused completion changes nothing. The refusals marked with * have the current execution in `details.execution`.

| Status | Code |
| ------ | ---- |
| 400 | `VALIDATION_ERROR`, `IDEMPOTENCY_KEY_REQUIRED`, `BAD_REQUEST` (invalid pizza id) |
| 401 / 403 | No valid session / without the permission |
| 404 | `PIZZA_NOT_FOUND` |
| 409 | `PIZZA_NOT_STARTED`, `EXECUTION_NOT_RECORDED` (pizza started without a record), `ACTIVITIES_NOT_FINISHED`\*, `PIZZA_ALREADY_COMPLETED`\*, `ORDER_NOT_IN_PREPARATION`\*, `EXECUTION_MISMATCH`\*, `EXECUTION_CHANGED`\*, `INVALID_CHRONOLOGY`\*, `IDEMPOTENCY_KEY_REUSED` |

## Web Application

"Complete pizza" is the last step of `nextTransition` (`features/orders/progress/pizza-progress.js`), after "Finish cooking". The pizza queue and the operational mode of the 3D page show it with the same dialog as the other steps. A completed pizza leaves both, and its order shows "Ready".

## Tests by Acceptance Criterion

| Criterion | Tests |
| --------- | ----- |
| AC2 Completion only after every mandatory activity; item and order states | `execution-completion.domain.test.js`, `execution-history.service.test.js` |
| AC4 Pizza-ready, order-ready and order-served; marker released with the last pizza and kept in the history | `execution-history.integration.test.js` (simultaneous last pizzas, late retry, marker that was not freed), `order.service.test.js` |
| Permissions and validation | `api.execution-history.test.js`, `api.authorization-matrix.test.js` |
| Web Application | `pizza-progress.test.js`, `operational-mode.test.js`, `e2e/bck17-queue-progress.spec.js`, `e2e/bck17-operational-mode.spec.js` |
