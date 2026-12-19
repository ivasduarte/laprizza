# UC6 - Consult Pizza Preparation Feed

| Attribute        | Value                                                                                                                                                                                                                                                                               |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C4 view          | Dynamic diagram, Level 3 (Component)                                                                                                                                                                                                                                                |
| SAD view         | Process View, Level 3                                                                                                                                                                                                                                                               |
| Containers       | Back-end API, Database                                                                                                                                                                                                                                                              |
| Endpoint         | `GET /pizza-queue?status=QUEUED[,IN_PROGRESS]` (default `QUEUED`)                                                                                                                                                                                                                   |
| Allowed roles    | EMPLOYEE, MANAGER (permission `orders:queue:read`); Guests 401, Customers 403                                                                                                                                                                                                       |
| Success response | 200 OK, array of `{ workItemId, acceptanceSeq, enqueuedAt, status, order: { id, confirmedAt, deliveryType, deliveryMarker, markerAssignment: { code, assignedAt, releasedAt } or null }, group: { kind, id }, item: { index, unitIndex, kind, pizza, size, components (without prices, each with its preparation `role`: `DOUGH`, `SAUCE`, `CHEESE`, `TOPPING` or `null` for a custom type, AI07), allergens } }`, ordered by `acceptanceSeq`, at most 500 |
| Error handling   | 400 `VALIDATION_ERROR` (unknown status), 401, 403                                                                                                                                                                                                                                   |
| ADRs             | [ADR-0059](../../adr/0059-order-consistency-without-multi-document-transactions.md)                                                                                                                                                                                                 |

## Description

The feed is the authoritative list of confirmed pizzas waiting for (or in) preparation. Quantities are already expanded: each row is one pizza with its parent order, delivery marker when applicable, table-service group and item references, and the recipe snapshot needed by planning (AI07) and the viewer.

- The feed is read-only. Pizzas enter the queue exactly once, inside the atomic insert of their order ([UC2](./submit-order.md)), so polling or retries can never enqueue a pizza twice.
- `acceptanceSeq` records arrival and breaks timestamp ties deterministically (item order, then unit order inside one order). It is not the processing order: the AI plan decides it.
- No customer data: the rows have no owner, contacts or dietary profile, so they can feed 3D overlays.
- `markerAssignment` is the assignment of the delivery marker to the order (WEB11): still assigned while `releasedAt` is `null`; `null` for a non-table order.

`OrderRepository.listWorkItems({ statuses })` is one aggregation: `$match` orders with a matching work item (index on `workItems.status, workItems.acceptanceSeq`), `$unwind` the work items, `$match` again, `$sort` by `acceptanceSeq`, `$limit 500`, `$project` the order references, the work item and its item (`$arrayElemAt items[workItem.itemIndex]`). `toQueueItemDto` removes the component prices.

## Diagram

```mermaid
---
title: "UC6 - Consult Pizza Preparation Feed - C4 Dynamic, Level 3 (Component)"
---
sequenceDiagram
    autonumber
    actor staff as Restaurant Staff / Manager<br/>[Person, via the SPA]
    box rgba(120,150,200,0.15) Back-end API [Container: Node.js, Express]
        participant route as Route (Joi & Permissions)<br/>[Component: orders.routes.js, pizzaQueueRouterFactory]
        participant controller as OrdersController<br/>[Component: Controller]
        participant service as PizzaQueueService<br/>[Component: Service]
        participant orders as OrderRepository<br/>[Component: Repository, MongoDB/mock]
    end
    box rgba(200,160,100,0.15) Database [Container: MongoDB]
        participant db as orders<br/>[Collection]
    end

    staff->>route: GET /pizza-queue?status=QUEUED
    activate route
    route->>route: requirePermission(ORDERS_QUEUE_READ)
    route->>route: validateQuery (status: QUEUED and/or IN_PROGRESS)
    alt Invalid status
        route-->>staff: 400 VALIDATION_ERROR
    else Valid
        route->>controller: listQueue(req, res, next, pizzaQueueService)
        activate controller
        controller->>service: list({ statuses })
        activate service
        service->>orders: listWorkItems({ statuses })
        activate orders
        orders->>db: aggregate: $match, $unwind workItems, $match, $sort acceptanceSeq, $limit 500, $project
        db-->>orders: rows
        orders-->>service: rows (order refs, work item, item snapshot)
        deactivate orders
        service->>service: toQueueItemDto (no prices, no owner)
        service-->>controller: pizza rows
        deactivate service
        controller-->>staff: 200 OK (read-only, nothing enqueued)
        deactivate controller
    end
    deactivate route
```
