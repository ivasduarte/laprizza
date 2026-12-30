# UC2 to UC4 - Amend a Preparation Plan (BCK15)

| Attribute | Value |
| --------- | ----- |
| C4 view | Dynamic diagram, Level 3 (Component) |
| SAD view | Process View, Level 3 |
| Containers | Back-end API, Database, AI Scheduling Module |
| Endpoints | `POST /preparation-plans/amendments` and `POST /preparation-plans/amendments/{amendmentId}/confirm`, both + `Idempotency-Key`; `GET /preparation-plans/amendments?status`, `GET /preparation-plans/amendments/{amendmentId}` |
| Allowed roles | MANAGER: `plans:generate` to preview, `plans:activate` to confirm. EMPLOYEE, MANAGER: `plans:read` to consult. Guests 401, other roles 403 |
| Success response | Preview: 201 Created, or 200 OK with the same amendment on a retry. Confirmation: 200 OK, also on a retry |
| Error handling | 400, 401, 403, 404, 409, 422, 503, 504 ([Errors](#errors)) |
| ADRs | [ADR-0069](../../adr/0069-stored-plan-amendment-confirmed-through-the-plan-lifecycle.md), [ADR-0059](../../adr/0059-order-consistency-without-multi-document-transactions.md) |

## Description

A Manager asks for a revised plan, with or without availability changes. The back end calculates it with the kitchen as it would be with those changes, stores the preview and returns the old and new values. Only a second request, the confirmation, records the changes and replaces the Active plan.

| Request (preview) | Rule |
| ----------------- | ---- |
| `Idempotency-Key` (header) | Required UUID. |
| `expectedActivePlanId` | Required, `null` when there is no Active plan: the plan the Manager is looking at. |
| `reason` | Required, at most 500 characters. |
| `horizonSeconds` | Optional, 60 to 14400 (default 1800). |
| `algorithm` | Optional: `baseline` (default), `exhaustive` with `timeLimitSeconds` from 1 to 30, `constructive`, or `insertion-local-search` and `best-of-both` with the same `timeLimitSeconds` and `maxEvaluations` from 1 to 1000000. |
| `availabilityChanges` | Optional, at most 20. Empty: the plan is only calculated again. |
| Any other field | 400 `VALIDATION_ERROR`. |

Each availability change has `resourceId`, `available`, an optional `effectiveCapacity` and `reason`, and one time: `effectiveAt` (from then on) or `startAt` with `endAt` (blocking interval, which must end in the future). The rules are the ones of BCK13.

The body of the confirmation has only `expectedActivePlanId`.

## States

```mermaid
---
title: "States of an amendment and of its revised plan"
---
stateDiagram-v2
    state "Amendment" as amendment {
        direction LR
        [*] --> PENDING : preview stored
        PENDING --> CONFIRMED : confirmation (once)
        CONFIRMED --> [*]
    }
    state "Revised plan (BCK14)" as plan {
        direction LR
        [*] --> PROPOSED : preview
        PROPOSED --> SAVED : confirmation
        SAVED --> ACTIVE : confirmation
        ACTIVE --> SUPERSEDED : a later plan is activated
    }
```

An amendment that is never confirmed stays `PENDING`. It is not deleted; `confirmable` becomes `false` when its plan expires.

## Preview

```mermaid
---
title: "UC2 - Preview a Plan Amendment - C4 Dynamic, Level 3 (Component)"
---
sequenceDiagram
    autonumber
    actor manager as Manager<br/>[Person]
    box rgba(120,150,200,0.15) Back-end API [Container: Node.js, Express]
        participant route as Route (Joi & Permissions)<br/>[Component: plan-amendments.routes.js]
        participant service as PlanAmendmentService<br/>[Component: Service]
        participant domain as PlanAmendmentDomain<br/>[Component: Domain]
        participant generation as PlanGenerationService<br/>[Component: Service, BCK14]
        participant repos as Plan, control, order and kitchen readers<br/>[Component: Repositories]
        participant amendments as PlanAmendmentRepository<br/>[Component: Repository]
    end
    participant ai as AI Scheduling Module<br/>[Container: SWI-Prolog]

    manager->>route: POST /preparation-plans/amendments
    activate route
    route->>route: requirePermission(PLANS_GENERATE), Idempotency-Key and body
    route->>service: createAmendment({ expectedActivePlanId, reason, horizonSeconds, algorithm, availabilityChanges, userId, idempotencyKey })
    activate service
    service->>amendments: findAmendmentByRequest(key)
    amendments-->>service: amendment or null
    alt The key was already used
        service-->>route: same amendment (200) or 409 IDEMPOTENCY_KEY_REUSED
    else New preview
        service->>repos: findControl(), active kitchen
        repos-->>service: activePlanId, kitchen
        alt Another Active plan or no active kitchen
            service-->>route: 409, nothing calculated
        else Invalid availability change
            service-->>route: 400 VALIDATION_ERROR, nothing calculated
        else Valid
            service->>repos: Active plan, state of its pizzas, executions of the started ones
            repos-->>service: current work
            service->>domain: findStartedWorkOnChangedResources(...)
            domain-->>service: in-progress activities on the changed resources
            service->>domain: withAvailabilityChanges(kitchen, changes)
            domain-->>service: kitchen as it would be
            service->>generation: generateRevision(kitchen, algorithm, horizon)
            generation->>ai: POST /service/schedule { request, snapshot }
            ai-->>generation: plan or error
            generation-->>service: revised plan, stored as PROPOSED
            service->>domain: comparePlans, compareAvailability, plansToSupersede
            domain-->>service: old and new values, plans that would be superseded, warnings
            service->>amendments: createAmendment (PENDING)
            amendments-->>service: amendment
            service-->>route: 201
        end
    end
    deactivate service
    route-->>manager: amendment or error
    deactivate route
```

The preview returns:

| Field | Content |
| ----- | ------- |
| `comparison.pizzas` | Per pizza: `status`, `change` and its previous and revised allocation (employee, oven, slot, start and end). |
| `comparison.tables` | Per order: waiting and readiness gap, previous and revised. |
| `comparison.objective` | Both totals and the end of the plan, previous and revised. |
| `comparison.availability` | Per change: state of the resource before and after it. |
| `comparison.summary` | Number of pizzas per `change`. |
| `supersedesAtPreview`, `wouldSupersede` | Plans that the confirmation supersedes: as they were at the preview, and as they are now. |
| `warnings` | See below. |
| `confirmable` | Whether the revision can still be confirmed. |

Times are absolute, because the two plans have different origins.

| `change` | Meaning |
| -------- | ------- |
| `ADDED` | Only in the revision. |
| `CHANGED`, `UNCHANGED` | In both plans, with or without a different allocation. |
| `KEPT` | Completed pizza of the Active plan that is not planned again. |
| `REMOVED` | Unfinished pizza of the Active plan that the revision does not have. It also gives a warning, and BCK14 refuses to activate a plan that loses unfinished pizzas. |

| Warning | Meaning |
| ------- | ------- |
| `started_work_on_changed_resource` | A changed resource has work in progress. The work continues there; the Manager decides on the spot. |
| `started_work_not_in_revision` | A started pizza is not in the revision. |
| `unfinished_work_not_in_revision` | A waiting pizza is not in the revision. |

## Confirmation

```mermaid
---
title: "UC3 - Confirm a Plan Amendment - C4 Dynamic, Level 3 (Component)"
---
sequenceDiagram
    autonumber
    actor manager as Manager<br/>[Person]
    box rgba(120,150,200,0.15) Back-end API [Container: Node.js, Express]
        participant route as Route (Joi & Permissions)<br/>[Component: plan-amendments.routes.js]
        participant service as PlanAmendmentService<br/>[Component: Service]
        participant repos as Plan, control and order readers<br/>[Component: Repositories]
        participant kitchen as KitchenConfigurationRepository<br/>[Component: Repository]
        participant lifecycle as PreparationPlanService<br/>[Component: Service, BCK14]
        participant amendments as PlanAmendmentRepository<br/>[Component: Repository]
    end

    manager->>route: POST /preparation-plans/amendments/{amendmentId}/confirm { expectedActivePlanId }
    activate route
    route->>route: requirePermission(PLANS_ACTIVATE), id, Idempotency-Key and body
    route->>service: confirmAmendment({ amendmentId, expectedActivePlanId, userId, idempotencyKey })
    activate service
    service->>amendments: findAmendmentById(amendmentId)
    amendments-->>service: amendment or null (404)
    service->>repos: Active plan, revised plan and state of its pizzas
    repos-->>service: current data
    service->>service: checks (see Decision)
    alt Refused
        service-->>route: 409 / 422, nothing changed
    else Accepted
        opt It has availability changes, not recorded yet
            service->>kitchen: appendAvailabilityOverrides(id, previewed version, changes)
            kitchen-->>service: kitchen, or null when its version changed (409 AMENDMENT_STALE)
            service->>amendments: markChangesRecorded
        end
        opt The revision is still PROPOSED
            service->>lifecycle: savePlan(revision)
            lifecycle-->>service: SAVED
        end
        service->>lifecycle: activatePlan(revision, expectedActivePlanId, reason)
        lifecycle->>lifecycle: BCK14 checks: kitchen, pizzas, executions
        lifecycle-->>service: ACTIVE, or a refusal (changesRecorded: true)
        service->>amendments: markConfirmed (only if PENDING)
        amendments-->>service: CONFIRMED, with user, time and superseded plans
        service-->>route: amendment
    end
    deactivate service
    route-->>manager: 200 or error
    deactivate route
```

## Decision

```mermaid
flowchart TD
    A["amendmentId, expectedActivePlanId, userId, Idempotency-Key"] --> B{"Already CONFIRMED?"}
    B -->|"Yes, same key, user and request"| R["Same amendment"]
    B -->|"Yes, same key, other user or request"| K["409 IDEMPOTENCY_KEY_REUSED"]
    B -->|"Yes, another key"| L["409 AMENDMENT_ALREADY_CONFIRMED"]
    B -->|No| C{"Active plan is the reviewed one?"}
    C -->|No| D["409 ACTIVE_PLAN_CHANGED"]
    C -->|"The revision is already Active<br/>(an earlier attempt stopped)"| H
    C -->|Yes| E{"Revision exists, feasible<br/>and not expired?"}
    E -->|No| F["409 AMENDMENT_STALE, STALE_PLAN or<br/>INVALID_PLAN_TRANSITION, 422 PLAN_INFEASIBLE"]
    E -->|Yes| G{"Its waiting pizzas<br/>are still waiting?"}
    G -->|No| S["409 AMENDMENT_STALE<br/>(pizzas_not_waiting)"]
    G -->|Yes| I{"Kitchen is the<br/>previewed version?"}
    I -->|No| T["409 AMENDMENT_STALE<br/>(kitchen_changed)"]
    I -->|Yes| H["Record the changes, save, activate, mark CONFIRMED<br/>(steps already done are skipped)"]
```

## Consultation

`GET /preparation-plans/amendments` returns the 100 most recent amendments, optionally by `status` (`PENDING`, `CONFIRMED`), without `comparison`. `GET /preparation-plans/amendments/{amendmentId}` returns one amendment with its old and new values. For a `PENDING` one, `confirmable`, `revisionPlan` and `wouldSupersede` are calculated at the moment of the request.

## Rules

- **Only unstarted activities change.** Started and completed work enters the revision as fixed work ([contract 2.1](../ai-preparation-scheduling/schedule-contract.md#21-execution-of-a-started-pizza)).
- **Real work in progress.** The warning uses the execution (BCK16, BCK17): the open activity, on its real resource and with its real start. An activity that has ended, or has not started, does not count. Without execution data, both planned activities count.
- **Version checks.** The confirmation compares the Active plan, the version (`__v`) of the kitchen and the state of the pizzas. A pizza that starts after these checks is still caught by the activation checks of BCK14.
- **Time to review.** The revision expires at its `planOrigin`: 90 s after its data was read (30 s of calculation and 60 s of review). Later the answer is 409 `STALE_PLAN` and a new preview is needed.
- **The changes are recorded once.** Each one has its final id since the preview, so a retry finds it already in the kitchen.
- **After the changes are recorded** a refusal of the activation has `details.changesRecorded: true`: the kitchen keeps the changes, the old plan stays Active and the Manager creates a new amendment.
- **Audit.** The amendment keeps the author, reason and time of the request, the old and new values, who confirmed it, when, and the plans really superseded. Keys and request hashes are never returned.
- The confirmed `reason` becomes the activation reason of the plan.

## Errors

| Status | Code |
| ------ | ---- |
| 400 | `VALIDATION_ERROR`, `IDEMPOTENCY_KEY_REQUIRED`, invalid `amendmentId` |
| 401 / 403 | No valid session / without the permission |
| 404 | `AMENDMENT_NOT_FOUND` |
| 409, preview | `ACTIVE_PLAN_CHANGED`, `KITCHEN_CONFIGURATION_NOT_ACTIVE`, `NO_PENDING_PIZZAS`, `NO_PLANNABLE_PIZZAS`, `IDEMPOTENCY_KEY_REUSED`, `IDEMPOTENCY_KEY_IN_PROGRESS` |
| 409, confirmation | `ACTIVE_PLAN_CHANGED`, `AMENDMENT_ALREADY_CONFIRMED`, `AMENDMENT_STALE` (`details.reason`: `kitchen_changed`, `pizzas_not_waiting`, `revision_missing`), `STALE_PLAN`, `INVALID_PLAN_TRANSITION`, `PLAN_ALLOCATION_CONFLICT`, `IDEMPOTENCY_KEY_REUSED` |
| 422 | Preview: `AI_INVALID_DATA`, `AI_SEARCH_BUDGET_EXHAUSTED`. Confirmation: `PLAN_INFEASIBLE` |
| 503 / 504 | Preview: `AI_SERVICE_UNAVAILABLE` / `AI_SERVICE_TIMEOUT` |

## Stored Amendment

Collection `Plan Amendments`. What was previewed is immutable; only the confirmation fields change.

| Field | Content |
| ----- | ------- |
| `status` | `PENDING` or `CONFIRMED`. |
| `reason`, `requestedBy`, `createdAt`, `correlationId` | Who asked, why and when. |
| `baseActivePlanId` | Active plan the amendment was calculated against, or `null`. |
| `kitchenConfigurationId`, `kitchenVersion` | Kitchen and version that were read. |
| `horizonSeconds`, `algorithm` | Parameters of the calculation. |
| `availabilityChanges` | BCK13 entries with their final ids. |
| `revisionPlanId` | The revised plan. |
| `comparison`, `supersedesAtPreview`, `warnings` | What the Manager saw. |
| `changesRecordedAt` | When the changes entered the kitchen, or `null`. |
| `confirmedAt`, `confirmedBy`, `supersededPlanIds` | The confirmation. |
| `creationRequest`, `confirmationRequest` | `{ key, userId, requestHash }` of each Idempotency-Key, with a unique index. Never returned. |

## Tests by Acceptance Criterion

| Criterion | Tests |
| --------- | ----- |
| AC1 Missing plans listed; regeneration for a horizon, with the plans it would supersede | [UC1](./identify-missing-work.md#tests-by-acceptance-criterion); `plan-amendment.service.test.js` (regeneration without changes), `plan-amendment.domain.test.js` (superseded plans), flow 4.1 and 4.4 |
| AC2 Changes for unstarted activities only, recalculated by the AI before the confirmation | `plan-amendment.domain.test.js` (work in progress, kitchen with the changes), `plan-amendment.service.test.js` (work in progress, invalid changes), `plan-amendment.activation.test.js`, flow 3.3, 3.4 and 4.1 |
| AC3 Differences previewed and confirmed explicitly; author, reason, time, old and new values recorded | `plan-amendment.domain.test.js` (comparison), `plan-amendment.service.test.js` (preview, confirmation), `plan-amendment.repository.test.js`, flow 4.1 to 4.7, 5.3 and 5.7 |
| AC4 Conflicting updates rejected; completed work not rewritten and work in progress not restarted | `plan-amendment.service.test.js` (Active plan, kitchen, pizza started since the preview, completed work), `plan-amendment.domain.test.js` (completed work), `plan-amendment-integration.test.js` (kitchen changed, simultaneous confirmations), flow 3.5, 5.2, 5.5 and 6.3 |

`api.plan-amendments.test.js` covers the routes and permissions, and `plan-amendments.openapi.test.js` the contract.

The flow is `test-flows/plan-amendments-test-flow.http`. It creates its own order and its own kitchen, which stays active at the end, and replaces the Active plan: agree with the team before running it on the shared database.
