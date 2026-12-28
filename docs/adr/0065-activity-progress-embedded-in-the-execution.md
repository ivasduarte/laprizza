# Activity Progress Embedded in the Execution

- Status: proposed
- Deciders: Development Team
- Date: 2026-12-27

Technical Story: [BCK17] Record Activity Progress and Actual Resource Use

## Context and Problem Statement

A started pizza goes through three more events: end of the assembly, start of the cooking and end of the cooking. Each one must be stored once, in order, with its user, time and resource, and never over a newer state. [ADR-0064](./0064-preparation-execution-embedded-in-the-work-item.md) embeds the execution in the work item of the order. Where does its progress live, and how are stale and repeated events refused?

## Decision Drivers

- Of several simultaneous events for the same transition, exactly one is stored.
- Repeated events are idempotent.
- The planning reads the start and the progress of a pizza together.
- Pizzas started before BCK17 can continue.
- The saved plan, the stock, the pizza status and the order status do not change.

## Considered Options

- Current state of each activity embedded in the execution
- List of events embedded in the execution
- Own collection of events

## Decision Outcome

Chosen option: "Current state of each activity embedded in the execution". This extends ADR-0064, which stays valid.

```mermaid
classDiagram
    direction LR
    class Execution {
        id
        planVersion
        startedAt, startedBy, employeeId
        departures, reason
        request
    }
    class Assembly {
        endedAt, endedBy
        planVersion
        endRequest
    }
    class Cooking {
        ovenId, slot
        startedAt, startedBy
        endedAt, endedBy
        planVersion
        startRequest, endRequest
    }
    class Differences {
        startDelaySeconds, endDelaySeconds
        plannedDurationSeconds, actualDurationSeconds
        resources
    }
    Execution *-- "0..1" Assembly
    Execution *-- "0..1" Cooking
    Assembly *-- Differences
    Cooking *-- Differences
```

- **Write** (`order.repository.js`): one `findOneAndUpdate` per event. The filter requires the pizza `IN_PROGRESS`, the execution id and the state in the table below. Otherwise nothing matches and the result is `null`.

| Function | State required | Written |
| -------- | -------------- | ------- |
| `storeAssemblyEnd` | Assembly without end | `assembly` |
| `storeCookingStart` | Assembly ended, no cooking | `cooking` |
| `storeCookingEnd` | Cooking started, without end | `cooking.endedAt`, `endedBy`, `differences`, `endRequest` |

- **Assembly start**: it stays in `execution.startedAt`, `startedBy` and `employeeId` (BCK16) and is not copied.
- **Idempotency-Key**: the key and request hash of each event are stored in the same write (`endRequest`, `startRequest`). `findExecutionsByWorkItemIds` never returns them.
- **Differences from the plan**: stored with the plan version they were calculated with, because a replan between the assembly and the cooking changes the Active plan.
- **Existing orders**: `assembly` and `cooking` are optional and absent until their first event, so there is no migration.

### Positive Consequences

- Order of events and single storage follow from the filter, without transactions or locks.
- One read gives the planning the start and the progress of a pizza.

### Negative Consequences

- Only the current state is kept. The corrections of BCK18, which must keep old and new values, need their own record ([ADR-0072](./0072-corrections-appended-to-the-corrected-execution.md)).
- The filter cannot say why nothing was written: the caller reads the execution again to explain the refusal.
- The filter protects one pizza. The occupation of an oven slot, or of an employee, by pizzas of other orders needs its own mechanism ([ADR-0066](./0066-one-document-per-oven-slot.md), [ADR-0067](./0067-one-open-assembly-per-employee.md)).

## Pros and Cons of the Options

### Current state of each activity

- Good, because the filter checks the state directly.
- Good, because its size is fixed.
- Bad, because it keeps no history of corrections.

### List of events in the execution

- Good, because it keeps every event, corrections included.
- Bad, because every reader has to rebuild the state from the list.
- Bad, because there are only three events, each stored once.

### Own collection of events

- Good, because the order document does not grow.
- Bad, because the check of the state and the event are in two documents, without multi-document transactions ([ADR-0059](./0059-order-consistency-without-multi-document-transactions.md)).
