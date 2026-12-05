# Guest Order Access Token

- Status: accepted
- Deciders: Development Team
- Date: 2026-12-05

Technical Story: [BCK12] Customer Orders and Pizza Preparation Queue, [AA08] Operational Permission Matrix and Enforcement

## Context and Problem Statement

AA08 lets unauthenticated Guests submit orders and requires that guest acknowledgements and any later guest access be bound to the originating session or to a protected order-specific token. The delivery marker must never work as an access credential, and guessed order ids must reveal nothing.

## Decision Drivers

- Guests have no account nor server session.
- A retry of the same submission must return the same acknowledgement, token included.
- No secret should be stored in clear with the order.

## Considered Options

- Server-side guest session cookie
- Random token stored hashed with the order
- HMAC token derived from the order id and the submission key

## Decision Outcome

Chosen option: "HMAC token derived from the order id and the submission key".

- `guestToken = base64url(HMAC-SHA256(ORDER_TOKEN_SECRET, "laprizza-order:" + orderId + ":" + submissionKey))`; the secret defaults to `JWT_SECRET`.
- It is returned only for guest orders, on the submission and on its retries.
- `GET /orders/{id}` accepts it in `X-Order-Token` and compares in constant time. Any caller who is not the owner, the token holder or the staff gets `404 ORDER_NOT_FOUND`, the same answer as an unknown id.

### Positive Consequences

- Nothing to store; retries recompute the same token.
- The marker code and the order id alone never give access.

### Negative Consequences

- Changing the secret invalidates every guest token.
- Whoever knows the `Idempotency-Key` of a guest submission can obtain its token by retrying; the key is a client-generated UUID sent only over HTTPS.

## Pros and Cons of the Options

### Guest session cookie

- Good, because the browser sends it automatically.
- Bad, because it needs server-side guest sessions and is lost when the browser data is cleared.

### Random token stored hashed

- Good, because it is independent of other values.
- Bad, because a retry cannot return the token again (only its hash is stored).

### HMAC token

- Good, because it is stateless and stable for retries.
- Bad, because its security depends on keeping the server secret.
