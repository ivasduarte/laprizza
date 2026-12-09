# Kitchen Configuration - Design Diagrams (Mermaid)

The Kitchen Configuration aggregate manages the layout, dimensions, equipment, assembly lines, operational scheduling resources (`ASSEMBLY_EMPLOYEE` and `OVEN`), preparation activities, versioned size/duration rules, and resource availability overrides of the restaurant's kitchen (BCK13). It provides the data required by the 3D Visualization module to render the environment and by the AI Scheduling service (`GET /ai-data/snapshot`) to compute and replan production schedules.

Process View (SAD), Level 3, documented as C4 dynamic diagrams of the **Back-end API** container, along with Context, Container, and Component views for the frontend and backend modules. The accepted JSON format is in [Kitchen Configuration JSON Format](./kitchen-configuration-json-format.md).

## Use Cases

```mermaid
flowchart LR
    manager(["LaPrizza Manager<br/>[Person]"])
    employee(["LaPrizza Employee<br/>[Person]"])
    viz3d(["3D Visualization Module<br/>[Container]"])
    ai(["AI Scheduling Service<br/>[System]"])

    uc1(["UC1 - Create/Import Configuration"])
    uc2(["UC2 - Activate Configuration"])
    uc3(["UC3 - Get Active Configuration"])
    uc4(["UC4 - List and Consult Configurations"])
    uc5(["UC5 - Edit Configuration"])
    uc6(["UC6 - Delete Configuration"])
    uc7(["UC7 - Record Availability Change"])
    uc8(["UC8 - Expose Inputs to AI"])

    manager --> uc1
    manager --> uc2
    manager --> uc3
    manager --> uc4
    manager --> uc5
    manager --> uc6
    manager --> uc7
    manager --> uc8

    employee --> uc3
    employee --> uc4

    viz3d -->|"Consumes"| uc3
    ai -->|"Consumes"| uc8

    classDef person fill:#08427b,stroke:#073b6f,color:#fff
    classDef container fill:#438dd5,stroke:#3c7fc0,color:#fff
    classDef system fill:#1168bd,stroke:#0b4884,color:#fff
    class manager,employee person
    class viz3d container
    class ai system
```

The use cases are described in the [Use Case Views](../../analysis/use-case-views.md#web06-kitchen-configuration-and-3d-integration).

## Diagrams

| Use case                                                                                                   | Endpoint                                                          | Roles                            | Success        | Document                                 |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | -------------------------------- | -------------- | ---------------------------------------- |
| [UC1 - Create / Import Kitchen Configuration](./create-import-kitchen-configuration.md)                    | `POST /kitchen-configurations`                                    | MANAGER                          | 201 Created    | `create-import-kitchen-configuration.md` |
| [UC2 - Activate Kitchen Configuration](./activate-kitchen-configuration.md)                                | `PATCH /kitchen-configurations/{id}/activate`                     | MANAGER                          | 200 OK         | `activate-kitchen-configuration.md`      |
| [UC3 - Get Active Kitchen Configuration](./get-active-kitchen-configuration.md)                            | `GET /kitchen-configurations/active`                              | MANAGER, EMPLOYEE                | 200 OK         | `get-active-kitchen-configuration.md`    |
| [UC4 - List and Consult Configurations](./list-and-consult-configurations.md)                              | `GET /kitchen-configurations`, `GET /kitchen-configurations/{id}` | MANAGER, EMPLOYEE                | 200 OK         | `list-and-consult-configurations.md`     |
| [UC5 - Edit Configuration](./edit-configuration.md)                                                        | `PATCH /kitchen-configurations/{id}`                              | MANAGER                          | 200 OK         | `edit-configuration.md`                  |
| [UC6 - Delete Configuration](./delete-configuration.md)                                                    | `DELETE /kitchen-configurations/{id}`                             | MANAGER                          | 204 No Content | `delete-configuration.md`                |
| [UC7 - Record Resource Availability Change](./record-availability-change.md)                               | `POST /kitchen-configurations/{id}/availability-changes`          | MANAGER (`kitchen:write`)        | 201 Created    | `record-availability-change.md`          |
| [UC8 - Expose Kitchen Resources, Rules & Availability Constraints to AI](./expose-kitchen-inputs-to-ai.md) | `GET /ai-data/snapshot?resourceConfigVersion&ruleVersion`         | MANAGER, AI (`planning:execute`) | 200 OK         | `expose-kitchen-inputs-to-ai.md`         |

## REST API summary

All paths are under `/api/v2` (and `/api/v1`). Every route requires a valid token (`401` otherwise) and one of the allowed roles/permissions (`403` otherwise).

| Method and path                                           | Use case                      | Roles                            | Success                 | Errors                 |
| --------------------------------------------------------- | ----------------------------- | -------------------------------- | ----------------------- | ---------------------- |
| `GET /kitchen-configurations`                             | UC4                           | MANAGER, EMPLOYEE                | 200                     |                        |
| `POST /kitchen-configurations`                            | UC1                           | MANAGER                          | 201                     | 400                    |
| `POST /kitchen-configurations/validate`                   | UC1 (dry-run, nothing stored) | MANAGER                          | 200 `{ "valid": true }` | 400                    |
| `GET /kitchen-configurations/active`                      | UC3                           | MANAGER, EMPLOYEE                | 200                     | 404 (none active)      |
| `GET /kitchen-configurations/{id}`                        | UC4                           | MANAGER, EMPLOYEE                | 200                     | 400 (invalid id), 404  |
| `PATCH /kitchen-configurations/{id}`                      | UC5                           | MANAGER                          | 200                     | 400, 404, 409          |
| `DELETE /kitchen-configurations/{id}`                     | UC6                           | MANAGER                          | 204                     | 400, 404, 409 (active) |
| `PATCH /kitchen-configurations/{id}/activate`             | UC2                           | MANAGER                          | 200                     | 400, 404, 409, 500     |
| `POST /kitchen-configurations/{id}/availability-changes`  | UC7                           | MANAGER (`kitchen:write`)        | 201                     | 400, 404, 409          |
| `GET /ai-data/snapshot?resourceConfigVersion&ruleVersion` | UC8                           | MANAGER, AI (`planning:execute`) | 200                     | 400, 404               |

400 responses to create, edit, validate and availability changes carry `details`, the list of violations, each prefixed by its property path.

The context, container and component views are in [C4 Views](./c4-views.md):

| View                                       | Scope                                                                      |
| ------------------------------------------ | -------------------------------------------------------------------------- |
| Level 1: System Context                    | LaPrizza, its users and the external systems used by the feature           |
| Level 2: Containers                        | Web Application, 3D Visualization, Back-End Application and Database       |
| Level 3: Components of the Back-end Module | Components of the Kitchen Configuration module of the Back-End Application |
| Level 3: Components of the Front-end Page  | Components of the Kitchen Configuration page and of the embedded viewer    |

## Business rules shown in the diagrams

- A configuration is imported from a JSON file read in the browser. The file is loaded into the editor for review and, when the Manager saves, sent as `application/json` to the same `POST` endpoint used to create it, so there is no upload endpoint ([ADR-0031](../../adr/0031-import-approach.md)).
- The content is validated in the domain with a JSON Schema (Ajv) for the structure (types, required properties, dimensions and scales greater than zero) and with business rules (unique element ids, asset references that are absolute `http(s)` URLs or root-relative paths, a textured material on every element and on the floor, positions and sizes inside the kitchen and the assembly line placed inside it; see [JSON Format](./kitchen-configuration-json-format.md)). In the editor, syntax errors and violations are shown with their line ([ADR-0055](../../adr/0055-ui-consistency-and-input-validation-after-the-sprint-2-review.md)). All violations are returned together in `details`, each with its property path, otherwise the request fails with 400 ([ADR-0027](../../adr/0027-content-validation-strategy.md)).
- `POST /kitchen-configurations/validate` runs the same validation without storing anything.
- **2D floor plan (correction of the Sprint 2 review).** Viewing a configuration shows its floor plan (top view) above the JSON. In the create and edit form the plan is editable, in the style of the build mode of The Sims: kitchen objects are dragged from a catalogue onto the floor (or clicked, to place them in the first free spot), moved by dragging, turned by 90° (button or `R`), moved by 0.5 m with the arrow keys and removed (`Delete`). The outlines snap to a 0.5 m grid counted from the kitchen corner. While dragging, the ghost is green when the object fits and red when it would leave the kitchen or overlap another object; a red drop is cancelled. The JSON text stays the single source of truth: a change on the plan rewrites the JSON and a change typed in the JSON redraws the plan. Catalogue objects come with a real size and textures, so they pass the back end validation. Small objects (dough trays, ingredient bins) can be put on a work table or a cabinet: when the whole object is over its top, it stands at the height of the top (`position.y`), snaps to a 0.1 m grid, and moves, turns and is removed with the table; objects only collide with objects at the same height, so shelves hung above a cabinet are valid. A selected object can be resized by dragging the squares on its sides and corners (in its own frame, 0.05 m steps, at least 0.2 m, the opposite side stays); its height is a field of the status bar, and the objects on a table follow its new top. The scale of the JSON follows the size (the oven is built at 2 m per unit). The walls of the floor can be dragged like the edges and corners of an app window to resize the kitchen in 0.5 m steps (1 to 50 m; the opposite wall stays in place, so the objects, the inside walls and the assembly line are shifted with the new centre and the four walls around the floor follow its edges, also while the side is dragged; objects left outside turn red). When the dimensions are typed in the JSON, the four walls around the floor that still stood around the previous floor follow the new size (and the new height, if they were as high as the kitchen); walls moved by hand are left alone. The plan zooms with the mouse wheel or a two-finger pinch (up to 8x), pans by dragging the empty floor and shows the whole kitchen again on a double click.
- A valid configuration is stored as a nested BSON object ([ADR-0025](../../adr/0025-strorage-model-of-kitchen-configurations.md)), with self-contained URL/URI asset references ([ADR-0026](../../adr/0026-asset-references-strategy.md)), and is created inactive.
- Only one configuration is active at a time. The switch deactivates the current one and activates the selected one in a single transaction, backed by a partial unique index on `isActive: true` (`active_kitchen_config_unique`), so the system is never without an active configuration or with two ([ADR-0028](../../adr/0028-atomic-activation-strategy.md)). Concurrent activations answer 409, an unexpected failure answers 500 with a generic message, and activating the already active configuration is a no-op that answers 200.
- After an activation, or after an edit of the active configuration, the page changes the React key of the viewer, which remounts it and fetches the active layout again, without a full page refresh ([ADR-0032](../../adr/0032-viewer-reload-mechanism-in-the-frontend.md)).
- The active configuration has a dedicated endpoint. When there is none it answers 404 and no hardcoded fallback layout is returned ([ADR-0030](../../adr/0030-active-configuration-endpoint-and-no-fallback-policy.md)).
- Creation, validation, edit, deletion, activation and availability changes are restricted to Manager. The list, a single configuration and the active configuration can be read by Manager and Employee. The page is available to both roles; for Employees it shows no create, edit, activate or delete controls.
- The active configuration cannot be deleted (409, and the page does not offer the button), but it can be edited if the new content passes all validations ([ADR-0029](../../adr/0029-rules-for-editing-and-deleting-the-active-configuration.md)).
- **Operational resources, preparation definitions and versioned timing rules (BCK13).** A kitchen configuration can declare `operationalResources` (`ASSEMBLY_EMPLOYEE` with capacity 1 and `OVEN` with `capacity >= 1` pizza slots, excluding finishing employees, optionally mapped to 3D `elementId`s without making the 3D scene an independent authority), `preparationDefinitions` (activities, durations, required resource types/IDs, BOM `componentTypeIds` and acyclic `dependsOn` precedences — both versioned immutably via `resourceConfigVersion` and `resourceConfigHistory`), and `preparationRuleVersions` (immutable versioned `pizzaSizeId`, AI07 `assemblyRule` and `cookingRule` parameters validated against active `BASE_DOUGH` product configurations). Authorized Managers can record availability changes or blocking intervals (including `effectiveCapacity`) atomically via `POST /kitchen-configurations/{id}/availability-changes`, and `GET /ai-data/snapshot` exposes the active kitchen's resources, definitions, versioned rules (`?resourceConfigVersion` and `?ruleVersion`) and availability overrides to the AI scheduling service while invalidating the `ai-data` cache on writes.

## Related ADRs

| ADR                                                                                      | Decision                                                                   | Status   |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | -------- |
| [ADR-0020](../../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md) | Planning snapshot as the data contract with the AI service                 | Accepted |
| [ADR-0025](../../adr/0025-strorage-model-of-kitchen-configurations.md)                   | Storage model of kitchen configurations: nested BSON object                | Accepted |
| [ADR-0026](../../adr/0026-asset-references-strategy.md)                                  | Asset references strategy: self-contained URL/URIs                         | Accepted |
| [ADR-0027](../../adr/0027-content-validation-strategy.md)                                | Content validation strategy: JSON Schema plus domain rules                 | Accepted |
| [ADR-0028](../../adr/0028-atomic-activation-strategy.md)                                 | Atomic activation strategy: flag with partial unique index and transaction | Accepted |
| [ADR-0029](../../adr/0029-rules-for-editing-and-deleting-the-active-configuration.md)    | Rules for editing and deleting the active configuration                    | Accepted |
| [ADR-0030](../../adr/0030-active-configuration-endpoint-and-no-fallback-policy.md)       | Active configuration endpoint and no-fallback policy                       | Accepted |
| [ADR-0031](../../adr/0031-import-approach.md)                                            | Import approach: file read in the browser, sent as JSON                    | Accepted |
| [ADR-0032](../../adr/0032-viewer-reload-mechanism-in-the-frontend.md)                    | Viewer reload mechanism: state-based React key reset                       | Accepted |
| [ADR-0033](../../adr/0033-mock-based-unit-testing.md)                                    | Mock-based unit testing with `node:test`                                   | Accepted |
| [ADR-0036](../../adr/0036-frontend-end-to-end-%28e2e%29-testing-framework.md)            | Frontend end-to-end testing framework: Playwright                          | Proposed |
| [ADR-0047](../../adr/0047-recording-planning-runs-with-their-input-versions.md)          | Recording planning runs with their input versions                          | Accepted |
| [ADR-0053](../../adr/0053-permission-based-authorization-matrix.md)                      | Permission-based authorization matrix                                      | Accepted |

## Notation key

| Notation                      | Meaning                                                                           |
| ----------------------------- | --------------------------------------------------------------------------------- |
| Actor (stick figure)          | Person using the system, with the role shown in the label                         |
| Shaded box "Web Application"  | Container (React, Vite) that holds the page components                            |
| Shaded box "3D Visualization" | Container (WebGL, Three.js) that holds the viewer                                 |
| Shaded box "Back-end API"     | System boundary of the container (Node.js, Express) that holds all the components |
| Shaded box "External System"  | System outside the boundaries of the containers                                   |
| Participant label             | `Name`, followed by `[Type: technology]`                                          |
| Solid arrow                   | Call or request                                                                   |
| Dashed arrow                  | Return value or response                                                          |
| Arrow to the same participant | Work done inside that component                                                   |
| Number on an arrow            | Order of the interaction (autonumber)                                             |
| `alt` / `else` frame          | Alternative flows, only one of them runs                                          |
| `loop` frame                  | Flow that repeats for each item                                                   |
| `Note`                        | Reference to another diagram                                                      |

## Element catalogue

| Element                          | Type            | Technology                                    | Responsibility                                                                                                                                                                                                                                                                       | Used in                                                                                                                                                                                                                    |
| -------------------------------- | --------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Manager                          | Person          | -                                             | Back-office user with the MANAGER role                                                                                                                                                                                                                                               | [UC1](./create-import-kitchen-configuration.md), [UC2](./activate-kitchen-configuration.md), [UC3](./get-active-kitchen-configuration.md), [UC7](./record-availability-change.md), [UC8](./expose-kitchen-inputs-to-ai.md) |
| Employee                         | Person          | -                                             | Restaurant staff with the EMPLOYEE role, read-only access                                                                                                                                                                                                                            | [UC3](./get-active-kitchen-configuration.md)                                                                                                                                                                               |
| AI Scheduling Service            | External System | Prolog / HTTP                                 | Consumes the active kitchen operational resources, preparation rules and availability overrides via `GET /ai-data/snapshot`                                                                                                                                                          | [UC8](./expose-kitchen-inputs-to-ai.md)                                                                                                                                                                                    |
| KitchenConfigurationPage         | Component       | React page                                    | Lists the configurations, shows the JSON of one, opens the form, runs the activation and deletion (Managers only), shows the API errors and changes the viewer key after an activation or an edit of the active configuration                                                        | [UC1](./create-import-kitchen-configuration.md), [UC2](./activate-kitchen-configuration.md), [UC3](./get-active-kitchen-configuration.md), [UC7](./record-availability-change.md)                                          |
| KitchenConfigurationForm         | Component       | React form, FileReader                        | Creates or edits a configuration: name, JSON editor and file import. The file is parsed in the browser and loaded into the editor; parsing errors are reported before anything is sent; the violations returned by the API are listed with their property paths                      | [UC1](./create-import-kitchen-configuration.md)                                                                                                                                                                            |
| FloorPlanEditor                  | Component       | React component                               | Catalogue, editable floor plan and actions on the selected object in the form; applies every change to the JSON text (`floor-plan-content.js`)                                                                                                                                       | [UC1](./create-import-kitchen-configuration.md)                                                                                                                                                                            |
| FloorPlan                        | Component       | React component, SVG                          | Top view on a 0.5 m grid with pointer, drag and drop and keyboard interaction; green or red ghost from `floor-plan-geometry.js` (footprints, snapping, inside the kitchen, overlaps); read-only when a configuration is viewed                                                       | [UC1](./create-import-kitchen-configuration.md)                                                                                                                                                                            |
| KitchenViewer                    | Component       | React component, Three.js (integration point) | Fetches the active configuration when mounted (`useKitchenConfiguration`), shows an empty state on 404 and, once the VIS scene is plugged in, loads the referenced assets and renders it. Belongs to the 3D Visualization container                                                  | [UC2](./activate-kitchen-configuration.md), [UC3](./get-active-kitchen-configuration.md)                                                                                                                                   |
| Route (Joi & RBAC)               | Component       | Express router and middleware                 | Authenticates the request (`verifyToken`), authorizes by role/permission (`requireRole`, `requirePermission`), validates ids and payload with Joi and delegates to the controller                                                                                                    | All diagrams                                                                                                                                                                                                               |
| KitchenConfigurationController   | Component       | Express controller                            | Translates the HTTP request into a service call and the result into an HTTP response                                                                                                                                                                                                 | UC1–UC7                                                                                                                                                                                                                    |
| KitchenConfigurationService      | Component       | Node.js module                                | Orchestrates the use case: runs the validations, loads data through the repository, maps entities to DTOs and translates domain and persistence errors into `AppError` (400 with `details`, 404, 409, 500)                                                                           | UC1–UC7                                                                                                                                                                                                                    |
| KitchenConfigurationDomain       | Component       | Node.js module, JSON Schema (Ajv)             | Name rule, structural validation with the JSON Schema and the business invariants (unique element ids, asset references, operational resources, acyclic preparation definitions, immutable rule versions and availability overrides). Reports every violation with its property path | [UC1](./create-import-kitchen-configuration.md), [UC5](./edit-configuration.md), [UC7](./record-availability-change.md)                                                                                                    |
| KitchenConfigurationRepository   | Component       | MongoDB (production) or mocks (tests)         | Persistence access behind a repository interface; the activation switches the active configuration in a transaction and availability overrides are appended atomically                                                                                                               | UC1–UC7                                                                                                                                                                                                                    |
| AiDataService & AiDataRepository | Component       | Node.js module, MongoDB                       | Assembles the planning snapshot including `kitchenConfiguration` (`resourceConfigVersion`, `operationalResources`, `preparationDefinitions`, `activeRuleVersion`, `preparationRuleVersions`, `resourceAvailabilityOverrides`) and product `componentCategory`                        | [UC8](./expose-kitchen-inputs-to-ai.md)                                                                                                                                                                                    |
| Asset Host                       | External System | URL/URI                                       | Serves the 3D models and textures referenced by the configuration                                                                                                                                                                                                                    | [UC3](./get-active-kitchen-configuration.md)                                                                                                                                                                               |

## Notes

- `GET /kitchen-configurations/active` and `POST /kitchen-configurations/validate` must be registered before the routes with an `{id}` parameter, so that `active` and `validate` are not read as an id.
- The endpoint paths are the ones implemented in `kitchen-configuration.routes.js` and `ai-data.routes.js`. The OpenAPI description remains the contract ([ADR-0004](../../adr/0004-contract-first-rest-api.md)) and must be kept in line with them.
- Tests: domain, services and controllers are unit tested with the native `node:test` mocks ([ADR-0033](../../adr/0033-mock-based-unit-testing.md)); the page and the viewer are covered by Playwright E2E tests ([ADR-0036](../../adr/0036-frontend-end-to-end-%28e2e%29-testing-framework.md)); the API flows are exercised by `kitchen-configuration-test-flow.http` and `kitchen-resources-and-preparation-test-flow.http`. Local and CI databases must run as a replica set to support the activation transaction ([ADR-0028](../../adr/0028-atomic-activation-strategy.md)).
