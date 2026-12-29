# Stored Plan Amendment Confirmed Through the Plan Lifecycle

- Status: accepted
- Deciders: Development Team
- Date: 2026-12-27

Technical Story: [BCK15] Amend Plans and Identify Missing Work

## Context and Problem Statement

A Manager changes the availability of a resource or plans new work, sees the differences and only then replaces the Active plan. Between the preview and the confirmation the kitchen, the Active plan or the pizzas may change. The confirmation writes the kitchen configuration, two or more plans and the control document, and the MongoDB deployment has no multi-document transactions ([ADR-0059](./0059-order-consistency-without-multi-document-transactions.md)). How does the back end guarantee that what is activated is what was reviewed?

## Decision Drivers

- Nothing operational changes before an explicit confirmation.
- The confirmed plan is exactly the previewed one: the AI does not calculate again.
- Conflicting updates are refused, never overwritten.
- Author, reason, time, old and new values stay recorded.
- A retry after a failure must not record the changes twice.
- The plan rules of BCK14 must not be duplicated.

## Considered Options

- Stored amendment, confirmed through the BCK14 lifecycle
- Record the availability changes first, then generate a plan
- Preview without storage, calculated again on confirmation

## Decision Outcome

Chosen option: "Stored amendment, confirmed through the BCK14 lifecycle".

- **Preview**: the revision is calculated with a copy of the kitchen that already has the changes (`withAvailabilityChanges`) and stored as a normal `PROPOSED` plan. The amendment (`Plan Amendments`) keeps the changes with their final ids, the comparison, the Active plan and the kitchen version that were read.
- **Confirmation**: checks the Active plan and the pizzas, records the changes, then calls `savePlan` and `activatePlan` of BCK14 and marks the amendment `CONFIRMED`.
- **Kitchen version**: the changes are one conditional write on the previewed `__v`. Another change in the kitchen makes the amendment `AMENDMENT_STALE`.
- **Order of the writes**: the changes come before the activation, because BCK14 refuses a plan calculated with a kitchen different from the current one.
- **Retry**: each step recognises that it was already done: ids already in the kitchen, plan already `SAVED` or Active, amendment already `CONFIRMED` with the same key. Two unique indexes keep one amendment per Idempotency-Key.

```mermaid
sequenceDiagram
    participant A as Confirmation A
    participant B as Confirmation B
    participant K as Kitchen
    participant P as Control document (BCK14)
    participant M as Amendment
    A->>K: append changes if __v is the previewed one
    K-->>A: recorded
    B->>K: changes already there
    A->>P: activate if the Active plan is the reviewed one
    P-->>A: ACTIVE
    B->>P: activate if the Active plan is the reviewed one
    P-->>B: 409
    A->>M: PENDING to CONFIRMED
```

### Positive Consequences

- The Manager confirms the plan that was shown, with its old and new values stored as evidence.
- One place has the rules of plan activation, for amendments and for plans generated directly.
- Simultaneous confirmations end with one Active plan and the changes recorded once.

### Negative Consequences

- Recording the changes and activating the plan are separate writes. If the activation is refused, the changes stay in the kitchen and the old plan stays Active; the answer says so (`changesRecorded: true`).
- The review time is short: the revision expires 90 s after its data was read, as any plan of BCK14.
- Any change in the kitchen document makes the amendment stale, also one that does not affect the plan.
- Amendments that are never confirmed stay stored as `PENDING`.

## Pros and Cons of the Options

### Stored amendment, confirmed through the BCK14 lifecycle

- Good, because the preview, the confirmed plan and the audit record are the same data.
- Good, because the existing activation checks are reused.
- Bad, because it needs its own collection and version checks.

### Record the changes first, then generate a plan

- Good, because it only uses BCK13 and BCK14.
- Bad, because the kitchen changes before the Manager sees the consequences, and nothing links the change to the plan.

### Preview without storage, calculated again on confirmation

- Good, because there is nothing to store or expire.
- Bad, because the second calculation may give another plan than the reviewed one.
- Bad, because the old and new values seen by the Manager are not kept.
