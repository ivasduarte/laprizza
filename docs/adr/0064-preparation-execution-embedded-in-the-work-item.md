# Preparation Execution Embedded in the Work Item

- Status: proposed
- Deciders: Development Team
- Date: 2026-12-26

Technical Story: [BCK16] Start of a Pizza Preparation

## Context and Problem Statement

Starting a pizza creates an execution record, moves the pizza from `QUEUED` to `IN_PROGRESS` and moves its order to `IN_PREPARATION`. Two users may start the same pizza at the same time. The three changes must be stored together or not at all, and the MongoDB deployment has no multi-document transactions ([ADR-0059](./0059-order-consistency-without-multi-document-transactions.md)). Where does the execution live?

## Decision Drivers

- At most one execution per pizza, also under simultaneous requests.
- An execution without an `IN_PROGRESS` pizza, or the reverse, must be impossible.
- Orders created before BCK16 must stay readable.
- Executions must be readable by pizza id (planning and plan activation need them).

## Considered Options

- Execution embedded in the work item of the order
- Own collection, with a partial unique index per active pizza

## Decision Outcome

Chosen option: "Execution embedded in the work item of the order", because one conditional write on one document covers the execution, the pizza and the order.

- **Write** (`startWorkItem`, `order.repository.js`): one `findOneAndUpdate` whose filter requires the order in `CONFIRMED` or `IN_PREPARATION` and the pizza in `QUEUED`. The first request changes the pizza to `IN_PROGRESS`, so the others match nothing and get `null`.
- **Idempotency-Key**: `execution.request` (`key`, `requestHash`) is stored in the same write, so a retry finds its result. The key is scoped to the pizza, so it needs no index: simultaneous retries are decided by the conditional write.
- **Stock**: `stockDeducted` is set in the same write; the deduction itself happens before it and is restored when nothing is written.
- **Order status**: `orderStatusAfterStart` applies `deriveOrderStatus` to the order with the pizza already started. For a startable order the result is always `IN_PREPARATION`, so a concurrent start of another pizza of the same order cannot make it wrong.
- **Read** (`findExecutionsByWorkItemIds`): a `Map` by pizza id. `workItemId` is not stored twice: it is the id of the work item and is added when reading.
- **Existing orders**: `execution` is optional and absent until the pizza starts, so no data is migrated. `migrations/bck16-preparation-executions.js` only creates the index on `workItems.id` used by the read.

```mermaid
sequenceDiagram
    participant A as Start A
    participant B as Start B
    participant DB as orders (MongoDB)
    A->>DB: findOneAndUpdate (pizza QUEUED)
    B->>DB: findOneAndUpdate (pizza QUEUED)
    DB-->>A: updated order (IN_PROGRESS + execution)
    DB-->>B: null (pizza no longer QUEUED)
```

### Positive Consequences

- No partial state and no compensation between the execution and the order.
- One execution per pizza follows from the document structure and the filter.

### Negative Consequences

- A pizza holds a single execution: restarting a pizza would need a history, or another decision.
- The database does not enforce that execution ids are unique; the caller must generate them. A unique index on `workItems.execution.id` is not usable: orders mixing started and waiting pizzas would share the `null` key.
- The stock is in other documents, so its deduction is outside this write and needs compensation. A crash between the two leaves units deducted for a pizza still `QUEUED`.
- The same Idempotency-Key used for two different pizzas is not refused: it starts both.

## Pros and Cons of the Options

### Execution embedded in the work item

- Good, because the write is atomic without transactions.
- Good, because it follows ADR-0059 (work items embedded in the order).
- Bad, because the order document grows (bounded: at most 50 pizzas per order).

### Own collection with a partial unique index

- Good, because the unique index alone prevents two active executions, and a pizza may have several over time.
- Good, because executions can be queried without reading orders.
- Bad, because the execution and the order are two writes: a failure between them leaves partial state and needs compensation.
