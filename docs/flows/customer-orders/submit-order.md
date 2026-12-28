# UC2 - Submit (Confirm) Order

| Attribute        | Value                                                                                                                                                                                                                      |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C4 view          | Dynamic diagram, Level 3 (Component)                                                                                                                                                                                       |
| SAD view         | Process View, Level 3                                                                                                                                                                                                      |
| Containers       | Back-end API, Database                                                                                                                                                                                                     |
| Endpoint         | `POST /orders`, header `Idempotency-Key: <UUID>`, body `{ delivery: { type: "TABLE", marker } \| { type: "NON_TABLE" }, items: [...] }`                                                                                    |
| Allowed roles    | Guest and every authenticated user (permission `orders:create`)                                                                                                                                                            |
| Success response | 201 Created `{ order, guestToken? }` with `Location: /orders/{id}`; 200 OK `{ order, guestToken? }` for a retry of the same submission                                                                                     |
| Error handling   | 400 `IDEMPOTENCY_KEY_REQUIRED`, 400 `VALIDATION_ERROR`, 409 `ORDER_MARKER_IN_USE`, 409 `IDEMPOTENCY_KEY_REUSED`, 401                                                                                                       |
| ADRs             | [ADR-0059](../../adr/0059-order-consistency-without-multi-document-transactions.md), [ADR-0060](../../adr/0060-pizza-price-as-the-sum-of-component-size-prices.md), [ADR-0062](../../adr/0062-own-size-prices-for-predefined-pizzas.md), [ADR-0061](../../adr/0061-guest-order-access-token.md) |

## Description

The client submission confirms the order; there is no staff confirmation. The MongoDB deployment is not a replica set, so the flow uses no transactions: each critical step is one atomic single-document write, protected by a unique index or a conditional filter, and a failure after the marker reservation releases it (compensation).

1. **Authorization, key and body:** `requirePermission(Permission.ORDERS_CREATE)`, `requireIdempotencyKey` (UUID, else 400 `IDEMPOTENCY_KEY_REQUIRED`; stored lower case as `submissionKey`), `validateBody(submitSchema)` (delivery required; marker required for `TABLE`, forbidden for `NON_TABLE`).
2. **Replay check:** `requestHash = sha256(canonical JSON of the validated command)`. `orderRepository.findBySubmissionKey(key)`: if an order exists, it is a retry. Same owner (same account, or guest for a guest order) and same hash return that order with `created: false` (200), the same `confirmedAt` and, for a guest, the same token. Otherwise 409 `IDEMPOTENCY_KEY_REUSED`.
3. **Validation and snapshot:** `loadCatalogue` and `buildOrderLines(command, catalogue, { requireDelivery: true })`, as in [UC1](./quote-order.md). `confirmedAt = clock.now()`.
4. **Marker reservation (table orders):** `orderId = orderRepository.newId()`, then `deliveryMarkerRepository.reserve(code, { orderId, submissionKey, reservedAt })`: one `findOneAndUpdate` with upsert on the marker document, filter `active == null OR active.submissionKey == key`, update pipeline that keeps an existing reservation of the same submission. The returned `active.orderId` becomes the order id, so a retry after a crash, or concurrent retries, converge on one id. When the marker is held by another submission the upsert fails with E11000 and `reserve` returns `null`; the service then reads the holder: a reservation older than `ABANDONED_RESERVATION_MS` (60 s) whose order does not exist was abandoned, and one whose order has already released the marker (`deliveryMarker.releasedAt`, BCK18) was not freed: both are taken over with `takeOver` (conditional on the same `orderId` and `reservedAt`); otherwise 409 `ORDER_MARKER_IN_USE`.
5. **Acceptance sequence:** `counterRepository.nextBlock("pizzaQueue", pizzaCount)` (`$inc` with upsert) reserves one consecutive value per pizza.
6. **Order insert:** `createConfirmedOrder` builds the document: `status: CONFIRMED`, `confirmedAt`, `owner` (`ACCOUNT` with `userId`, or `GUEST`), `deliveryMarker: { code, assignedAt, releasedAt: null }`, `group: { kind: "ORDER", id }`, the item snapshots, `total`, and `workItems` (`expandWorkItems`: one per pizza, `id = {orderId}-{item}-{unit}`, consecutive `acceptanceSeq`, `status: QUEUED`, `stockDeducted: false`). `orderRepository.create` inserts it in one write (unique index on `submissionKey`).
7. **Failures:** E11000 on `submissionKey` means a concurrent retry stored it first: the winner is read and replayed (step 2) and the marker is kept. Any other error releases the marker (`release(code, orderId)`, only if this order holds it) and is rethrown (500).
8. **Answer:** `{ created: true, order: toOrderDto(order), guestToken? }` → 201 with `Location`. A guest order includes `guestToken = HMAC(secret, orderId + submissionKey)`.

Stock is not changed. The order's own `deliveryMarker` keeps the assignment history; the marker document is freed when every pizza is completed ([UC10](./complete-preparation.md), BCK18) or by an authorized cancellation.

## Diagram

```mermaid
---
title: "UC2 - Submit (Confirm) Order - C4 Dynamic, Level 3 (Component)"
---
sequenceDiagram
    autonumber
    actor client as Guest / Customer<br/>[Person, via the SPA]
    box rgba(120,150,200,0.15) Back-end API [Container: Node.js, Express]
        participant route as Route (Joi, Idempotency-Key & Permissions)<br/>[Component: orders.routes.js]
        participant controller as OrdersController<br/>[Component: Controller]
        participant service as OrderService<br/>[Component: Service]
        participant domain as order.domain<br/>[Component: Domain functions]
        participant orders as OrderRepository<br/>[Component: Repository, MongoDB/mock]
        participant markers as DeliveryMarkerRepository<br/>[Component: Repository, MongoDB/mock]
        participant counter as CounterRepository<br/>[Component: Repository, MongoDB/mock]
        participant tokens as GuestOrderTokens<br/>[Component: HMAC signer]
    end

    client->>route: POST /orders, Idempotency-Key, { delivery, items[] }
    activate route
    route->>route: requirePermission(ORDERS_CREATE)
    route->>route: requireIdempotencyKey (UUID) and validateBody(submitSchema)
    alt Missing key or invalid body
        route-->>client: 400 IDEMPOTENCY_KEY_REQUIRED / VALIDATION_ERROR
    else Accepted
        route->>controller: submit(req, res, next, orderService)
        activate controller
        controller->>service: submit(principal, command, submissionKey)
        activate service
        service->>service: requestHash = sha256(canonical(command))
        service->>orders: findBySubmissionKey(key)
        alt Already submitted (retry)
            orders-->>service: order
            alt Same owner and same requestHash
                service-->>controller: { created: false, order, guestToken? }
                controller-->>client: 200 OK (same order, same confirmedAt)
            else Different owner or body
                service-->>controller: AppError 409 IDEMPOTENCY_KEY_REUSED
                controller-->>client: 409
            end
        else New submission
            service->>service: loadCatalogue + buildOrderLines (see UC1)
            alt Rules violated
                service-->>controller: AppError 400 VALIDATION_ERROR
                controller-->>client: 400
            else Valid
                service->>orders: newId()
                opt Table delivery
                    service->>markers: reserve(code, { orderId, submissionKey, reservedAt })
                    alt Free, or held by this submission
                        markers-->>service: { active: { orderId, ... } } (orderId reused on retries)
                    else Held by another submission
                        markers-->>service: null
                        service->>markers: findByCode(code)
                        service->>orders: existsById(active.orderId)
                        alt Abandoned (older than 60 s, no order)
                            service->>markers: takeOver(code, abandoned, reservation)
                        else In use
                            service-->>controller: AppError 409 ORDER_MARKER_IN_USE
                            controller-->>client: 409 (details: delivery.marker, markerInUse)
                        end
                    end
                end
                service->>counter: nextBlock("pizzaQueue", pizzaCount)
                counter-->>service: firstAcceptanceSeq
                service->>domain: createConfirmedOrder({ id, owner, submissionKey, requestHash, lines, confirmedAt, firstAcceptanceSeq })
                domain-->>service: order document with items and QUEUED work items
                service->>orders: create(order) (one atomic insert)
                alt Inserted
                    orders-->>service: order
                    opt Guest order
                        service->>tokens: issue(order)
                    end
                    service-->>controller: { created: true, order, guestToken? }
                    controller-->>client: 201 Created, Location /orders/{id}
                else E11000 submissionKey (concurrent retry won)
                    service->>orders: findBySubmissionKey(key)
                    service-->>controller: replay (200 or 409), marker kept
                    controller-->>client: 200 / 409
                else Other failure
                    service->>markers: release(code, orderId) (compensation)
                    service-->>controller: error
                    controller-->>client: 500
                end
            end
        end
        deactivate service
        deactivate controller
    end
    deactivate route
```
