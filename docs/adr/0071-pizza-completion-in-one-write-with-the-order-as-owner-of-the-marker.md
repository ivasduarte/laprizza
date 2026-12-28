# Pizza Completion in One Write, with the Order as Owner of the Marker

- Status: proposed
- Deciders: Development Team
- Date: 2026-12-28

Technical Story: [BCK18] Execution History and Completion

## Context and Problem Statement

A cooked pizza stays `IN_PROGRESS` ([ADR-0065](./0065-activity-progress-embedded-in-the-execution.md)). BCK18 completes it, makes its order `READY` with the last pizza and releases the delivery marker. The marker is another document, and MongoDB has no multi-document transactions here ([ADR-0059](./0059-order-consistency-without-multi-document-transactions.md)). When is a pizza completed, and how do the pizza, the order and the marker stay consistent?

## Decision Drivers

- "Controlled completion": someone confirms that the pizza is ready.
- Two last pizzas completed at the same time must leave the order `READY`.
- A marker is never released early, never released from another order and never lost.
- Pizzas already cooked in the database can be completed.

## Considered Options

- Own action, with a conditional write and the order as owner of the marker assignment
- Own action, with the order status calculated by an update pipeline
- Automatic completion when the cooking ends

## Decision Outcome

Chosen option: "Own action, with a conditional write and the order as owner of the marker assignment".

- **Action**: `POST /pizza-queue/{workItemId}/complete`, with the permission of the other steps (`preparations:progress`).
- **One write** (`storeCompletion`): pizza `COMPLETED`, `execution.completion`, order status and, with the last pizza, `deliveryMarker.releasedAt`.
- **Simultaneous completions**: `deriveOrderStatus` calculates the status from the order that was read. The filter repeats what it depends on: whether another pizza is unfinished. When that changed, nothing matches and the service reads and decides again.
- **Marker**: `releasedAt` in the order is the truth. The marker document is freed right after, only if this order still holds it.
- **Recovery**: a retry of the completion frees the marker again. `reserveMarker` also takes over a marker whose order has `releasedAt`.

```mermaid
flowchart TD
    A["complete"] --> B["Read the order and decide<br/>(completePizza)"]
    B --> C{"storeCompletion:<br/>pizza still IN_PROGRESS and<br/>other pizzas as read?"}
    C -->|"No, up to 3 attempts"| B
    C -->|Yes| D{"Last pizza?"}
    D -->|No| E["Order IN_PREPARATION<br/>marker in use"]
    D -->|Yes| F["Order READY, releasedAt set"]
    F --> G["Free the marker document"]
    G -->|"Fails or process stops"| H["Freed by a retry, or taken over<br/>by the next order that asks for it"]
```

### Positive Consequences

- The rule of the order status stays in the domain, in one function.
- No migration of data: pizzas already cooked are completed from the queue.
- The events of BCK17 do not change.

### Negative Consequences

- One more step for the staff in each pizza.
- `releasedAt` and the marker document can differ for a moment. The order decides.
- Completing a pizza makes stale the proposed and saved plans that include it as started work: their activation is refused with `execution_changed` and a new plan is needed.

## Pros and Cons of the Options

### Own action, with a conditional write

- Good, because the filter protects the rule without copying it to the database.
- Bad, because a lost race needs another read.

### Order status calculated by an update pipeline

- Good, because it never needs a second attempt.
- Bad, because `deriveOrderStatus` would exist twice, in JavaScript and in MongoDB expressions.

### Automatic completion when the cooking ends

- Good, because there is one step less.
- Bad, because nobody confirms the pizza, which is the control the story asks for.
- Bad, because it changes `endCooking` and needs a migration for the pizzas already cooked.
