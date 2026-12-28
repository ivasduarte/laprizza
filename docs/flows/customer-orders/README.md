# Customer Orders and Pizza Preparation Queue - Design Diagrams (Mermaid)

BCK12 lets authenticated Customers and unauthenticated Guests quote and submit their own pizza orders, and gives the kitchen staff an authoritative pizza preparation feed. The client submission **is** the confirmation: there is no staff approval step. Every accepted order keeps an order-time snapshot (recipe, size, components with their stock units and prices, price and allergens), reserves its table delivery marker atomically and puts each of its pizzas in the preparation queue with a monotonic acceptance sequence.

Process View (SAD), Level 3, documented as C4 dynamic diagrams of the **Back-end API** container. The SPA side (WEB08) is a client of these endpoints ([UC9](./order-workspace.md)).

## Use Cases

```mermaid
flowchart LR
    guest(["Guest<br/>[Person]"])
    customer(["Customer<br/>[Person]"])
    staff(["Restaurant Staff / Manager<br/>[Person]"])
    manager(["LaPrizza Manager<br/>[Person]"])

    uc1(["UC1 - Quote Order"])
    uc2(["UC2 - Submit (Confirm) Order"])
    uc3(["UC3 - Consult Order"])
    uc4(["UC4 - List Own Orders"])
    uc5(["UC5 - List Orders (internal)"])
    uc6(["UC6 - Consult Pizza Preparation Feed"])
    uc7(["UC7 - Start a Pizza Preparation (BCK16)"])
    uc8(["UC8 - Record the Progress of a Pizza (BCK17)"])
    uc9(["UC9 - Follow an Order to Pizza Readiness (WEB08)"])
    uc10(["UC10 - Complete a Pizza (BCK18)"])
    uc11(["UC11 - Consult the Preparation History (BCK18)"])
    uc12(["UC12 - Correct a Completed Execution (BCK18)"])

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
    staff --> uc7
    staff --> uc8
    staff --> uc10
    manager --> uc11
    manager --> uc12
    guest --> uc9
    customer --> uc9
    staff --> uc9

    uc2 -.->|"Includes"| uc1

    classDef person fill:#08427b,stroke:#073b6f,color:#fff
    class guest,customer,staff,manager person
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
| [UC7 - Start a Pizza Preparation](./start-preparation.md) | `POST /pizza-queue/{workItemId}/start` + `Idempotency-Key` | EMPLOYEE, MANAGER (`preparations:start`) | 201 Created, 200 OK on a retry | `start-preparation.md` |
| [UC8 - Record the Progress of a Pizza](./record-progress.md) | `POST /pizza-queue/{workItemId}/assembly/end`, `/cooking/start`, `/cooking/end` + `Idempotency-Key`; `GET /pizza-queue/{workItemId}/execution` | EMPLOYEE, MANAGER (`preparations:progress`; the read, `orders:queue:read`) | 200 OK | `record-progress.md` |
| [UC9 - Follow an Order to Pizza Readiness](./order-workspace.md) | Pages `/order`, `/my-orders`, `/orders`, `/pizza-queue`, `/visualization3d` | As in each page | - | `order-workspace.md` |
| [UC10 - Complete a Pizza](./complete-preparation.md) | `POST /pizza-queue/{workItemId}/complete` + `Idempotency-Key` | EMPLOYEE, MANAGER (`preparations:progress`) | 200 OK | `complete-preparation.md` |
| [UC11 - Consult the Preparation History](./execution-history.md#uc11---consult-the-history) | `GET /preparation-executions`, `GET /preparation-executions/{executionId}` | MANAGER (`executions:read`) | 200 OK | `execution-history.md` |
| [UC12 - Correct a Completed Execution](./execution-history.md#uc12---correct-a-completed-execution) | `POST /preparation-executions/{executionId}/corrections` + `Idempotency-Key` | MANAGER (`executions:correct`) | 200 OK | `execution-history.md` |

## Order and Pizza States

Only the transition to `CONFIRMED` and the `QUEUED` work items are produced by BCK12. `ORDER_TRANSITIONS` and `WORK_ITEM_TRANSITIONS` (`order.domain.js`) list every permitted transition: BCK16 implements the start and BCK18 the completion. The progress (BCK17) changes neither status. `deriveOrderStatus` computes the preparation state from the work items (for the start of a pizza, through `orderStatusAfterStart`): one ready pizza never makes a multi-pizza order ready.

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

### Execution Start (BCK16)

`POST /pizza-queue/{workItemId}/start` is the only operation that starts a pizza. BCK16 records the start of the assembly, BCK17 the progress and BCK18 the completion. Sequence, states, rules, errors and tests are in [UC7 - Start a Pizza Preparation](./start-preparation.md).

### Execution Progress (BCK17)

The end of the assembly and the start and end of the cooking are recorded one at a time, each compared with the plan. One oven slot holds one pizza and one employee has one open assembly at a time. States, sequence, rules, errors and tests are in [UC8 - Record the Progress of a Pizza](./record-progress.md).

### Order and Execution Workspace (WEB08)

The pages of the Web Application follow an order from its submission to the readiness of its pizzas, and link each pizza to its plan, its execution and the 3D viewer. Pages, sequence, rules and tests are in [UC9 - Follow an Order to Pizza Readiness](./order-workspace.md).

### Completion, History and Corrections (BCK18)

A cooked pizza is completed by the staff. The last pizza makes the order `READY` and releases its marker, in one write: see [UC10 - Complete a Pizza](./complete-preparation.md). The Manager searches the history of the executions and corrects the completed ones, keeping the old values: see [UC11 and UC12](./execution-history.md).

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
| Domain         | `src/domain/orders/order.domain.js`, `delivery-marker.domain.js`, `order-errors.js`, `src/domain/preparation-execution/` (`preparation-execution`, `activity-progress`, `execution-completion`, `execution-correction`, `oven-slot`, `assembly-employee`, `reservation`) |
| Application    | `src/application/orders/order.service.js`, `pizza-queue.service.js`, `order.dto.js`, `src/application/preparation-execution/` (`preparation-execution`, `activity-progress`, `execution-history`, `oven-slot`, `assembly-employee`, `reservation`)                                                                                                                                                  |
| Infrastructure | `src/infrastructure/orders/order.model.js`, `order.repository.js`, `delivery-marker.model.js`, `delivery-marker.repository.js`, `counter.model.js`, `counter.repository.js`, `order-catalogue.repository.js`, `guest-order-token.js`, `src/infrastructure/preparation-execution/` (`oven-slot`, `assembly-employee`, `reservation`) |
| API            | `src/api/orders/orders.routes.js`, `orders.controller.js`, `orders.openapi.js`, `src/api/preparation-executions/preparation-executions.routes.js`, `preparation-executions.controller.js`, `preparation-executions.openapi.js`, `execution-history.routes.js`, `execution-history.controller.js`, `execution-history.openapi.js`                                                                                                                                                       |
| Migration      | `migrations/bck12-orders.js` (indexes, markers M01..M99, `pizzaQueue` counter), `migrations/bck16-preparation-executions.js` (index on `workItems.id`). BCK17 needs none: `ovenSlots` and `assemblyEmployees` are created on their first use. `migrations/bck18-execution-history.js` (indexes of the history; existing orders do not change)                                                                                                                                                       |
| Tests          | `test/domain/order.domain.test.js`, `test/domain/delivery-marker.domain.test.js`, `test/application/order.service.test.js`, `test/application/preparation-execution.service.test.js`, `test-integration/infrastructure/preparation-execution.integration.test.js`, `test/api/api.orders.test.js`, `test/api/api.preparation-executions.test.js`, `test-integration/infrastructure/preparation-execution-api.integration.test.js`, `test/infrastructure/order.repository.test.js`, `test-integration/infrastructure/order.repository.integration.test.js`, `test-flows/orders-test-flow.http`, `test-flows/preparation-execution-test-flow.http`. BCK17: see [its tests](./record-progress.md#tests-by-acceptance-criterion). BCK18: see [the completion](./complete-preparation.md#tests-by-acceptance-criterion) and [the history](./execution-history.md#tests-by-acceptance-criterion)                                        |
