# Customer Orders and Pizza Preparation Queue - Design Diagrams (Mermaid)

BCK12 lets authenticated Customers and unauthenticated Guests quote and submit their own pizza orders, and gives the kitchen staff an authoritative pizza preparation feed. The client submission **is** the confirmation: there is no staff approval step. Every accepted order keeps an order-time snapshot (recipe, size, components with their stock units and prices, price and allergens), reserves its table delivery marker atomically and puts each of its pizzas in the preparation queue with a monotonic acceptance sequence.

Process View (SAD), Level 3, documented as C4 dynamic diagrams of the **Back-end API** container. The SPA side (WEB08) is a client of these endpoints.

## Use Cases

```mermaid
flowchart LR
    guest(["Guest<br/>[Person]"])
    customer(["Customer<br/>[Person]"])
    staff(["Restaurant Staff / Manager<br/>[Person]"])

    uc1(["UC1 - Quote Order"])
    uc2(["UC2 - Submit (Confirm) Order"])
    uc3(["UC3 - Consult Order"])
    uc4(["UC4 - List Own Orders"])
    uc5(["UC5 - List Orders (internal)"])
    uc6(["UC6 - Consult Pizza Preparation Feed"])

    guest --> uc1
    guest --> uc2
    guest --> uc3
    customer --> uc1
    customer --> uc2
    customer --> uc3
    customer --> uc4
    staff --> uc3
    staff --> uc5
    staff --> uc6

    uc2 -.->|"Includes"| uc1

    classDef person fill:#08427b,stroke:#073b6f,color:#fff
    class guest,customer,staff person
```

## Diagrams

| Use case                                                                       | Endpoint                                          | Roles (permission)                                                          | Success                        | Document                    |
| ------------------------------------------------------------------------------ | ------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------ | --------------------------- |
| [UC1 - Quote Order](./quote-order.md)                                          | `POST /orders/quote`                              | Guest, every authenticated user (`orders:create`)                           | 200 OK                         | `quote-order.md`            |
| [UC2 - Submit (Confirm) Order](./submit-order.md)                              | `POST /orders` + `Idempotency-Key`                | Guest, every authenticated user (`orders:create`)                           | 201 Created, 200 OK on a retry | `submit-order.md`           |
| [UC3 - Consult Order](./consult-orders.md#uc3---consult-order)                 | `GET /orders/{id}` (+ `X-Order-Token` for guests) | Owner, guest with the order token, staff (`orders:read:own`, `orders:read`) | 200 OK                         | `consult-orders.md`         |
| [UC4 - List Own Orders](./consult-orders.md#uc4---list-own-orders)             | `GET /orders/mine`                                | Every authenticated user                                                    | 200 OK                         | `consult-orders.md`         |
| [UC5 - List Orders (internal)](./consult-orders.md#uc5---list-orders-internal) | `GET /orders?status&marker`                       | EMPLOYEE, MANAGER (`orders:read`)                                           | 200 OK                         | `consult-orders.md`         |
| [UC6 - Consult Pizza Preparation Feed](./pizza-preparation-feed.md)            | `GET /pizza-queue?status`                         | EMPLOYEE, MANAGER (`orders:queue:read`)                                     | 200 OK                         | `pizza-preparation-feed.md` |

## Order and Pizza States

Only the transition to `CONFIRMED` and the `QUEUED` work items are produced by BCK12. The other transitions are documented here (`ORDER_TRANSITIONS`, `WORK_ITEM_TRANSITIONS` in `order.domain.js`) and implemented by BCK16-18. `deriveOrderStatus` computes the preparation state from the work items: one ready pizza never makes a multi-pizza order ready.

```mermaid
stateDiagram-v2
    direction LR
    [*] --> CONFIRMED : accepted client submission (BCK12)
    CONFIRMED --> IN_PREPARATION : first pizza IN_PROGRESS (derived)
    CONFIRMED --> CANCELLED : authorized cancellation (releases the marker)
    IN_PREPARATION --> READY : every pizza COMPLETED (derived, releases the marker)
    READY --> SERVED : explicit (outside the scheduling model)
```

```mermaid
stateDiagram-v2
    direction LR
    [*] --> QUEUED : created with the order, acceptanceSeq assigned
    QUEUED --> IN_PROGRESS : BCK16 (stock deducted once, stockDeducted = true)
    IN_PROGRESS --> COMPLETED : BCK18 (pizza-ready)
```

## Business Rules

| Rule                                                                                                                                                                                                                                 | Where                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| Only predefined or personalized pizzas; any other product is `itemNotPizza`. A personalized pizza is based on a predefined pizza.                                                                                                    | `order.domain.js` `resolvePizza`                                           |
| The pizza must be active, its product active and sellable (`pizzaUnavailable`); the size must be one of its sizes (`sizeNotAllowed`) and active (`sizeUnavailable`).                                                                 | `resolvePizza`, `resolveSize`                                              |
| Components follow the BCK10 rules (no repetitions, active pizza components, min/max per component type): `componentsInvalid`. Every component needs a Component Size Configuration price for the size: `componentSizeNotConfigured`. | `resolveComponents` (reuses `validateComponentIds` / `validateComponents`) |
| Price of a pizza = sum of the Component Size Configuration prices of its components for the size, computed in cents ([ADR-0060](../../adr/0060-pizza-price-as-the-sum-of-component-size-prices.md)). A PREDEFINED item whose pizza has its own price for the size costs that price ([ADR-0062](../../adr/0062-own-size-prices-for-predefined-pizzas.md)). | `unitPriceOf`, `itemUnitPrice`                                           |
| Allergens = union of the allergens of the components.                                                                                                                                                                                | `allergensOf`                                                              |
| Quantity 1..20 per item, at most 20 items and 50 pizzas per order.                                                                                                                                                                   | Joi (`orders.routes.js`) and `buildOrderLines`                             |
| Table delivery: marker `^M(0[1-9]\|[1-9]\d)$` (M01..M99), no trimming nor case conversion; non-table delivery has no marker.                                                                                                         | Joi and `delivery-marker.domain.js`                                        |
| Quotes and drafts never create an order, reserve a marker, enqueue a pizza or touch stock.                                                                                                                                           | `OrderService.quote`                                                       |
| Stock is not changed by BCK12. It is deducted once per pizza at `QUEUED -> IN_PROGRESS` (BCK16), protected by `stockDeducted`. Planning and animation never deduct stock.                                                            | `ORDER_TRANSITIONS` documentation                                          |

## Identifiers

| Identifier          | Format                                      | Notes                                                                                                      |
| ------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Order id / group id | MongoDB ObjectId (24 hex)                   | Immutable. Each submitted order is its own table-service group; marker reuse never merges groups.          |
| Work item id        | `{orderId}-{itemIndex + 1}-{unitIndex}`     | One per pizza (quantities expanded).                                                                       |
| `acceptanceSeq`     | Integer from the `pizzaQueue` counter       | Strictly increasing; gaps allowed when a submission fails after reserving its block.                       |
| `Idempotency-Key`   | UUID (stored lower case as `submissionKey`) | Generated by the client once per order draft and reused on every retry.                                    |
| Guest order token   | base64url HMAC-SHA256                       | Returned to guests; sent back in `X-Order-Token` ([ADR-0061](../../adr/0061-guest-order-access-token.md)). |

## API Errors

| Status    | Code                       | When                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 400       | `VALIDATION_ERROR`         | Joi (`details[].type` = Joi type, e.g. `string.pattern.base` for a bad marker) or business rules (`details[].type` in `itemNotPizza`, `pizzaUnavailable`, `sizeNotAllowed`, `sizeUnavailable`, `componentsInvalid`, `componentSizeNotConfigured`, `quantityInvalid`, `tooManyPizzas`, `itemsRequired`, `markerInvalid`, `markerNotAllowed`, `deliveryInvalid`); every item is checked and all problems are returned together. |
| 400       | `IDEMPOTENCY_KEY_REQUIRED` | `POST /orders` without a UUID `Idempotency-Key`.                                                                                                                                                                                                                                                                                                                                                                              |
| 400       | `BAD_REQUEST`              | `GET /orders/{id}` with an id that is not 24 hex.                                                                                                                                                                                                                                                                                                                                                                             |
| 401 / 403 | `TOKEN_*` / `FORBIDDEN`    | Invalid token; Guest or Customer on the staff endpoints.                                                                                                                                                                                                                                                                                                                                                                      |
| 404       | `ORDER_NOT_FOUND`          | Unknown order, or an order the caller may not read (guessed ids reveal nothing).                                                                                                                                                                                                                                                                                                                                              |
| 409       | `ORDER_MARKER_IN_USE`      | The marker is held by an unfinished order (`details[0]`: `{ field: "delivery.marker", type: "markerInUse" }`).                                                                                                                                                                                                                                                                                                                |
| 409       | `IDEMPOTENCY_KEY_REUSED`   | The key was used by another owner or for a different body.                                                                                                                                                                                                                                                                                                                                                                    |

## Code Map

| Layer          | Files                                                                                                                                                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Domain         | `src/domain/orders/order.domain.js`, `delivery-marker.domain.js`, `order-errors.js`                                                                                                                                                  |
| Application    | `src/application/orders/order.service.js`, `pizza-queue.service.js`, `order.dto.js`                                                                                                                                                  |
| Infrastructure | `src/infrastructure/orders/order.model.js`, `order.repository.js`, `delivery-marker.model.js`, `delivery-marker.repository.js`, `counter.model.js`, `counter.repository.js`, `order-catalogue.repository.js`, `guest-order-token.js` |
| API            | `src/api/orders/orders.routes.js`, `orders.controller.js`, `orders.openapi.js`                                                                                                                                                       |
| Migration      | `migrations/bck12-orders.js` (indexes, markers M01..M99, `pizzaQueue` counter)                                                                                                                                                       |
| Tests          | `test/domain/order.domain.test.js`, `test/domain/delivery-marker.domain.test.js`, `test/application/order.service.test.js`, `test/api/api.orders.test.js`, `test-flows/orders-test-flow.http`                                        |
