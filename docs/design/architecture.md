# Architecture

## Purpose and Scope

This document contains the description of the system architecture of LaPrizza. <br>
This system follows a **modular**, **web-based architecture** to support the operations of a pizza restaurant. <br> It identifies the principal applications and modules (back-end, web application, 3d visualization, AI scheduling and infrastructure), their responsibilities and interactions.

## Stakeholders and Concerns

| Stakeholder    | Concerns to Address                                                                                                                                       |
| :------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New Developers | Principles and rules? <br> History of decisions? <br> Which components exist and how are they connected?                                                  |
| Developers     | Impact of a change? <br> Which components exist and how are they connected?                                                                               |
| Infrastructure | What must be installed, how and where?                                                                                                                    |
| Testers        | Which modules and interfaces must be tested and what do they depend on? <br> How do the components integrate (API contracts)? <br> How are the tests run? |
| Client         | Which components exist at run-time and how are they connected?                                                                                            |

## Stakeholders' Documentation Needs

|  Stakeholder   | Level 1 Logical View | Level 2 Development View | Level 2 Logical View | Level 3 Development View | Level 2 Physical View |
| :------------: | :------------------: | :----------------------: | :------------------: | :----------------------: | :-------------------: |
| New Developers |          x           |            x             |          x           |            x             |           x           |
|   Developers   |          d           |            d             |          d           |            d             |           d           |
| Infrastructure |          -           |            -             |          -           |            -             |           d           |
|    Testers     |          -           |            d             |          d           |            -             |           o           |
|     Client     |          -           |            -             |          o           |            -             |           o           |

`d = detailed information, s = some details, o = overview, x = anything`

## Views In This Document

| View                         | Question It Answers                                                                           | Notation                          | Section                                                                            |
| :--------------------------- | :-------------------------------------------------------------------------------------------- | :-------------------------------- | :--------------------------------------------------------------------------------- |
| Level 1 Logical View         | What does the system do?                                                                      | System context diagram (C4 style) | [Level 1 Logical View](./views.md#level-1-logical-view)                            |
| Level 2 Logical View         | Which run-time containers exist and how do they communicate?                                  | Container diagram (C4 style)      | [Level 2 Logical View](./views.md#level-2-logical-view)                            |
| Level 2 Process View         | How do the containers interact when the AI requirements planning is executed?                 | Sequence diagram                  | [Level 2 Process View](./views.md#level-2-process-view)                            |
| Level 2 Development View     | Which container may use which?                                                                | Container dependency diagram      | [Level 2 Development View](./views.md#level-2-development-view)                    |
| Level 2 Physical View        | Where do the containers run?                                                                  | Deployment diagram (C4 style)     | [Level 2 Physical View](./views.md#level-2-physical-view)                          |
| Level 3 Logical View - Back-End | Which components make up the Back-End Application and how do they relate to other containers? | Component diagram (C4 style) | [Level 3 Logical View - Back-End](./views.md#level-3-logical-view---back-end) |
| Level 3 Logical View - Web Application | Which components make up the Web Application, including the 3D viewer? | Component diagram (C4 style) | [Level 3 Logical View - Web Application](./views.md#level-3-logical-view---web-application) |
| Level 3 Logical View - AI Scheduling Module | Which components make up the AI Scheduling Module and how does the back end use them? | Component diagram (C4 style) | [Level 3 Logical View - AI Scheduling Module](./views.md#level-3-logical-view---ai-scheduling-module) |
| Level 3 Development View - Back-End | How is the code of the back end decomposed into modules, and which module may use which? | Package diagram | [Level 3 Development View - Back-End](./views.md#level-3-development-view---back-end) |
| Level 3 Development View - Web Application | How is the code of the SPA decomposed into modules, and which module may use which? | Package diagram | [Level 3 Development View - Web Application](./views.md#level-3-development-view---web-application) |
| Level 3 Process View         | How do the components of the containers interact in each use case?                            | Sequence diagram (C4 dynamic)     | [Level 3 Process View](./views.md#level-3-process-view)                            |
| Level 3 Component and Connector View | Which interfaces do the components of the back end provide and require? | Component and connector diagram | [Level 3 Component and Connector View](./views.md#level-3-component-and-connector-view) |

## Diagram Conventions

- **C4-style** diagrams for the views in `views.md`. Every box has the same format (name, `[Type: technology]` and description) and the same colours for persons, systems, containers and components. Elements have the same names in every view of a level.
- **Mermaid** for every diagram in `views.md`. The interfaces use the ball-and-socket notation: a full circle (`---o`) is a provided interface and a half circle (`---(`) a required one, drawn with a `themeCSS` block at the top of each diagram ([ADR-0076](../adr/0076-ball-and-socket-notation-in-mermaid.md)).
- **PlantUML** only in the diagrams written before ADR-0076: WEB10, VIS09 and AI12 in `docs/flows`, and some in `docs/analysis` and `docs/adr`. New diagrams are in Mermaid.
- **Mermaid** also for the user story documentation in `docs/flows` (sequence diagrams as C4 dynamic views) and for the domain models in `docs/analysis` ([ADR-0008](../adr/0008-migrate-architectural-documentation-from-plantuml-to-mermaid.md)).

All diagrams are versioned in the repository. One abstraction level per diagram. Every diagram has a title (the heading of its section), type, scope and legend when needed. Every element has name, type, description and technology when relevant. Every arrow is labelled with a verb, correct direction and protocol when relevant.

## Architectural Approaches

- **Modular system with few components** (fewer than 10) and stable, versioned interfaces understood by all team members. Components cooperate through REST APIs.
- **Back-end as a layered architecture following Domain-Driven Design.** The dependency rule points inwards: the presentation and infrastructure layers depend on the domain layer, and the domain depends on nothing.

| Layer                   | Responsibility                                                                                                     | May Depend On |
| :---------------------- | :----------------------------------------------------------------------------------------------------------------- | :------------ |
| Domain                  | Entities, value objects, aggregates, domain services, business rules and invariants, and the permission matrix    | Nothing       |
| Application             | Use cases that orchestrate the domain, input and output models (DTOs), queries for the catalogue                   | Domain        |
| Infrastructure          | Repository implementations (injected into the use cases as parameters), persistence mapping, migrations and seed data, clients of external services (AI, cache, e-mail, OIDC), configuration | Domain        |
| Presentation (REST API) | Routes and controllers, request validation, mapping of errors to HTTP status codes, OpenAPI contract               | Application   |

The exact packages and folders, and the dependencies between the layers, are described in the **Level 3 Development View**. The dependencies between the containers are described in the **Level 2 Development View**.

Repositories are passed to the use cases as parameters, with the Mongoose implementation as the default value, so the tests inject mocks; JavaScript has no interfaces, so there are no interface files in the domain (see the note in the Level 3 Development View).

- **Business data as configuration.** Component types, sizes, categories and allergens are data, not code (BCK06, BCK07).
- **Contract first for the API.** The OpenAPI description is the contract between the back end and its clients (Web Application, 3D Visualization). The API is versioned in the URI: `/api/v2` is current and `/api/v1` is a deprecated alias ([ADR-0004](../adr/0004-contract-first-rest-api.md), [ADR-0015](../adr/0015-api-uri-routing-versioning-strategy.md)).
- **AI as a separate, stateless service.** The Prolog AI Scheduling Module never reads the database: the back end builds a planning snapshot, sends it with a service key and records the result as a planning run. The knowledge base is loaded per calculation and cleared afterwards ([ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md), [ADR-0021](../adr/0021-knowledge-base-loaded-per-calculation.md), [ADR-0047](../adr/0047-recording-planning-runs-with-their-input-versions.md)).
- **3D inside the Web Application.** The 3D Visualization is built with React Three Fiber in the SPA bundle and draws the active kitchen configuration read from the API; models and textures are loaded by URL from the Asset Host ([ADR-0039](../adr/0039-adoption-of-r3f-for-3d-module-integration.md), [ADR-0026](../adr/0026-asset-references-strategy.md)).
- **Polling with explicit currency.** The 3D page reads the pending pizzas every 10 seconds, says whether they are current and records nothing with old data. A plan is shown only in the versions of the kitchen it was calculated with, and executed only in the active one ([ADR-0071](../adr/0071-polling-for-the-pending-order-feed.md), [ADR-0072](../adr/0072-replay-a-plan-in-its-own-versions.md)).
- **Permission-based authorization.** One role-to-permission matrix protects the API routes and drives the menu and the actions of the SPA ([ADR-0053](../adr/0053-permission-based-authorization-matrix.md), [ADR-0054](../adr/0054-permission-driven-navigation-in-the-web-application.md)).
- **Pull-based deployment without containers.** Each VM pulls the repository on a schedule, tests it and publishes a release directory run by systemd, with automatic rollback; nginx is the single entry point and the API and the AI service listen only on `127.0.0.1` ([ADR-0034](../adr/0034-pull-based-deployment-from-the-staging-vm.md), [ADR-0035](../adr/0035-release-directories-and-systemd-instead-of-containers.md), [ADR-0037](../adr/0037-network-restriction-at-the-nginx-reverse-proxy.md)).
- **Scope.** Back end, Web Application, 3D Visualization, AI planning (BOM and requirements), the Prolog scheduling of pizza assembly and cooking (AI07, a proposal returned by `POST /api/v2/planning/schedule`) and infrastructure are implemented.

## Platforms

Software and hardware platforms on which the system is built and deployed.

| Platform / Technology                     | Used For                                              | Decided In                                                                  |
| :---------------------------------------- | :---------------------------------------------------- | :-------------------------------------------------------------------------- |
| `GitHub`                                  | Version control, issue tracking, project board        | ENG01 (Sprint 1 user stories)                                               |
| `Node.js (JavaScript)`, `Express`, `npm`  | Back-end and its REST API                             | [ADR-0005](../adr/0005-back-end-platform-and-technology-stack.md)           |
| `OpenAPI`                                 | Machine-readable API contract                         | [ADR-0004](../adr/0004-contract-first-rest-api.md)                          |
| `MongoDB` (replica set)                   | Persistence of the business information               | [ADR-0002](../adr/0002-persistence-and-seed-data-mechanism.md), [ADR-0028](../adr/0028-atomic-activation-strategy.md) |
| `Redis` (optional)                        | Cache of frequent reads                               | [ADR-0016](../adr/0016-introduce-redis-for-caching.md)                      |
| `Nodemailer` and `Mailpit`                | Activation and password-recovery e-mails              | [ADR-0024](../adr/0024-e-mail-delivery-with-nodemailer-and-mailpit.md)      |
| `OpenID Connect` (Google, Microsoft)      | External authentication                               | [ADR-0056](../adr/0056-external-authentication-with-openid-connect.md)      |
| `React`, `Vite` and `React Router`        | Web Application (SPA)                                 | [ADR-0007](<../adr/0007-web-application-(spa)-technology-and-structure.md>) |
| `Orval`                                   | HTTP client of the SPA generated from the OpenAPI     | [ADR-0010](../adr/0010-generate-dynamic-http-client-with-orval.md)          |
| `i18next` and `react-i18next`             | English and Portuguese texts of the SPA               | [ADR-0019](<../adr/0019-internationalization-of-the-web-application-(english-and-portuguese).md>) |
| `Three.js` and `React Three Fiber`        | 3D Visualization (SGRAI)                              | System Specification (II.3.3), [ADR-0039](../adr/0039-adoption-of-r3f-for-3d-module-integration.md) |
| `lil-gui`                                 | Lighting controls of the 3D scene                     | [ADR-0045](../adr/0045-lighting-controls-with-lil-gui.md)                   |
| `SWI-Prolog 9`                            | AI planning: BOM and requirements (IARTI)             | System Specification (II.3.4), [ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md) |
| `node:test`, `Testcontainers`, `Playwright` | Unit, integration and end-to-end tests              | [ADR-0033](../adr/0033-mock-based-unit-testing.md), [ADR-0014](../adr/0014-use-testcontainers-for-automated-integration-testing.md), [ADR-0036](<../adr/0036-frontend-end-to-end-(e2e)-testing-framework.md>) |
| `Mermaid`                                 | Diagrams as text in the repository                    | [ADR-0008](../adr/0008-migrate-architectural-documentation-from-plantuml-to-mermaid.md) |
| `PlantUML`                                | Diagrams as text of some flows, use cases and ADRs    | [Diagram Conventions](#diagram-conventions) |
| DEI VMs (Ubuntu 24.04), `nginx`, `systemd` | Deployment and operation (ASIST)                     | [ADR-0034](../adr/0034-pull-based-deployment-from-the-staging-vm.md), [ADR-0035](../adr/0035-release-directories-and-systemd-instead-of-containers.md), [ADR-0037](../adr/0037-network-restriction-at-the-nginx-reverse-proxy.md) |
