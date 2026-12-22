# UC1 - Quote Order

| Attribute        | Value                                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| C4 view          | Dynamic diagram, Level 3 (Component)                                                                               |
| SAD view         | Process View, Level 3                                                                                              |
| Containers       | Back-end API, Database                                                                                             |
| Endpoint         | `POST /orders/quote` with body `{ delivery?, items: [{ kind, pizzaProductId, sizeId, quantity, componentIds? }] }` |
| Allowed roles    | Guest and every authenticated user (permission `orders:create`, a Guest permission)                                |
| Success response | 200 OK `{ items: [snapshot], total, currency: "EUR", quotedAt }`                                                   |
| Error handling   | 400 `VALIDATION_ERROR` (Joi or business rules, every item checked), 401 (invalid token)                            |
| ADRs             | [ADR-0060](../../adr/0060-pizza-price-as-the-sum-of-component-size-prices.md), [ADR-0062](../../adr/0062-own-size-prices-for-predefined-pizzas.md) |

## Description

The client asks for the price and the snapshot of a draft before submitting it. The quote runs exactly the same validation and snapshot code as the submission, but writes nothing: no order, no marker reservation, no queue entry, no stock change. The delivery is optional; when it is sent it is validated, but its marker is never reserved.

1. **Authorization and body:** `requirePermission(Permission.ORDERS_CREATE)` (a Guest without `Authorization` header gets the Guest principal), then `validateBody(quoteSchema)` (Joi, `abortEarly: false`, `stripUnknown`: a price or any other unknown field sent by the client is discarded). `componentIds` is required for `PERSONALIZED` and forbidden for `PREDEFINED`.
2. **Catalogue:** `OrderService.quote` calls `orderCatalogueRepository.loadCatalogue({ pizzaProductIds, sizeIds, componentIds })`: predefined pizzas with their products, sizes, active component types and the components (chosen ones plus the default recipes) with their size configurations and allergens.
3. **Lines:** `buildOrderLines(command, catalogue, { requireDelivery: false })` builds one snapshot per item (`buildOrderItem`): pizza, size, components sorted by assembly order with `stockUnits` and `price` for the size, `unitPrice` (`itemUnitPrice`: the predefined pizza's own price for the size, ADR-0062, or else the sum of the component prices, in cents), `lineTotal` and the union of the allergens. All violations are collected into one `OrderValidationError`, mapped to `400 VALIDATION_ERROR` with `details[] = { field, type, message }`.

## Diagram

```mermaid
---
title: "UC1 - Quote Order - C4 Dynamic, Level 3 (Component)"
---
sequenceDiagram
    autonumber
    actor client as Guest / Customer<br/>[Person, via the SPA]
    box rgba(120,150,200,0.15) Back-end API [Container: Node.js, Express]
        participant route as Route (Joi & Permissions)<br/>[Component: orders.routes.js]
        participant controller as OrdersController<br/>[Component: Controller]
        participant service as OrderService<br/>[Component: Service]
        participant domain as order.domain<br/>[Component: Domain functions]
        participant catalogue as OrderCatalogueRepository<br/>[Component: Repository, MongoDB/mock]
    end
    box rgba(200,160,100,0.15) Database [Container: MongoDB]
        participant db as products, predefinedpizzas, pizza sizes, component types<br/>[Collections]
    end

    client->>route: POST /orders/quote { delivery?, items[] }
    activate route
    route->>route: requirePermission(ORDERS_CREATE) (Guest principal without token)
    route->>route: validateBody(quoteSchema) (Joi, stripUnknown)
    alt Body rejected
        route-->>client: 400 VALIDATION_ERROR (Joi details)
    else Body accepted
        route->>controller: quote(req, res, next, orderService)
        activate controller
        controller->>service: quote(command)
        activate service
        service->>catalogue: loadCatalogue({ pizzaProductIds, sizeIds, componentIds })
        activate catalogue
        catalogue->>db: find pizzas, products, sizes, component types, components (+ allergens)
        db-->>catalogue: documents
        catalogue-->>service: { pizzasByProductId, sizesById, componentsById, componentTypes }
        deactivate catalogue
        service->>domain: buildOrderLines(command, catalogue, { requireDelivery: false })
        activate domain
        domain->>domain: per item: resolvePizza, resolveSize, resolveComponents, unitPriceOf, allergensOf
        alt Any rule violated
            domain-->>service: OrderValidationError(violations)
            service-->>controller: AppError 400 VALIDATION_ERROR (details: field, type, message)
            controller-->>client: 400 VALIDATION_ERROR
        else Valid
            domain-->>service: { items, total }
            service-->>controller: { items, total, currency: "EUR", quotedAt }
            controller-->>client: 200 OK (nothing stored)
        end
        deactivate domain
        deactivate service
        deactivate controller
    end
    deactivate route
```
