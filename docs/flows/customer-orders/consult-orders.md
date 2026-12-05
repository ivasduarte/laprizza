# UC3 to UC5 - Consult Orders

| Attribute        | Value                                                                                                                                                                                                                                                                   |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C4 view          | Dynamic diagram, Level 3 (Component)                                                                                                                                                                                                                                    |
| SAD view         | Process View, Level 3                                                                                                                                                                                                                                                   |
| Containers       | Back-end API, Database                                                                                                                                                                                                                                                  |
| Endpoints        | `GET /orders/{id}` (header `X-Order-Token` for guests), `GET /orders/mine`, `GET /orders?status&marker`                                                                                                                                                                 |
| Allowed roles    | `GET /orders/{id}`: permission `orders:read:own` (every user, Guest included), answered only to the owner, the guest with the order token or the staff (`orders:read`). `GET /orders/mine`: every authenticated user. `GET /orders`: EMPLOYEE, MANAGER (`orders:read`). |
| Success response | 200 OK, `OrderDto` or an array of `OrderDto` (most recent first, at most 100)                                                                                                                                                                                           |
| Error handling   | 400 (id not 24 hex, invalid `status`/`marker` filter), 401, 403 (`GET /orders` without `orders:read`), 404 `ORDER_NOT_FOUND`                                                                                                                                            |
| ADRs             | [ADR-0061](../../adr/0061-guest-order-access-token.md)                                                                                                                                                                                                                  |

`OrderDto` (`order.dto.js`): `{ id, status, submission: { status: "ACCEPTED", submittedAt }, confirmedAt, owner: { type }, deliveryType, deliveryMarker, group, items, total, currency, pizzas: [{ id, itemIndex, unitIndex, acceptanceSeq, status }] }`. It never contains the owner's user id, contacts or dietary profile.

## UC3 - Consult Order

`OrderService.getOrder(principal, id, token)` reads the order and allows it when one of these holds; otherwise it answers 404 `ORDER_NOT_FOUND`, the same answer as an unknown id, so guessed ids reveal nothing (AA05/AA08):

- the caller has `orders:read` (EMPLOYEE, MANAGER);
- the order is an `ACCOUNT` order and the caller is that account;
- the order is a `GUEST` order and `X-Order-Token` is its token (`guestTokens.verify`, constant-time comparison). The delivery marker is never accepted as a credential.

## UC4 - List Own Orders

`requireAuthenticated` and `OrderService.listMine(principal)` → `orderRepository.listByOwner(userId)`: the account's orders, newest first. Guests have no list; they reach each order with its token.

## UC5 - List Orders (internal)

`requirePermission(ORDERS_READ)`, query validated by Joi (`status` in `CONFIRMED`, `IN_PREPARATION`, `READY`, `SERVED`, `CANCELLED`; `marker` M01..M99), then `orderRepository.list({ status, marker })`. Filtering by marker returns every order that used the code (assignment history), each as a separate group.

## Diagram

```mermaid
---
title: "UC3 - Consult Order - C4 Dynamic, Level 3 (Component)"
---
sequenceDiagram
    autonumber
    actor user as Guest / Customer / Staff<br/>[Person, via the SPA]
    box rgba(120,150,200,0.15) Back-end API [Container: Node.js, Express]
        participant route as Route (Permissions)<br/>[Component: orders.routes.js]
        participant controller as OrdersController<br/>[Component: Controller]
        participant service as OrderService<br/>[Component: Service]
        participant orders as OrderRepository<br/>[Component: Repository, MongoDB/mock]
        participant tokens as GuestOrderTokens<br/>[Component: HMAC signer]
    end

    user->>route: GET /orders/{id} (Authorization? X-Order-Token?)
    activate route
    route->>route: requirePermission(ORDERS_READ_OWN) and validateOrderId (24 hex, else 400)
    route->>controller: getById(req, res, next, orderService)
    activate controller
    controller->>service: getOrder(principal, id, X-Order-Token)
    activate service
    service->>orders: findById(id)
    orders-->>service: order or null
    alt Not found
        service-->>controller: AppError 404 ORDER_NOT_FOUND
    else Found
        alt Staff (orders:read)
            service-->>controller: toOrderDto(order)
        else ACCOUNT order and caller is the owner
            service-->>controller: toOrderDto(order)
        else GUEST order
            service->>tokens: verify(order, token)
            alt Valid token
                service-->>controller: toOrderDto(order)
            else Missing or wrong token
                service-->>controller: AppError 404 ORDER_NOT_FOUND
            end
        else Anyone else
            service-->>controller: AppError 404 ORDER_NOT_FOUND
        end
    end
    deactivate service
    controller-->>user: 200 OrderDto / 404
    deactivate controller
    deactivate route
```
