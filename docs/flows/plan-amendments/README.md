# Plan Amendments and Missing Work - Design Diagrams (Mermaid)

BCK15 shows the pending pizzas that the Active plan does not allocate, and lets a Manager adjust the plan in two steps: a **preview**, calculated by the AI service with the requested availability changes, and an **explicit confirmation**. Nothing changes in the kitchen, the orders or the Active plan before the confirmation. Completed and in-progress work is never moved or restarted.

Process View (SAD), Level 3, documented as C4 dynamic diagrams of the **Back-end API** container.

## Use Cases

```mermaid
flowchart LR
    staff(["Restaurant Staff<br/>[Person]"])
    manager(["LaPrizza Manager<br/>[Person]"])
    ai(["AI Scheduling Module<br/>[Container]"])

    uc1(["UC1 - Identify Missing Work"])
    uc2(["UC2 - Preview a Plan Amendment"])
    uc3(["UC3 - Confirm a Plan Amendment"])
    uc4(["UC4 - Consult Plan Amendments"])

    staff --> uc1
    staff --> uc4
    manager --> uc1
    manager --> uc2
    manager --> uc3
    manager --> uc4
    uc2 -->|"Calculates the revision"| ai

    classDef person fill:#08427b,stroke:#073b6f,color:#fff
    classDef container fill:#438dd5,stroke:#3c7fc0,color:#fff
    class staff,manager person
    class ai container
```

## Diagrams

| Use case | Endpoint | Roles (permission) | Success | Document |
| -------- | -------- | ------------------ | ------- | -------- |
| [UC1 - Identify Missing Work](./identify-missing-work.md) | `GET /preparation-plans/missing-work` | EMPLOYEE, MANAGER (`plans:read`) | 200 OK | `identify-missing-work.md` |
| [UC2 - Preview a Plan Amendment](./amend-plan.md#preview) | `POST /preparation-plans/amendments` + `Idempotency-Key` | MANAGER (`plans:generate`) | 201 Created, 200 OK on a retry | `amend-plan.md` |
| [UC3 - Confirm a Plan Amendment](./amend-plan.md#confirmation) | `POST /preparation-plans/amendments/{amendmentId}/confirm` + `Idempotency-Key` | MANAGER (`plans:activate`) | 200 OK, also on a retry | `amend-plan.md` |
| [UC4 - Consult Plan Amendments](./amend-plan.md#consultation) | `GET /preparation-plans/amendments?status`, `GET /preparation-plans/amendments/{amendmentId}` | EMPLOYEE, MANAGER (`plans:read`) | 200 OK | `amend-plan.md` |

All paths are under `/api/v2`; `/api/v1` is a deprecated alias. The router is mounted before the one of BCK14, so `/missing-work` and `/amendments` are never read as a plan id.

## Boundary with the other stories

| Story | Responsibility |
| ----- | -------------- |
| BCK13 | Availability changes recorded directly in the kitchen configuration, and their validation rules |
| BCK14 | Generation, saving and activation of plans, with their checks. BCK15 reuses them |
| **BCK15** | Missing work, preview with old and new values, confirmation |
| AI08 | Calculation around the work already started. A direct BCK13 change also proposes a revised plan by itself |
| WEB09 | Pages to preview and confirm an amendment. Not implemented: the Web Application only reads the missing work ([WEB11](../planning-viewer-integration/README.md)) |

## Code Map

| Layer | Files (`backend/`) |
| ----- | ------------------ |
| Domain | `src/domain/plan-amendment/plan-amendment.domain.js` |
| Application | `src/application/plan-amendment/plan-amendment.service.js`, `missing-work.service.js` |
| Infrastructure | `src/infrastructure/plan-amendment/plan-amendment.model.js`, `plan-amendment.repository.js`; `appendAvailabilityOverrides` in `src/infrastructure/kitchen-configuration/kitchen-configuration.repository.js` |
| API | `src/api/plan-amendments/plan-amendments.routes.js`, `plan-amendments.controller.js`, `plan-amendments.openapi.js` |
| Migration | `migrations/bck15-plan-amendments.js` (three indexes; the collection is new, so no data changes) |
| Flow | `test-flows/plan-amendments-test-flow.http` |

## Related ADRs

| ADR | Decision |
| --- | -------- |
| [ADR-0069](../../adr/0069-stored-plan-amendment-confirmed-through-the-plan-lifecycle.md) | The preview is stored and confirmed through the plan lifecycle of BCK14 |
| [ADR-0059](../../adr/0059-order-consistency-without-multi-document-transactions.md) | Consistency without multi-document transactions |
| [ADR-0053](../../adr/0053-permission-based-authorization-matrix.md) | Permission-based authorization matrix |
