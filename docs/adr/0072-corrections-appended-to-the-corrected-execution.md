# Corrections Appended to the Corrected Execution

- Status: proposed
- Deciders: Development Team
- Date: 2026-12-28

Technical Story: [BCK18] Execution History and Completion

## Context and Problem Statement

A completed execution is read-only, except for authorized corrections with a reason that keep the old and new values. The execution only keeps the current state of each activity ([ADR-0065](./0065-activity-progress-embedded-in-the-execution.md)). Where are the corrections stored, and how is a correction over outdated values refused?

## Decision Drivers

- The new value and its audit record are never stored one without the other.
- The planning, the history and the pages read the current value without rebuilding it.
- Two Managers never overwrite each other without noticing.
- A correction never changes the state of the pizza, of the order or of the marker.

## Considered Options

- List of corrections inside the execution, next to the current values
- Own collection of corrections
- Events only, with the current value calculated from them

## Decision Outcome

Chosen option: "List of corrections inside the execution, next to the current values".

- **Record** (`execution.corrections`): `correctedAt`, `correctedBy`, `reason` and one `{ field, from, to }` per changed field. It is only appended.
- **Write** (`storeCorrection`): the new values and the record, in one conditional write on a `COMPLETED` pizza.
- **Revision**: the number of corrections. The request sends the one on screen; another one is `409 EXECUTION_CHANGED`.
- **Correctable**: employee, oven, slot and the four times of the activities. Never the ids, the plan versions, the users, the completion or the departures declared at the start.
- **Checks**: submission, assembly, cooking and completion in order, and resources of the kitchen of the plan. The rules of BCK17 (`endAssembly`, `endCooking`) calculate the differences again, with the plan version of each activity.

### Positive Consequences

- One atomic write; no transactions.
- Every reader keeps reading the current value from the same place.

### Negative Consequences

- The order document grows with each correction. Corrections are rare and small.
- A corrected time may overlap other work of the same employee or slot, because the filter protects one pizza. The planning accepts overlapping real work ([contract 2.1](../flows/ai-preparation-scheduling/schedule-contract.md#21-execution-of-a-started-pizza)).
- Correcting a pizza of an order that is still open makes stale the plans that include it, as a completion does.

## Pros and Cons of the Options

### List inside the execution

- Good, because value and record are in one document.
- Bad, because there is no direct query over all the corrections.

### Own collection

- Good, because the corrections can be searched on their own.
- Bad, because the value and its record are two writes without a transaction.

### Events only

- Good, because nothing is ever overwritten.
- Bad, because every reader has to rebuild the current value, and BCK17 already stores it.
