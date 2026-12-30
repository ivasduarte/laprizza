# Polling for the Pending-Order Feed

- Status: proposed
- Deciders: Development Team
- Date: 2026-12-28

Technical Story: [WEB10] Viewer Integration and Session Recovery, task 637

## Context and Problem Statement

The kitchen viewer needs the pending pizzas of the back end. The feed exists since BCK12: `GET /pizza-queue` returns the whole queue, is read-only and requires `orders:queue:read`. The connection can fail, the session can expire and the tab can stay open for hours. How does the Web Application receive new pizzas, and how does it recover without duplicating pizzas or showing old data as current?

## Decision Drivers

- Repeated responses and reconnections never create a second pizza.
- Old data is never shown as the current state.
- The access token is sent in the `Authorization` header and renewed by the HTTP client.
- The MongoDB deployment is not a replica set ([ADR-0059](./0059-order-consistency-without-multi-document-transactions.md)), so it has no change streams.
- A delay of some seconds is acceptable: the AI plan, not the arrival, decides when a pizza is prepared.

## Considered Options

- Polling
- Server-Sent Events (SSE)
- WebSocket

## Decision Outcome

Chosen option: "Polling", every 10 s (`QUEUE_REFRESH_MS`), because the endpoint already returns all that is needed to recover: each response is the complete state, up to its limit. It needs no change to the back end, the proxy or the authentication.

The rules are pure functions in `frontend/src/features/orders/pending-feed.js`. Since task 643 the viewer reads the feed with them (`use-pending-feed.js`): what it shows. Since task 644 `pending-feed-sync.js` adds the backoff and the reconciliation. Since task 645 `use-feed-status.js` checks the status of the data every second.

```plantuml
@startuml
!pragma layout smetana
title WEB10 - Pending-Order Feed - C4 Component, Level 3 (Logical View)
skinparam componentStyle rectangle
skinparam shadowing false

rectangle "Web Application\n[Container: React, Vite]" as spa {
  component "**Feature Pages**\n[Component]\nPizza queue and preparation plan" as pages
  component "**3D Kitchen Viewer**\n[Component]\nWaiting pizzas and operational panel" as viewer
  component "**Pending Feed Rules**\n[Component: pending-feed.js]\nRetry, deduplication and stale data" as rules
  component "**API Client**\n[Component]\nOnly access to the back end" as client
  interface " " as iRules
  interface " " as iClient
}
component "**Back-End Application**\n[Container: Node.js, Express]" as backend
interface " " as iApi

iRules -- rules : Feed Rules
iClient -- client : API Calls
iApi -- backend : Back-End API
viewer --( iRules : view, backoff,\nreconciliation and status
viewer --( iClient
pages --( iClient
client --( iApi : GET /api/v2/pizza-queue\n[JSON/HTTPS]

legend right
  Circle: provided interface (ball)
  Half circle: required interface (socket)
endlegend
@enduml
```

### Retry and backoff

| Failure                                                                  | Next attempt (`isRetryable`, `retryDelayMs`)                                      |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| Network, timeout, 5xx, 408, 429                                          | After 2, 4, 8, 16, 32 and then 60 s, less a random part of up to half of the wait |
| Any of these with `Retry-After`                                          | Never before the time the server asks for                                         |
| 401 (the HTTP client already tried to renew the session), 403, other 4xx | None: another attempt gives the same answer                                       |

- Each attempt is a read of its own, so the wait is kept between reads and is chosen once per failure. A successful read returns to 10 s.
- "Resync", a tab that becomes visible again and a network that comes back read at once, without waiting for the next attempt.
- Nothing is read while the tab is hidden. After a refusal (401, 403, other 4xx) only "Resync" reads again.

### Deduplication

- The key of a pizza is its `workItemId`. The response replaces the previous list (`reconcileFeed`), ordered by `acceptanceSeq`.
- The feed returns at most 500 rows and does not say when it leaves others out. After a full response, a known pizza that arrived after the last row is kept and reported as `unconfirmed`. The viewer warns that the queue does not fit in one answer.
- The feed never changes the plan being played. A new pizza is only played when a new plan includes it.

### Stale data

`feedStatus` classifies the data on screen. Before the first successful read there is no data, so there is no status: the page shows "Connecting", or `offline` without network.

| Status         | Condition                                                                             |
| -------------- | ------------------------------------------------------------------------------------- |
| `live`         | The last attempt succeeded, 30 s ago or less                                          |
| `reconnecting` | The last attempt failed and is retried; the data is 30 s old or less                  |
| `stale`        | The data is more than 30 s old (three polling periods), or the failure is not retried |
| `offline`      | The browser has no network                                                            |

```plantuml
@startuml
!pragma layout smetana
title WEB10 - Status of the Pending-Order Feed (feedStatus)
hide empty description

state Online {
  state "live" as live
  state "reconnecting" as reconnecting
  state "stale" as stale

  live --> reconnecting : attempt failed, retried
  reconnecting --> live : read OK
  live --> stale : data older than 30 s,\nor failure not retried
  reconnecting --> stale : data older than 30 s,\nor failure not retried
  stale --> live : read OK
}
state "offline" as offline

[*] --> Online : first successful read,\nstatus live
Online --> offline : network lost
offline --> Online : network back,\nstatus by age of the data and last failure
@enduml
```

The diagrams are in PlantUML, unlike the rest of the documentation ([ADR-0008](./0008-migrate-architectural-documentation-from-plantuml-to-mermaid.md)), because Mermaid has no native ball-and-socket notation and they were drawn before [ADR-0076](./0076-ball-and-socket-notation-in-mermaid.md). `!pragma layout smetana` draws them without Graphviz.

### Positive Consequences

- A reconnection is a normal read: there are no lost events to recover.
- The rules are tested without a browser, timers or a server.

### Negative Consequences

- A new pizza can take about 10 s to appear, and longer after failures (up to 60 s between attempts).
- Every visible page reads the whole queue every 10 s, also when nothing changed.
- `FEED_LIMIT` repeats the limit of the back end (`MAX_QUEUE`, `order.repository.js`): both must change together.

## Pros and Cons of the Options

### Polling

- Good, because it uses the existing endpoint, permissions, session renewal and proxy.
- Bad, because of the delay and of the requests without changes.

### Server-Sent Events

- Good, because a new pizza appears at once and the browser reconnects by itself.
- Bad, because the native `EventSource` cannot send the `Authorization` header: it needs another way to authenticate, or a client over `fetch` without the automatic reconnection.
- Bad, because an open stream outlives the permission check made when it started.
- Bad, because nginx needs a route without buffering and with keep-alive messages (it closes a silent connection after 60 s).
- Bad, because without change streams the back end must publish its own events, or poll the database. A client that reconnects still needs the complete list.

### WebSocket

- Good, because it is immediate and works in both directions.
- Bad, because the feed only needs one direction.
- Bad, because it has the authentication, event and recovery costs of SSE, and also needs the `Upgrade` headers in nginx, a new dependency in the back end and its own reconnection.
