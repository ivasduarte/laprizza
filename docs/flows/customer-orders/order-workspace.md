# UC9 - Follow an Order to Pizza Readiness (WEB08)

| Attribute | Value |
| --------- | ----- |
| C4 view | Dynamic diagram, Level 3 (Component) |
| SAD view | Process View, Level 3 |
| Containers | Web Application, Back-end API, 3D Visualization |
| Pages | `/order`, `/my-orders`, `/orders`, `/pizza-queue`, `/visualization3d?plan&pizza` |
| Allowed roles | Clients (Guest, Customer): `/order`, `/my-orders`. EMPLOYEE, MANAGER: `/orders`, `/pizza-queue`, `/visualization3d` ([Pages](#pages)) |
| Success response | Not applicable: this story adds no endpoint except `GET /orders/menu` |
| Error handling | Texts of the page for each error code ([Errors](#errors)) |
| ADRs | [ADR-0070](../../adr/0070-selected-pizza-in-the-address.md), [ADR-0061](../../adr/0061-guest-order-access-token.md), [ADR-0054](../../adr/0054-permission-driven-navigation-in-the-web-application.md) |

## Description

The Web Application follows an order from its submission by the client to the readiness of its pizzas. A client creates, quotes and submits the order. The staff see it, its pizzas in the queue and, for each pizza, the plan, the recorded execution and its place in the 3D viewer. The back end validates everything and is the only source of prices, states and times.

The start of a pizza and its progress are recorded in the pizza queue: see [UC7](./start-preparation.md) (BCK16), [UC8](./record-progress.md) (BCK17) and [UC10](./complete-preparation.md) (BCK18).

## Pages

| Page | Permission | Content | Refresh |
| ---- | ---------- | ------- | ------- |
| `/order` (`new-order-page.jsx`) | `orders:create` | Menu, pizza builder, delivery, quote and submission | - |
| `/my-orders` (`my-orders-page.jsx`) | `orders:read:own` | Own orders of the account, or the orders submitted in this browser tab by a Guest | 15 s, open order |
| `/orders` (`orders-page.jsx`) | `orders:read` | Orders by state and marker, and the detail of one with its pizzas | 10 s, open order |
| `/pizza-queue` (`pizza-queue-page.jsx`) | `orders:queue:read` | One row per pizza, by arrival, with the next step | 10 s |
| `/visualization3d` | `kitchen:read`; `orders:queue:read` for the waiting pizzas | Plan being played, with the selected pizza highlighted, and the pizzas waiting to start | 15 s, plan; 10 s, waiting pizzas |

A page or action without its permission is not shown, and the API refuses the request too.

## Boundary with the other stories

| Story | Responsibility |
| ----- | -------------- |
| BCK12 | Validation, price, marker reservation, order and queue |
| BCK16, BCK17 | Start and progress of a pizza |
| WEB11, VIS08 | Choice of the plan in the viewer and its playback |
| BCK18 | [Completion](./complete-preparation.md) of a pizza and of the order, shown as "Ready", and the [history](./execution-history.md) of the Manager |

## From the Submission to the Viewer

```mermaid
---
title: "UC9 - Follow an Order to Pizza Readiness - C4 Dynamic, Level 3 (Component)"
---
sequenceDiagram
    autonumber
    actor client as Guest / Customer<br/>[Person]
    actor staff as Restaurant Staff / Manager<br/>[Person]
    box rgba(120,150,200,0.15) Web Application [Container: React, Vite]
        participant order as NewOrderPage<br/>[Component: new-order-page.jsx]
        participant queue as PizzaQueuePage<br/>[Component: pizza-queue-page.jsx]
        participant orders as OrdersPage<br/>[Component: orders-page.jsx]
        participant tracking as PizzaTracking<br/>[Component: pizza-tracking.jsx]
        participant viewer as Visualization3dPage<br/>[Component: visualization3d-page.jsx]
    end
    participant api as Back-end API<br/>[Container: Node.js, Express]

    client->>order: Choose pizzas, delivery and marker
    order->>api: POST /orders/quote
    api-->>order: Snapshot and price
    client->>order: Submit
    order->>api: POST /orders (Idempotency-Key of the draft)
    alt Refused
        api-->>order: 400 or 409
        order-->>client: Error next to its field, draft kept
    else Accepted
        api-->>order: Order, and the token of a Guest
        order-->>client: Order id, marker, submission state and time
    end
    loop Every 10 seconds
        queue->>api: GET /pizza-queue
        api-->>queue: Pizzas by arrival
    end
    staff->>queue: Click the id of a pizza
    queue->>orders: /orders?id={orderId}&pizza={workItemId}
    orders->>api: GET /orders/{orderId}
    api-->>orders: Order and its pizzas
    orders->>tracking: order, pizza of the address
    par
        tracking->>api: GET /preparation-plans?status=ACTIVE, GET /preparation-plans/{id}
        api-->>tracking: Active plan
    and Started pizza
        tracking->>api: GET /pizza-queue/{workItemId}/execution
        api-->>tracking: Execution
    end
    tracking-->>staff: Execution id, plan version, planned and actual times, differences
    staff->>tracking: "See this pizza in the 3D kitchen"
    tracking->>viewer: /visualization3d?plan={planId}&pizza={workItemId}
    viewer-->>staff: Plan played in demonstration mode, pizza highlighted
```

## Order Draft

```mermaid
---
title: "Submission of an order"
---
flowchart TD
    draft["Draft with its own Idempotency-Key"] --> check{"Valid in the browser?"}
    check -- No --> fix["Error next to the field"]
    fix --> draft
    check -- Yes --> quoted{"Quote is of these pizzas?"}
    quoted -- No --> quote["Ask for a new quote"]
    quote --> draft
    quoted -- Yes --> send["POST /orders"]
    send --> answer{"Answer"}
    answer -- "200 / 201" --> done["Acknowledgement;<br/>new draft with a new key"]
    answer -- "ORDER_MARKER_IN_USE" --> marker["Error on the marker"]
    answer -- "Other refusal" --> refusal["Text of the error"]
    marker --> draft
    refusal --> draft
```

- The draft is only cleared after an accepted submission. A retry uses the same key, so it does not create a second order.
- The marker is free text with the rule of the API: `M01` to `M99`, uppercase, without trimming (`MARKER_PATTERN`).
- The submission is the confirmation: no page has a staff confirmation step.
- The token of a Guest order is kept in `sessionStorage`, sent in `X-Order-Token` and lost with the tab. The marker never gives access to an order.

## Pizza of an Order

`PizzaTracking` shows one pizza at a time: the one of `?pizza=`, or the only one of the order. Without a choice it asks for one. An id of another order is ignored.

| Pizza | Execution | Planned | Actual | Link to the viewer |
| ----- | --------- | ------- | ------ | ------------------ |
| Waiting, in the Active plan | "Not started" | Active plan | - | Yes |
| Waiting, not in the Active plan | "Not started" | - | - | No, with the reason |
| Started, in the Active plan | Execution id | Plan of each activity | Recorded times and resource | Yes |
| Started, not in the Active plan | Execution id | From the recorded differences | Recorded times and resource | No, with the reason |

`trackingRows` (`pizza-tracking.js`) builds the two rows, assembly and cooking:

- A started activity belongs to the plan of its start. The Active plan is only used when it has the same version.
- When that plan was replaced, the planned times come from the `differences` that BCK17 stored. An assembly still open has no differences yet, so its planned times are not shown until it ends.
- A pizza that is not planned shows "-". No value is invented.
- The delay is in whole minutes, with the texts of the pizza queue (`delayOf`).

## Operational Actions and Simulation

```mermaid
---
title: "Selected pizza in the 3D page"
---
flowchart TD
    address["/visualization3d?plan&pizza"] --> demo["Demonstration mode:<br/>replays the plan, records nothing"]
    demo --> has{"Plan on screen has the pizza?"}
    has -- Yes --> ring["Ring around the pizza, outlined bars<br/>in the timeline, note above the viewer"]
    has -- No --> note["Note: not in the plan on screen"]
    demo -- "The user chooses Operational" --> operational["Operational mode (BCK17):<br/>Active plan, row of the pizza highlighted"]
```

- Orders and the queue have an "Operational" banner; the viewer always shows its mode.
- A link never enters the operational mode: the user chooses it.
- The viewer gets only the pizza id. No page of the staff nor the viewer shows customer contacts or dietary profiles.
- The ring follows the pizza while it is in the scene. Work finished before the origin of the plan is not played, so it is not highlighted.

## Errors

| Answer | Page |
| ------ | ---- |
| `VALIDATION_ERROR` | Each problem next to its field, or in the list of errors |
| `ORDER_MARKER_IN_USE` | On the marker field |
| `IDEMPOTENCY_KEY_REUSED` | The order was already submitted with other contents: reload the page |
| `ORDER_NOT_FOUND`, invalid id | "This order does not exist or you cannot see it", with the way back |
| Active plan not read | Warning in the detail of the pizza; the execution is still shown |
| Failed refresh | The last data stays, with the error and "Try again" |
| Loading and empty lists | Spinner and text of each page (`QueryState`) |

## Element Catalogue

| Element (`frontend/src/features/`) | Responsibility |
| ---------------------------------- | -------------- |
| `orders/new-order-page.jsx`, `pizza-picker.jsx`, `pizza-builder.jsx`, `order-cart.jsx`, `order-cart-drawer.jsx`, `order-acknowledgement.jsx` | Creation, quote, submission and acknowledgement |
| `orders/order-draft.js` | Rules of the draft, without React |
| `orders/guest-order-tokens.js` | Tokens of the orders of a Guest |
| `orders/orders-page.jsx`, `my-orders-page.jsx`, `order-summary.jsx`, `order-lines.jsx`, `order-views.js` | Lists and detail of the orders |
| `orders/tracking/pizza-tracking.jsx`, `pizza-tracking.js` | Plan, execution and viewer link of a pizza |
| `orders/operational-banner.jsx` | "Operational" mark |
| `visualization3d/operational/selected-pizza-note.jsx` | Where the selected pizza is |
| `visualization3d/playback/animations/selected-pizza.js` | Ring around the pizza |

## Tests by Acceptance Criterion

| Criterion (tests of `frontend/test/`) | Tests |
| --------- | ----- |
| AC1 Creation, quote and submission; marker; draft kept; submission state and time; internal views by role | `order-draft.test.js`, `guest-order-tokens.test.js`, `customer-flow.test.js`, `registry-permissions.test.js`; back end `api.orders.test.js`, flow `orders-test-flow.http` |
| AC2 Multi-pizza orders, page states, server validation, identities of order, pizza and execution | `order-views.test.js`, `order-draft.test.js` (rejected submission), `e2e/web08-pizza-tracking.spec.js` (order with three pizzas) |
| AC3 Pizza linked to its plan, execution and viewer, without customer data | `pizza-tracking.test.js`, `e2e/web08-pizza-tracking.spec.js`; back end `api.orders.test.js` (feed without customer data) |
| AC4 Operational actions distinct from the simulation; actions not permitted are not available | `e2e/web08-pizza-tracking.spec.js`, `e2e/bck17-operational-mode.spec.js`, `e2e/bck17-queue-progress.spec.js` |

The end-to-end tests simulate the API. No end-to-end test covers the creation and submission of an order in the browser: that path is covered by the unit tests, the API tests and the flow.
