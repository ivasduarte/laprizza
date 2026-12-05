# Order Consistency without Multi-Document Transactions

- Status: accepted
- Deciders: Development Team
- Date: 2026-12-05

Technical Story: [BCK12] Customer Orders and Pizza Preparation Queue

## Context and Problem Statement

BCK12 requires that an accepted client submission records the order, reserves its table delivery marker atomically (also against simultaneous submissions), and puts every pizza in the preparation queue exactly once; retries must not duplicate the order, reserve a second marker or reset the confirmation time. These steps touch several documents. The team's MongoDB runs as a single Docker container without a replica set, and its configuration cannot be changed, so multi-document transactions are not available.

## Decision Drivers

- No duplicated orders, markers or queue entries under retries and concurrency.
- Must work on a standalone MongoDB (no `withTransaction`).
- BCK16-18 must update a pizza and the derived order state consistently.

## Considered Options

- Multi-document transactions (requires a replica set)
- Separate collections for orders, work items and marker assignments, with compensation
- Single-document atomic steps: work items embedded in the order, one document per marker, an atomic counter, idempotency key and compensation

## Decision Outcome

Chosen option: "Single-document atomic steps", because every critical write is atomic on its own document and the remaining multi-step sequence is idempotent and compensated.

- **Idempotency:** the client sends an `Idempotency-Key` (UUID) per order draft; it is stored as `submissionKey` with a unique index. A retry with the same key, owner and request hash returns the stored order (200, same `confirmedAt`); a different owner or body is `409 IDEMPOTENCY_KEY_REUSED`.
- **Marker:** one `deliveryMarkers` document per code M01..M99. Reservation is one `findOneAndUpdate` with upsert, filter `active == null OR active.submissionKey == key`, and an update pipeline that keeps an existing reservation of the same submission, so retries reuse the same order id. A held marker makes the upsert fail with E11000 → `409 ORDER_MARKER_IN_USE`. A reservation older than 60 s whose order does not exist is treated as abandoned and taken over with a conditional update.
- **Queue:** `acceptanceSeq` values come from `$inc` on the `pizzaQueue` counter (a block per order). Work items are embedded in the order and inserted with it in one write; the feed is a read-only aggregation, so polling cannot enqueue a pizza.
- **Compensation:** if the order insert fails for any reason other than a concurrent retry (E11000 on `submissionKey`), the marker is released only if this order holds it.
- **History:** the order keeps `deliveryMarker: { code, assignedAt, releasedAt }`; the marker document only holds the current assignment.

### Positive Consequences

- Correct without a replica set; the same code also works on a replica set.
- An order, its items and its queue entries can never be partially stored.
- BCK16-18 update a work item and the order status with one `updateOne` (array filters).

### Negative Consequences

- The order document grows with its work items (bounded: at most 50 pizzas per order).
- A crash between the reservation and the insert keeps a marker blocked for up to 60 s (until taken over or retried).
- Failed submissions leave gaps in `acceptanceSeq` (monotonic, not contiguous).

## Pros and Cons of the Options

### Multi-document transactions

- Good, because it is the simplest code.
- Bad, because the available MongoDB is not a replica set.

### Separate collections with compensation

- Good, because the queue can be queried directly.
- Bad, because the order and its work items could be partially stored, and polling would need extra duplicate protection.

### Single-document atomic steps

- Good, because each step is atomic and retries converge on one order.
- Bad, because it needs an idempotency key from the client and an abandoned-reservation rule.
