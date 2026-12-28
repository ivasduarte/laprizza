# One Document per Oven Slot

- Status: proposed
- Deciders: Development Team
- Date: 2026-12-27

Technical Story: [BCK17] Record Activity Progress and Actual Resource Use

## Context and Problem Statement

An oven slot holds one pizza at a time. The cooking is stored in the order of each pizza ([ADR-0065](./0065-activity-progress-embedded-in-the-execution.md)), so two pizzas of different orders are in different documents and no conditional write covers both. There are no multi-document transactions ([ADR-0059](./0059-order-consistency-without-multi-document-transactions.md)). How is a slot kept exclusive under simultaneous requests?

## Decision Drivers

- Of several simultaneous cooking starts in one slot, exactly one succeeds.
- A crash must not block a slot forever.
- Freeing a slot never affects the pizza that uses it next.

## Considered Options

- One document per slot, reserved with a conditional update
- Query the open cookings before storing a new one
- Unique index on the open cookings of the orders

## Decision Outcome

Chosen option: "One document per slot, reserved with a conditional update", the solution already used for the delivery markers (ADR-0059).

- **Code**: `oven-slot.service.js` and `oven-slot.repository.js`. The steps below are in `reservation.service.js` and `reservation.repository.js`, shared with the assembly employees ([ADR-0067](./0067-one-open-assembly-per-employee.md)).
- **Document** (`ovenSlots`): the id is kitchen configuration, oven and slot; `active` is `{ reservationId, executionId, workItemId, reservedAt }` or `null`. It is created on the first use, so there is no migration.
- **Reserve**: one `findOneAndUpdate` with upsert and the filter `active == null`. A slot in use makes the upsert fail with E11000, which becomes `409 OVEN_SLOT_OCCUPIED`.
- **Cancel** (the cooking was not stored): frees the slot only if that `reservationId` holds it. Each attempt has its own id, so a failed attempt never frees the slot of another request for the same pizza.
- **Same pizza** (`activity-progress.service.js`): when a simultaneous request of the same pizza holds the slot, the service waits up to 500 ms for its cooking and answers from it, as a retry or as a refusal.
- **Failed write**: the service reads the execution again. It cancels only when the cooking is surely not stored; if that cannot be checked, the reservation stays and is recovered.
- **Release** (the cooking ended): frees the slot only if that execution holds it, so repeating it is harmless.
- **Recovery** (`isSlotReservationAbandoned`): when a slot is in use, the execution of its holder decides.

```mermaid
flowchart TD
    A["Slot in use"] --> B{"Does the holder have<br/>a cooking in this slot?"}
    B -->|"Yes, open"| R["409 OVEN_SLOT_OCCUPIED"]
    B -->|"Yes, ended"| T["Take over"]
    B -->|No| C{"Reserved more than<br/>60 s ago?"}
    C -->|No| R
    C -->|Yes| T
    T --> D{"Still the inspected<br/>reservation?"}
    D -->|Yes| S["Slot reserved"]
    D -->|No| R
```

### Positive Consequences

- The database decides between simultaneous requests, without locks or transactions.
- No background job: a slot left behind is recovered when another pizza needs it.

### Negative Consequences

- A crash between the reservation and the cooking blocks the slot for up to 60 s.
- A process that stops for more than 60 s between the reservation and the write of the cooking, and then continues, can store a cooking in a slot that another pizza has taken over.
- The occupation is in two places, the slot and the execution. The execution is the truth; the slot only protects it.

## Pros and Cons of the Options

### One document per slot

- Good, because it repeats a pattern that the team already uses and tests.
- Bad, because it needs a rule for abandoned reservations.

### Query the open cookings first

- Good, because there is no extra state.
- Bad, because two simultaneous requests can both find the slot free.

### Unique index on the open cookings

- Good, because the database would enforce the rule.
- Bad, because the cookings are inside an array of the order, and the rule only applies to open ones: a partial index selects whole orders, not single pizzas, so ended cookings would also block the slot.
