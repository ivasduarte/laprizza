# Views

This section describes the architecture through the views listed below, chosen to answer the concerns of stakeholders mentioned in 1.2 and 1.3.

These views are:

- [Views](#views)
  - [Level 1](#level-1)
    - [Level 1 Logical View](#level-1-logical-view)
      - [Element Catalogue](#element-catalogue)
  - [Level 2](#level-2)
    - [Level 2 Logical View](#level-2-logical-view)
      - [Element Catalogue](#element-catalogue-1)
      - [Interfaces](#interfaces)
    - [Level 2 Process View](#level-2-process-view)
      - [Interaction Steps](#interaction-steps)
    - [Level 2 Development View](#level-2-development-view)
      - [Element Catalogue](#element-catalogue-2)
      - [Constraints](#constraints)
    - [Level 2 Physical View](#level-2-physical-view)
      - [Element Catalogue](#element-catalogue-3)
      - [Interfaces](#interfaces-1)
  - [Level 3](#level-3)
    - [Level 3 Logical View](#level-3-logical-view)
      - [Element Catalogue](#element-catalogue-4)
      - [Interfaces](#interfaces-2)
    - [Level 3 Logical View - Web Application](#level-3-logical-view---web-application)
      - [Element Catalogue](#element-catalogue-5)
      - [Interfaces](#interfaces-3)
    - [Level 3 Logical View - AI Scheduling Module](#level-3-logical-view---ai-scheduling-module)
      - [Element Catalogue](#element-catalogue-6)
      - [Interfaces](#interfaces-4)
    - [Level 3 Development View](#level-3-development-view)
      - [Element Catalogue](#element-catalogue-7)
    - [Level 3 Development View - Web Application](#level-3-development-view---web-application)
      - [Element Catalogue](#element-catalogue-8)
      - [Constraints](#constraints-1)
    - [Level 3 Component and Connector View](#level-3-component-and-connector-view)
      - [Element Catalogue](#element-catalogue-9)
      - [Interfaces](#interfaces-5)
    - [Level 3 Process View](#level-3-process-view)
      - [Kitchen Configuration Flows](#kitchen-configuration-flows)
      - [Kitchen Layout Flows](#kitchen-layout-flows)
      - [3D Visualization Flows](#3d-visualization-flows)
      - [AI Planning Flows](#ai-planning-flows)
      - [AI Bill of Materials Flows](#ai-bill-of-materials-flows)
      - [AI Requirements Planning Flows](#ai-requirements-planning-flows)
      - [AI Knowledge Base Flows](#ai-knowledge-base-flows)
      - [AI Service Access Flows](#ai-service-access-flows)
      - [Authentication and Access Flows](#authentication-and-access-flows)
      - [User Feedback Flows](#user-feedback-flows)
  - [Non-Functional View](#non-functional-view)

## Level 1

### Level 1 Logical View

```mermaid
flowchart TB
    customer(["<b>Customer</b><br/>[Person]<br/>Browses catalogue, places orders,<br/>and customizes pizzas."])
    employee(["<b>LaPrizza Employee</b><br/>[Person]<br/>Consults catalogue, adjusts stock,<br/>and manages kitchen operations."])
    manager(["<b>LaPrizza Manager</b><br/>[Person]<br/>Manages business rules, catalogue,<br/>stock, kitchen and AI planning."])
    admin(["<b>LaPrizza Administrator</b><br/>[Person]<br/>Manages users, roles, invitations<br/>and the shared resources."])

    laprizza["<b>LaPrizza Information System</b><br/>[System]<br/>Manages the restaurant operations, from online ordering<br/>and 3D configuration to stock and food preparation scheduling."]
    idp["<b>External Identity Provider</b><br/>[External System]<br/>Authenticates users via OAuth 2.0 / OIDC."]
    assets["<b>Asset Host</b><br/>[External System]<br/>Serves the 3D models and textures<br/>referenced by the kitchen configurations."]

    customer -->|"Uses<br/>[HTTPS]"| laprizza
    employee -->|"Uses<br/>[HTTPS]"| laprizza
    manager -->|"Manages<br/>[HTTPS]"| laprizza
    admin -->|"Administers<br/>[HTTPS]"| laprizza
    laprizza -->|"Authenticates users via<br/>[OIDC/HTTPS]"| idp
    laprizza -->|"Loads 3D models and textures from<br/>[HTTPS]"| assets

    classDef person fill:#08427b,stroke:#073b6f,color:#fff
    classDef system fill:#1168bd,stroke:#0b4884,color:#fff
    classDef external fill:#999999,stroke:#8a8a8a,color:#fff

    class customer,employee,manager,admin person
    class laprizza system
    class idp,assets external
```

#### Element Catalogue

| Element                     | Type            | Description                                                                                                            |
| :-------------------------- | :-------------- | :--------------------------------------------------------------------------------------------------------------------- |
| Customer                    | Person          | Browses catalogue, places orders, and customizes pizzas.                                                               |
| LaPrizza Employee           | Person          | Consults catalogue, adjusts stock, and manages kitchen operations.                                                     |
| LaPrizza Manager            | Person          | Manages business rules, catalogue, stock, kitchen configurations and AI planning.                                      |
| LaPrizza Administrator      | Person          | Manages users, roles and activation invitations, and the files of the shared folder; grants no restaurant management ([ADR-0051](../adr/0051-administrator-role-role-change-records-and-activation-invitations.md)). |
| LaPrizza Information System | System          | Manages the restaurant operations, from online ordering and 3D configuration to stock and food preparation scheduling. |
| External Identity Provider  | External System | Authenticates users via OAuth 2.0 / OIDC (Google, Microsoft; [ADR-0056](../adr/0056-external-authentication-with-openid-connect.md)).                    |
| Asset Host                  | External System | Serves the 3D models and textures that a kitchen configuration references by URL/URI (ADR-0026). Its location is not constrained by the ADR.                 |


## Level 2

### Level 2 Logical View

```mermaid
flowchart TB
    user(["<b>System User</b><br/>[Person]<br/>Customer, Employee, Manager<br/>or Administrator."])

    subgraph laprizza["LaPrizza Information System [System]&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;"]
        webApp["<b>Web Application</b><br/>[Container: React, Vite, React Three Fiber]<br/>SPA user interface,<br/>including the 3D kitchen viewer."]
        backend["<b>Back-End Application</b><br/>[Container: Node.js, Express]<br/>REST APIs and business logic."]
        ai["<b>AI Scheduling Module</b><br/>[Container: SWI-Prolog]<br/>Calculates the Bill of Materials and<br/>the requirements planning."]
        db[("<b>Database</b><br/>[Container: MongoDB]<br/>Persists business data.")]
        cache[("<b>Cache</b><br/>[Container: Redis]<br/>Optional cache of frequent reads.")]
        mail["<b>Mail Server</b><br/>[Container: Mailpit]<br/>Receives the e-mails sent by the system."]
    end

    assets["<b>Asset Host</b><br/>[External System]<br/>Serves 3D models and textures."]
    idp["<b>External Identity Provider</b><br/>[External System]<br/>Google / Microsoft (OIDC)."]

    user -->|"Interacts with<br/>[HTTPS]"| webApp
    webApp -->|"Makes API calls to<br/>[JSON/HTTPS]"| backend
    webApp -->|"Loads 3D models<br/>and textures from<br/>[HTTPS]"| assets
    backend -->|"Requests planning<br/>calculations from<br/>[JSON/HTTP, X-Api-Key]"| ai
    backend -->|"Reads from and writes to<br/>[Mongoose/TCP]"| db
    backend -->|"Caches reads in<br/>[RESP/TCP]"| cache
    backend -->|"Sends activation and<br/>recovery e-mails to<br/>[SMTP]"| mail
    backend -->|"Validates external logins with<br/>[OIDC/HTTPS]"| idp

    classDef person fill:#08427b,stroke:#073b6f,color:#fff
    classDef container fill:#438dd5,stroke:#3c7fc0,color:#fff
    classDef component fill:#85bbf0,stroke:#5d9fd8,color:#000
    classDef external fill:#999999,stroke:#8a8a8a,color:#fff

    class user person
    class webApp,backend,ai,db,cache,mail container
    class assets,idp external
    style laprizza fill:none,stroke:#888,stroke-dasharray:5 5
```

#### Element Catalogue

| Element              | Type      | Responsibility                                                                                                                         | Technology                |
| :------------------- | :-------- | :------------------------------------------------------------------------------------------------------------------------------------- | :------------------------ |
| System User          | Person    | Customer, Employee, Manager or Administrator. Consults the catalogue, customizes pizzas, places orders, manages the business information and administers the users. |                           |
| Web Application      | Container | Main user interface for customers and staff; menu and actions follow the permissions of the session ([ADR-0054](../adr/0054-permission-driven-navigation-in-the-web-application.md)). Includes the 3D kitchen viewer (VIS02-VIS07), written as React Three Fiber components in the same bundle ([ADR-0039](../adr/0039-adoption-of-r3f-for-3d-module-integration.md)); detailed in the Level 3 view of the Web Application | React, Vite, React Router, React Three Fiber, Three.js |
| AI Scheduling Module | Container | Calculates the Bill of Materials and the requirements planning with supplier selection (AI01, AI02) from the snapshot sent by the back end; never writes data. Food-preparation scheduling is not implemented | SWI-Prolog                |
| Back-End Application | Container | Exposes the REST API, enforces business rules and invariants, handles authentication and authorization, builds the planning snapshot and persists the business data | Node.js, Express          |
| Database             | Container | Persistent store of the business data; accessed only by the Back-End Application                                                       | MongoDB                   |
| Cache                | Container | Cache of frequent reads (catalogue, predefined pizzas, planning data), invalidated by namespace on writes. Optional: without `REDIS_URL` the back end reads from the database ([ADR-0016](../adr/0016-introduce-redis-for-caching.md)) | Redis                     |
| Mail Server          | Container | Receives the activation and password-recovery e-mails; no e-mail leaves the environment ([ADR-0024](../adr/0024-e-mail-delivery-with-nodemailer-and-mailpit.md)) | Mailpit                   |
| Asset Host           | External System | Serves the 3D models and textures referenced by the kitchen configurations; used only by the 3D viewer of the Web Application (ADR-0026)             | HTTPS                     |
| External Identity Provider | External System | Authenticates users who sign in with Google or Microsoft ([ADR-0056](../adr/0056-external-authentication-with-openid-connect.md)) | OIDC                      |

#### Interfaces

| Connector                                | Protocol            | Purpose                                                 |
| :--------------------------------------- | :------------------ | :------------------------------------------------------ |
| System User to Web Application           | HTTPS               | User Interaction                                        |
| Web Application to Back-End Application  | JSON/HTTPS (REST)   | Reads and writes business data through `/api/v2`, including the active kitchen configuration and its assembly line for the 3D viewer (`/api/v1` is a deprecated alias, [ADR-0015](../adr/0015-api-uri-routing-versioning-strategy.md)) |
| Web Application to Asset Host            | HTTPS               | The 3D viewer loads the models and textures referenced by the kitchen configuration |
| Back-End Application to AI Scheduling    | JSON/HTTP (`127.0.0.1`), `X-Api-Key` | `POST /service/bom` and `POST /service/requirements` with the request and the snapshot (AI05) |
| Back-End Application to Database         | Mongoose / TCP      | Reads and writes                                        |
| Back-End Application to Cache            | RESP / TCP          | Reads and invalidates cached entries                    |
| Back-End Application to Mail Server      | SMTP                | Sends activation and password-recovery e-mails          |
| Back-End Application to External Identity Provider | OIDC / HTTPS | Authorization code flow with PKCE and validation of the ID token |

### Level 2 Process View

This view shows the interactions between the containers when a forecast is executed through the AI requirements planning (Sprint 2, WEB07). The Manager chooses the forecast version and the supplier scenario; without them, the back end uses the most recently created active ones. The full flow, with its components and error cases, is in [UC9 - Execute Forecast](../flows/ai-planning/execute-forecast.md).

```mermaid
%%{init: {'theme':'base','themeVariables':{'actorBkg':'#438dd5','actorBorder':'#3c7fc0','actorTextColor':'#ffffff','actorLineColor':'#888888','signalColor':'#444444','signalTextColor':'#333333','noteBkgColor':'#ffffff'}}}%%
sequenceDiagram
    autonumber

    actor manager as LaPrizza Manager<br/>[Person]
    participant spa as Web Application<br/>[Container: React, Vite]
    participant backend as Back-End Application<br/>[Container: Node.js, Express]
    participant db as Database<br/>[Container: MongoDB]
    participant ai as AI Scheduling Module<br/>[Container: SWI-Prolog]

    manager->>spa: Chooses the forecast version, the supplier<br/>scenario and the AI scenario, and executes
    spa->>backend: POST /api/v2/planning/requirements
    backend->>db: Reads the AI scenario, catalogue and BOM, stock,<br/>chosen forecast and supplier scenario
    db-->>backend: Returns the required business data
    backend->>backend: Builds the snapshot<br/>(snapshot id, BOM version, input versions)
    backend->>ai: POST /service/requirements<br/>(X-Api-Key, request and snapshot)
    ai->>ai: Executes the Prolog rules<br/>to calculate the planning
    ai-->>backend: Returns the requirements, the purchase<br/>plan and the warnings
    backend->>db: Saves the planning run with its input versions<br/>(stock is never changed)
    backend-->>spa: Returns 200 OK<br/>with the result and the run id
    spa-->>manager: Displays the daily needs, the purchase<br/>plan, the unmet needs and the warnings
```

#### Interaction Steps

| Step | From                 | To                   | Interaction                                                                 |
| :--: | :------------------- | :------------------- | :-------------------------------------------------------------------------- |
|  1   | LaPrizza Manager     | Web Application      | Chooses the forecast version, the supplier scenario, the AI scenario and the stock mode on the AI page, and executes |
|  2   | Web Application      | Back-End Application | `POST /api/v2/planning/requirements` with `{ scenarioId, stockMode, forecastId?, supplierScenarioId? }` (`/api/v1` is a deprecated alias) |
|  3   | Back-End Application | Database             | Reads the AI scenario, the catalogue and BOM, the stock (live, or the AI scenario's own stock), the chosen forecast and supplier scenario (the most recent active ones when no id is given) |
|  4   | Database             | Back-End Application | Returns the required business data                                          |
|  5   | Back-End Application | Back-End Application | Builds the snapshot: content hash (`snapshotId`), BOM version and the versions of the forecast and supplier scenario |
|  6   | Back-End Application | AI Scheduling Module | `POST /service/requirements` with the service key (`X-Api-Key`, never the user's token) and `{ request, snapshot }`; waits at most 15 s |
|  7   | AI Scheduling Module | AI Scheduling Module | Executes the Prolog rules that calculate the planning                       |
|  8   | AI Scheduling Module | Back-End Application | Returns the daily requirements, production, purchase plan by supplier, unmet needs and warnings (422 when data is missing) |
|  9   | Back-End Application | Database             | Saves the planning run with the versions of its inputs; stock and purchase orders are never changed, and a failure saves nothing |
|  10  | Back-End Application | Web Application      | Returns `200 OK` with the result and the `runId`                            |
|  11  | Web Application      | LaPrizza Manager     | Displays the daily needs, the purchase plan with suppliers and delivery dates, the unmet needs and the warnings |


### Level 2 Development View

This view demonstrates the dependencies between each module of the system.

```mermaid
flowchart TB
    subgraph laprizza["LaPrizza Information System [System]&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;"]
        webApp["<b>Web Application</b><br/>[Container: React, Vite, React Three Fiber]<br/>SPA user interface,<br/>including the 3D kitchen viewer."]
        backend["<b>Back-End Application</b><br/>[Container: Node.js, Express]<br/>REST APIs and business logic."]
        ai["<b>AI Scheduling Module</b><br/>[Container: SWI-Prolog]<br/>Calculates the BOM and<br/>the requirements planning."]
        db[("<b>Database</b><br/>[Container: MongoDB]<br/>Persists business data.")]
        cache[("<b>Cache</b><br/>[Container: Redis]<br/>Optional cache.")]
        mail["<b>Mail Server</b><br/>[Container: Mailpit]<br/>Receives e-mails."]
    end

    webApp -.->|"uses"| backend
    backend -.->|"uses"| ai
    backend -.->|"uses"| db
    backend -.->|"uses"| cache
    backend -.->|"uses"| mail
    ai -.->|"uses (pull path only)"| backend

    classDef container fill:#438dd5,stroke:#3c7fc0,color:#fff
    class webApp,backend,ai,db,cache,mail container
    style laprizza fill:none,stroke:#888,stroke-dasharray:5 5
```

#### Element Catalogue

| Element              | Type      | Responsibility                                                                                  | May Use                                  |
| :------------------- | :-------- | :---------------------------------------------------------------------------------------------- | :--------------------------------------- |
| Web Application      | Container | Provides the main SPA user interface, including the 3D kitchen viewer                          | Back-End Application                     |
| Back-End Application | Container | Exposes the REST API under `/api/v2` (`/api/v1` deprecated), enforces the business rules, builds the planning snapshot and persists the business data | AI Scheduling Module, Database, Cache, Mail Server |
| AI Scheduling Module | Container | Calculates the Bill of Materials (BOM) and the requirements planning with supplier selection   | Back-End Application, only on the pull path (`GET /ai-data/snapshot` with the Manager token, AI01); the back end path (AI05) needs nothing |
| Database             | Container | Persistent store of the business data                                                           | nothing                                  |
| Cache                | Container | Optional cache of frequent reads                                                                | nothing                                  |
| Mail Server          | Container | Receives the e-mails sent by the back end                                                       | nothing                                  |

#### Constraints

- A container may only use the containers listed in its "May Use" column.
- The Web Application, including its 3D viewer, accesses the business data only through the REST API of the Back-End Application.
- The Database, the Cache and the Mail Server are accessed only by the Back-End Application.
- The AI Scheduling Module is called only by the Back-End Application (`/service/*`, with the service key) or, on the pull path, by a Manager through its own HTTP routes; it never accesses the Database ([ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md)).
- The 3D viewer of the Web Application loads the assets referenced by a kitchen configuration directly from their URL/URIs, without going through the Back-End Application ([ADR-0026](../adr/0026-asset-references-strategy.md)).

### Level 2 Physical View

This view shows where the containers run in **production** (Sprint 2), as configured in [Production Environment](../sys-admin/production-environment.md). The 3D kitchen viewer is part of the SPA bundle, so it runs in the browser inside the Web Application.

```mermaid
flowchart TB
    subgraph client["<b>Client Device</b> [Desktop / Mobile]"]
        subgraph browser["<b>Web Browser</b> [Chrome, Firefox, Safari]"]
            spa["<b>Web Application</b><br/>[Container: React, Vite, React Three Fiber]<br/>Runs the SPA, including<br/>the 3D kitchen viewer."]
        end
    end

    gate["<b>DEI Gateway</b><br/>[Deployment node: vs-gate.dei.isep.ipp.pt:10944]<br/>Terminates HTTPS and forwards HTTP."]

    subgraph vm["<b>Production VM</b> [vs944, Ubuntu 24.04]"]
        nginx["<b>Reverse Proxy</b><br/>[nginx 1.24, port 2226]<br/>Serves the SPA files and proxies /api."]
        subgraph node["<b>Node.js Runtime</b> [Node.js 24, systemd: laprizza-api]"]
            backend["<b>Back-End Application</b><br/>[Container: Node.js, Express]<br/>127.0.0.1:3000"]
        end
        subgraph prolog["<b>Prolog Runtime</b> [SWI-Prolog 9, systemd: laprizza-ai]"]
            ai["<b>AI Scheduling Module</b><br/>[Container: SWI-Prolog]<br/>127.0.0.1:5000"]
        end
        mail["<b>Mail Server</b><br/>[Container: Mailpit, systemd]<br/>127.0.0.1:1025 (SMTP)"]
    end

    subgraph dbsrv["<b>Database Server</b> [DEI internal network, 10.9.22.16]"]
        db[("<b>Database</b><br/>[Container: MongoDB 9, standalone]<br/>laprizza_prod")]
    end

    assets["<b>Asset Host</b><br/>[External System]"]
    idp["<b>External Identity Provider</b><br/>[External System]"]

    spa -->|"HTTPS"| gate
    gate -->|"HTTP"| nginx
    nginx -->|"/api, HTTP"| backend
    backend -->|"JSON/HTTP, X-Api-Key"| ai
    backend -->|"SMTP"| mail
    backend -->|"Mongoose/TCP 27017"| db
    backend -->|"OIDC/HTTPS"| idp
    spa -->|"HTTPS"| assets

    classDef container fill:#438dd5,stroke:#3c7fc0,color:#fff
    classDef node fill:#ffffff,stroke:#5d9fd8,color:#000
    classDef external fill:#999999,stroke:#8a8a8a,color:#fff

    class spa,backend,ai,db,mail container
    class gate,nginx node
    class assets,idp external
    style client fill:none,stroke:#888,stroke-dasharray:5 5
    style browser fill:none,stroke:#888,stroke-dasharray:5 5
    style vm fill:none,stroke:#888,stroke-dasharray:5 5
    style node fill:none,stroke:#888,stroke-dasharray:5 5
    style prolog fill:none,stroke:#888,stroke-dasharray:5 5
    style dbsrv fill:none,stroke:#888,stroke-dasharray:5 5
```

#### Element Catalogue

| Element                | Type                  | Responsibility                                                                                         | Technology                  |
| :--------------------- | :-------------------- | :----------------------------------------------------------------------------------------------------- | :-------------------------- |
| Client Device          | Deployment node       | End-user device that runs the browser                                                                  | Desktop / Mobile            |
| Web Browser            | Execution environment | Runs the SPA, including the 3D viewer                                                                  | Chrome, Firefox, Safari     |
| Web Application        | Container             | Runs the SPA user interface, including the 3D kitchen viewer ([ADR-0039](../adr/0039-adoption-of-r3f-for-3d-module-integration.md)) | React, Vite, React Three Fiber |
| DEI Gateway            | Deployment node       | Public entry point: terminates HTTPS and forwards HTTP to the VM; keeps the session cookie `Secure`    | `vs-gate.dei.isep.ipp.pt`   |
| Production VM          | Deployment node       | Runs every application process; only nginx is reachable from outside                                   | Ubuntu 24.04 (`vs944`)      |
| Reverse Proxy          | Execution environment | Serves the compiled SPA and forwards `/api` to the back end on the same origin (no CORS)               | nginx 1.24                  |
| Node.js Runtime        | Execution environment | Runtime of the Back-End Application, managed by systemd (`laprizza-api`)                               | Node.js 24                  |
| Back-End Application   | Container             | REST API (`/api/v2`) and business logic; listens on `127.0.0.1:3000`                                   | Node.js, Express            |
| Prolog Runtime         | Execution environment | Runtime of the AI Scheduling Module, managed by systemd (`laprizza-ai`)                                | SWI-Prolog 9                |
| AI Scheduling Module   | Container             | BOM and requirements planning; listens on `127.0.0.1:5000`, reachable only by the back end             | SWI-Prolog                  |
| Mail Server            | Container             | Receives the activation and recovery e-mails on `127.0.0.1`; no e-mail leaves the VM ([ADR-0024](../adr/0024-e-mail-delivery-with-nodemailer-and-mailpit.md)) | Mailpit                     |
| Database Server        | Deployment node       | MongoDB server of the DEI internal network, shared with staging (separate database and user)           | Linux                       |
| Database               | Container             | Persistent store of the business data; standalone MongoDB, without multi-document transactions         | MongoDB 9 (`laprizza_prod`) |
| Asset Host             | External System       | Serves the 3D models and textures referenced by the kitchen configurations ([ADR-0026](../adr/0026-asset-references-strategy.md)) | HTTPS                       |
| External Identity Provider | External System   | Google and Microsoft sign-in ([ADR-0056](../adr/0056-external-authentication-with-openid-connect.md))  | OIDC                        |

#### Interfaces

| Connector                                     | Protocol                         | Purpose                                                         |
| :-------------------------------------------- | :------------------------------- | :-------------------------------------------------------------- |
| Web Browser to DEI Gateway                    | HTTPS                            | Downloads the SPA and calls `/api/v2`                           |
| DEI Gateway to Reverse Proxy                  | HTTP (VM port 2226)              | Forwards every request; nginx sends `X-Forwarded-Proto: https`  |
| Reverse Proxy to Back-End Application         | HTTP (`127.0.0.1:3000`)          | `/api` requests                                                 |
| Back-End Application to AI Scheduling Module  | JSON/HTTP (`127.0.0.1:5000`), `X-Api-Key` | Planning calculations with the snapshot                |
| Back-End Application to Mail Server           | SMTP (`127.0.0.1:1025`)          | Activation and password-recovery e-mails                        |
| Back-End Application to Database              | Mongoose / TCP (DEI internal network) | Reads and writes                                           |
| Back-End Application to External Identity Provider | OIDC / HTTPS                | External login                                                  |
| Web Application (3D viewer) to Asset Host     | HTTPS                            | Models and textures                                             |

**Staging** uses the same processes on DEI VMs that are reachable only through the ISEP VPN (the back end on `laprizza-backend`, the SPA on the front-end VM), with the network allowlist of [SYS02](../sys-admin/network-access-restriction/network-access-restriction.md) and [SYS03](../sys-admin/allowed-endpoints/allowed-endpoints.md), and the database `laprizza` on the same MongoDB server. The Redis cache is optional and is not configured in production (no `REDIS_URL`, [ADR-0016](../adr/0016-introduce-redis-for-caching.md)).


## Level 3

### Level 3 Logical View - Back-End

This view shows the components of the Back-End Application and how they relate to the other containers.

```mermaid
%%{init: {'flowchart': {'nodeSpacing': 20, 'rankSpacing': 35, 'padding': 8}}}%%
flowchart TB
    webApp["<b>Web Application</b><br/>[Container: React]<br/>Consumes REST APIs."]

    subgraph backend["Back-End Application [Container]&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;"]
        api["<b>API Router & Middleware</b><br/>[Component: Express Router]<br/>Handles HTTP routing, API versions,<br/>JWT verification, Joi validation,<br/>permissions and rate limiting."]

        subgraph features["Feature Modules [Service & Controller]"]
            auth["<b>Auth Module</b><br/>Local and external login, sessions,<br/>activation and password recovery."]
            users["<b>Users & Customers Module</b><br/>Manages users, roles<br/>and customer profiles."]
            products["<b>Products Module</b><br/>Manages products, aggregates,<br/>categories, allergens and catalogue."]
            pizza["<b>Pizza Config Module</b><br/>Manages pizza sizes, component<br/>types, and predefined pizzas."]
            stock["<b>Stock Module</b><br/>Manages inventory quantities<br/>and adjustments."]
            kitchen["<b>Kitchen Configuration Module</b><br/>Manages kitchen and assembly line<br/>configurations and the active layout."]
            planning["<b>Planning Module</b><br/>Forecasts, supplier scenarios,<br/>AI scenarios, snapshot and runs."]
            shared["<b>Shared Resources Module</b><br/>Upload and download of<br/>shared files."]
        end

        domain["<b>Domain Layer</b><br/>[Component: domain rule modules]<br/>Pure validation functions per aggregate,<br/>JSON Schemas and the permission matrix."]
        infra["<b>Infrastructure</b><br/>[Component: Mongoose, clients / mocks in tests]<br/>Repositories, AI service client, cache,<br/>e-mail sender and OIDC client."]
    end

    db[("<b>Database</b><br/>[Container: MongoDB]<br/>Persists data.")]
    ai["<b>AI Scheduling Module</b><br/>[Container: SWI-Prolog]<br/>Provides planning capabilities."]
    cache[("<b>Cache</b><br/>[Container: Redis]<br/>Optional cache.")]
    mail["<b>Mail Server</b><br/>[Container: Mailpit]<br/>Receives e-mails."]
    idp["<b>External Identity Provider</b><br/>[External System]<br/>Google / Microsoft."]

    webApp -->|"Calls<br/>[JSON/HTTPS]"| api
    api -->|"Routes to"| features
    features -->|"Applies rules from"| domain
    features -->|"Uses"| infra
    infra -->|"Reads/Writes<br/>[TCP]"| db
    infra -->|"Requests calculations from<br/>[JSON/HTTP, X-Api-Key]"| ai
    infra -->|"Caches reads in<br/>[RESP/TCP]"| cache
    infra -->|"Sends e-mails to<br/>[SMTP]"| mail
    infra -->|"Validates logins with<br/>[OIDC/HTTPS]"| idp

    classDef person fill:#08427b,stroke:#073b6f,color:#fff
    classDef container fill:#438dd5,stroke:#3c7fc0,color:#fff
    classDef component fill:#85bbf0,stroke:#5d9fd8,color:#000
    classDef external fill:#999999,stroke:#8a8a8a,color:#fff

    class webApp,db,ai,cache,mail container
    class idp external
    class api,auth,users,products,pizza,stock,kitchen,planning,shared,domain,infra component
    style backend fill:none,stroke:#888,stroke-dasharray:5 5
    style features fill:none,stroke:#5d9fd8,stroke-dasharray:3 3
```

#### Element Catalogue

| Element                      | Type      | Responsibility                                                            | Technology            |
| :--------------------------- | :-------- | :------------------------------------------------------------------------ | :-------------------- |
| API Router & Middleware      | Component | Handles HTTP routing and API versions (`/api/v2`, `/api/v1` deprecated), JWT verification, Joi validation, permission checks against the role matrix ([ADR-0053](../adr/0053-permission-based-authorization-matrix.md)) and rate limiting ([ADR-0009](../adr/0009-implement-rate-limiting-policies.md)) | Express Router        |
| Auth Module                  | Component | Local login, sessions with refresh tokens, password recovery, account activation and external login (OIDC) | Service & Controller  |
| Users & Customers Module     | Component | Manages users, roles, role-change records and customer profiles           | Service & Controller  |
| Products Module              | Component | Manages products and their aggregates, categories, allergens, and catalogue | Service & Controller  |
| Pizza Config Module          | Component | Manages pizza sizes, component types, component size configurations and predefined pizzas | Service & Controller  |
| Stock Module                 | Component | Manages inventory quantities and adjustments                              | Service & Controller  |
| Kitchen Configuration Module | Component | Manages kitchen and assembly line configurations, their activation and the active layout | Service & Controller  |
| Planning Module              | Component | Manages forecasts, supplier scenarios and AI scenarios, builds the planning snapshot, calls the AI Scheduling Module and records the planning runs | Service & Controller  |
| Shared Resources Module      | Component | Uploads, lists, downloads and deletes the files of the shared folder      | Service & Controller  |
| Domain Layer                 | Component | Pure business rules with no framework or database dependency: validation functions and value factories per aggregate, the JSON Schemas of the 3D configurations and the permission matrix; plain objects, no domain classes | JavaScript modules, JSON Schema |
| Infrastructure               | Component | Repositories (persistence mapping), AI service client, cache, e-mail sender and OIDC client | Mongoose, `fetch`, ioredis, Nodemailer / mocks |
| Web Application              | Container | External to this view; consumes the REST APIs                             | React, Vite           |
| AI Scheduling Module         | Container | External to this view; provides planning capabilities (detailed in the next view) | SWI-Prolog            |
| Database                     | Container | External to this view; persists the business data                         | MongoDB               |
| Cache                        | Container | External to this view; optional cache of frequent reads                   | Redis                 |
| Mail Server                  | Container | External to this view; receives the e-mails                               | Mailpit               |
| External Identity Provider   | External System | External to this view; authenticates external logins                | OIDC                  |

The eight feature modules are grouped in the diagram because they all relate to the other components in the same way. The components inside the Kitchen Configuration Module are detailed in the [Kitchen Configuration C4 Views](../flows/kitchen-configuration/c4-views.md#level-3-components-of-the-back-end-module); the components used by each use case are listed in the element catalogue of each flow README ([Level 3 Process View](#level-3-process-view)).

#### Interfaces

| Connector                                                    | Protocol          | Purpose                                                          |
| :----------------------------------------------------------- | :---------------- | :--------------------------------------------------------------- |
| Web Application to API Router & Middleware                   | JSON/HTTPS (REST) | Calls the `/api/v2` endpoints, including the active kitchen configuration for the 3D viewer |
| API Router & Middleware to each feature module               | In-process        | Routes the validated, authorized request to the module           |
| Each feature module to Domain Layer                          | In-process        | Applies the business rules and domain validations                |
| Each feature module to Infrastructure                        | In-process        | Reads and writes persisted data and calls the external services  |
| Infrastructure to Database                                   | TCP               | Reads and writes; standalone MongoDB without multi-document transactions: the activation of a kitchen configuration uses ordered updates with compensation, guarded by a partial unique index ([ADR-0028](../adr/0028-atomic-activation-strategy.md)) |
| Infrastructure to AI Scheduling Module                       | JSON/HTTP, `X-Api-Key` | `POST /service/bom` and `POST /service/requirements` with the request and the snapshot; timeout of 15 s |
| Infrastructure to Cache                                      | RESP / TCP        | Reads, writes and invalidates cached entries by namespace        |
| Infrastructure to Mail Server                                | SMTP              | Sends activation and password-recovery e-mails                   |
| Infrastructure to External Identity Provider                 | OIDC / HTTPS      | Authorization code flow with PKCE and ID token validation        |

### Level 3 Logical View - Web Application

This view shows the components of the Web Application, including the 3D kitchen viewer, and how they relate to the other containers.

```mermaid
flowchart TB
    user(["<b>System User</b><br/>[Person]"])

    subgraph spa["Web Application [Container: React, Vite, React Three Fiber]"]
        shell["<b>App Shell & Router</b><br/>[Component: React Router]<br/>Layout, routes and lazy loading<br/>of the feature pages."]
        registry["<b>Feature Registry</b><br/>[Component: Page catalogue]<br/>Path, permission and loader<br/>of every page; feeds the menu."]
        guard["<b>Session & Route Guard</b><br/>[Component: Session management]<br/>Session, refresh, permissions<br/>of the session and RequireAuth."]
        pages["<b>Feature Pages</b><br/>[Component: React pages]<br/>Allergens, predefined pizzas, AI,<br/>shared resources, users, ..."]
        viewer["<b>3D Kitchen Viewer</b><br/>[Component: React Three Fiber scene]<br/>React Three Fiber scene of the active kitchen."]
        client["<b>API Client</b><br/>[Component: HTTP client, React Query]<br/>HTTP client, generated hooks (Orval),<br/>error normalization and cache."]
        common["<b>Shared UI</b><br/>[Component: Shared React components]<br/>Translations, form validation,<br/>toasts and confirmations."]
    end

    backend["<b>Back-End Application</b><br/>[Container: Node.js, Express]"]
    assets["<b>Asset Host</b><br/>[External System]"]

    user -->|"Uses<br/>[HTTPS]"| shell
    shell -->|"Reads routes from"| registry
    shell -->|"Protects routes with"| guard
    shell -->|"Renders"| pages
    pages -->|"Embeds (visualization page)"| viewer
    pages -->|"Uses"| common
    pages -->|"Calls"| client
    viewer -->|"Calls"| client
    guard -->|"Calls /auth"| client
    client -->|"JSON/HTTPS, /api/v2"| backend
    viewer -->|"Loads models and textures<br/>[HTTPS]"| assets

    classDef person fill:#08427b,stroke:#073b6f,color:#fff
    classDef container fill:#438dd5,stroke:#3c7fc0,color:#fff
    classDef component fill:#85bbf0,stroke:#5d9fd8,color:#000
    classDef external fill:#999999,stroke:#8a8a8a,color:#fff

    class user person
    class backend container
    class assets external
    class shell,registry,guard,pages,viewer,client,common component
    style spa fill:none,stroke:#888,stroke-dasharray:5 5
```

#### Element Catalogue

| Element              | Type      | Responsibility                                                                                                         | Technology                          |
| :------------------- | :-------- | :--------------------------------------------------------------------------------------------------------------------- | :---------------------------------- |
| App Shell & Router   | Component | Starts the application (query client, session, i18n, theme), defines the routes and loads each page only when it is opened | React, React Router, `lazy`         |
| Feature Registry     | Component | Declares every page once: path, label, whether it needs a session, the permission it needs and how it is loaded; the menu and the route guard read it ([ADR-0054](../adr/0054-permission-driven-navigation-in-the-web-application.md)) | JavaScript module                   |
| Session & Route Guard| Component | Keeps the session, refreshes the access token, exposes the permissions of the session to the pages and blocks the pages the user may not open ([ADR-0043](../adr/0043-secure-session-handling-in-the-api-and-the-spa.md)) | React hooks, stores                 |
| Feature Pages        | Component | One component per page: lists, forms, details and the AI page (WEB07)                                | React                               |
| 3D Kitchen Viewer    | Component | Fetches the active kitchen configuration and its assembly line, and renders them with lighting, shadows, textures and camera controls (VIS02-VIS07) ([ADR-0039](../adr/0039-adoption-of-r3f-for-3d-module-integration.md), [ADR-0044](../adr/0044-scene-lighting-setup.md), [ADR-0045](../adr/0045-lighting-controls-with-lil-gui.md), [ADR-0050](../adr/0050-perspective-camera-controls-with-limits-derived-from-the-kitchen.md)) | React Three Fiber, drei, Three.js, lil-gui |
| API Client           | Component | The only way to the back end: base URL `/api/v2`, timeouts, error normalization, hooks generated from the OpenAPI contract and request cache ([ADR-0010](../adr/0010-generate-dynamic-http-client-with-orval.md)) | `fetch`, Orval, React Query         |
| Shared UI            | Component | Translations (EN/PT, [ADR-0019](../adr/0019-internationalization-of-the-web-application-%28english-and-portuguese%29.md)), client-side form checks, toasts, confirmation dialogs and common widgets ([ADR-0055](../adr/0055-ui-consistency-and-input-validation-after-the-sprint-2-review.md)) | react-i18next, React                |
| Back-End Application | Container | External to this view; REST API                                                                                        | Node.js, Express                    |
| Asset Host           | External System | External to this view; 3D models and textures                                                                    | HTTPS                               |

#### Interfaces

| Connector                              | Protocol          | Purpose                                                              |
| :------------------------------------- | :---------------- | :------------------------------------------------------------------- |
| API Client to Back-End Application     | JSON/HTTPS (REST) | Every call of the SPA, including the 3D viewer, under `/api/v2`      |
| 3D Kitchen Viewer to Asset Host        | HTTPS             | Models and textures referenced by URL/URI ([ADR-0026](../adr/0026-asset-references-strategy.md)) |
| Feature Pages and 3D Kitchen Viewer to API Client | In-process | Generated hooks and API modules                                  |
| App Shell to Session & Route Guard     | In-process        | Access rule of each route, from the Feature Registry                 |

### Level 3 Logical View - AI Scheduling Module

This view shows the components of the AI Scheduling Module and how they relate to the Back-End Application. Each component has one responsibility: communication (HTTP Server), data representation and validation (Knowledge Base) and domain logic (BOM and Requirements).

```mermaid
flowchart TB
    backend["<b>Back-End Application</b><br/>[Container: Node.js, Express]<br/>Builds the snapshot and<br/>requests the calculations."]
    manager(["<b>LaPrizza Manager</b><br/>[Person]<br/>Pull path only (AI01 demo)."])

    subgraph ai["AI Scheduling Module [Container: SWI-Prolog]"]
        server["<b>HTTP Server</b><br/>[Component: SWI-Prolog HTTP server]<br/>Routes, service key, request<br/>validation and JSON errors."]
        kb["<b>Knowledge Base</b><br/>[Component: Prolog fact base]<br/>Validates the snapshot, loads it<br/>as facts and clears them after use."]
        bom["<b>BOM</b><br/>[Component: Prolog rules]<br/>Expands the orders through the BOM<br/>and compares with the stock."]
        req["<b>Requirements</b><br/>[Component: Prolog rules]<br/>Daily net needs of the forecast<br/>and purchase plan by supplier."]
    end

    backend -->|"POST /service/bom, /service/requirements<br/>[JSON/HTTP, X-Api-Key]"| server
    manager -->|"POST /bom, /requirements<br/>[JSON/HTTP, Bearer token]"| server
    server -->|"GET /ai-data/snapshot (pull path)<br/>[JSON/HTTP, Bearer token]"| backend
    server -->|"Loads the snapshot and<br/>runs one calculation"| kb
    kb -->|"Calculates the BOM"| bom
    kb -->|"Calculates the requirements"| req
    req -->|"Reuses the BOM expansion"| bom

    classDef person fill:#08427b,stroke:#073b6f,color:#fff
    classDef container fill:#438dd5,stroke:#3c7fc0,color:#fff
    classDef component fill:#85bbf0,stroke:#5d9fd8,color:#000

    class manager person
    class backend container
    class server,kb,bom,req component
    style ai fill:none,stroke:#888,stroke-dasharray:5 5
```

#### Element Catalogue

| Element              | Type      | Responsibility                                                                                                       | Technology                   |
| :------------------- | :-------- | :------------------------------------------------------------------------------------------------------------------- | :--------------------------- |
| HTTP Server          | Component | Listens only on `127.0.0.1`; checks the service key (`/service/*`) or forwards the Manager token (pull path); validates `scenarioId` and `stockMode`; maps errors to the back end's JSON format (400, 401, 404, 405, 422, 503, 504) | SWI-Prolog HTTP |
| Knowledge Base       | Component | Validates the whole snapshot and loads it as facts in one step, runs the calculation and clears the facts; a mutex serializes the calculations ([ADR-0021](../adr/0021-knowledge-base-loaded-per-calculation.md)) | SWI-Prolog module  |
| BOM                  | Component | Expands the order lines through the BOM, uses the aggregate stock first and expands only what is missing of a produced aggregate ([ADR-0040](../adr/0040-product-aggregates-and-stock-first-bom-expansion.md)); returns items, shortages, production and warnings, or `invalid_data` | SWI-Prolog module |
| Requirements         | Component | Derives the daily net needs of the forecast through the BOM and the stock, and allocates them to the cheapest on-time offer, then the earliest late one ([ADR-0058](../adr/0058-requirements-planning-with-chronological-net-needs-and-on-time-cheapest-supplier.md)) | SWI-Prolog module |
| Back-End Application | Container | External to this view; builds the snapshot and calls the service routes                                                | Node.js, Express             |
| LaPrizza Manager     | Person    | External to this view; calls the pull routes directly with a token (AI01 demonstration)                                | -                            |

#### Interfaces

| Interface                                   | Provided by | Required by          | Purpose                                                          |
| :------------------------------------------ | :---------- | :------------------- | :--------------------------------------------------------------- |
| `POST /service/bom`, `POST /service/requirements` | HTTP Server | Back-End Application | Calculation with the snapshot in the body (push, AI05); contract in [AI Service Interface](../flows/ai-service-access/service-interface.md) |
| `POST /bom`, `POST /requirements`           | HTTP Server | LaPrizza Manager     | Calculation that fetches the snapshot from the back end (pull, AI01) |
| `GET /health`                               | HTTP Server | Operations           | Liveness check; never calls the back end                         |
| `GET /ai-data/snapshot`                     | Back-End Application | HTTP Server | Snapshot of the scenario (pull path only), [ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md) |
| Load and calculate                          | Knowledge Base | HTTP Server       | Loads the snapshot, runs a calculation and clears the facts      |
| BOM calculation, requirements calculation  | BOM, Requirements | Knowledge Base | The calculations                                                 |


### Level 3 Development View - Back-End

This view shows how each module is decomposed into elements.

```mermaid
flowchart LR
    subgraph backend["Back-End Application [Container: Node.js, Express] - src/&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;"]
        subgraph api["<b>api</b> [Module]"]
            Routes["<b>Routes</b><br/>[Element: api]<br/>Map the HTTP endpoints under<br/>/api/v2 (and /api/v1, deprecated)<br/>to the controllers."]
            Controllers["<b>Controllers</b><br/>[Element: api]<br/>Receive requests, invoke the use cases<br/>and build the HTTP responses."]
            AuthMiddleware["<b>Authorization Middleware</b><br/>[Element: api]<br/>Verifies the JWT and checks the<br/>permission of the route."]
        end
        subgraph app["<b>application</b> [Module]"]
            UseCases["<b>Use Cases</b><br/>[Element: application]<br/>Implement each use case, coordinating<br/>domain rules and injected repositories."]
            DTOs["<b>DTO Mappers</b><br/>[Element: application]<br/>Map stored documents to the<br/>data returned by the API."]
        end
        subgraph dom["<b>domain</b> [Module]"]
            Rules["<b>Aggregate Rules</b><br/>[Element: domain]<br/>Validation functions and value<br/>factories per aggregate."]
            Schemas["<b>Configuration Schemas</b><br/>[Element: domain]<br/>JSON Schemas of the kitchen and<br/>assembly line configurations."]
            Permissions["<b>Permission Matrix</b><br/>[Element: domain]<br/>Roles, permissions and the<br/>shared material and spatial rules."]
        end
        subgraph infra["<b>infrastructure</b> [Module]"]
            RepoImpl["<b>Repositories</b><br/>[Element: infrastructure]<br/>Read and write the aggregates;<br/>injected into the use cases."]
            PasswordHasher["<b>Password Hasher</b><br/>[Element: infrastructure]<br/>Secures user passwords<br/>using the Argon2 algorithm."]
            TokenService["<b>Token Service</b><br/>[Element: infrastructure]<br/>Generates and validates JWTs<br/>for authenticated sessions."]
            Mongo["<b>MongoDB Persistence</b><br/>[Element: infrastructure]<br/>Database connection, schemas<br/>and document mapping."]
            Migrations["<b>Migrations & Seed</b><br/>[Element: infrastructure]<br/>Evolve the database structures<br/>and load the initial data."]
            Config["<b>Config</b><br/>[Element: infrastructure]<br/>Environment and secrets."]
            AiClient["<b>AI Service Client</b><br/>[Element: infrastructure]<br/>Calls the AI Scheduling Module<br/>with the service key."]
            Cache["<b>Cache</b><br/>[Element: infrastructure]<br/>Cache-aside over Redis,<br/>invalidated by namespace."]
            Email["<b>E-mail Sender</b><br/>[Element: infrastructure]<br/>Sends e-mails through SMTP."]
            Oidc["<b>OIDC Client</b><br/>[Element: infrastructure]<br/>External login with Google<br/>and Microsoft."]
        end
    end

    api -.->|"imports"| app
    api -.->|"wires dependencies from"| infra
    app -.->|"imports"| dom
    app -.->|"imports default<br/>implementations from"| infra
    infra -.->|"imports enums from"| dom

    classDef person fill:#08427b,stroke:#073b6f,color:#fff
    classDef container fill:#438dd5,stroke:#3c7fc0,color:#fff
    classDef component fill:#85bbf0,stroke:#5d9fd8,color:#000
    classDef iface fill:#fff,stroke:#5d9fd8,color:#000

    class Routes,Controllers,AuthMiddleware,UseCases,DTOs,Rules,Schemas,Permissions,RepoImpl,PasswordHasher,TokenService,Mongo,Migrations,Config,AiClient,Cache,Email,Oidc component
    style backend fill:none,stroke:#888,stroke-dasharray:5 5
    style api fill:none,stroke:#888,stroke-dasharray:5 5
    style app fill:none,stroke:#888,stroke-dasharray:5 5
    style dom fill:none,stroke:#888,stroke-dasharray:5 5
    style infra fill:none,stroke:#888,stroke-dasharray:5 5
```

#### Element Catalogue

|       Module       | Element                    | Responsibility                                                                                      |
| :----------------: | :------------------------- | :-------------------------------------------------------------------------------------------------- |
|      **api**       |                            | Entry point of the back-end for HTTP clients                                                        |
|                    | Routes                     | Map the HTTP endpoints under `/api/v2` (and the deprecated `/api/v1` alias) to the controllers      |
|                    | Controllers                | Receive requests, invoke the use cases and build the HTTP responses and status codes                |
|                    | Authorization Middleware   | Intercepts requests to protected routes, verifying the JWT and checking the permission of the route against the role matrix ([ADR-0053](../adr/0053-permission-based-authorization-matrix.md)) |
|  **application**   |                            | Orchestrates the business functionality                                                             |
|                    | Use Cases                  | Implement each use case, coordinating the domain rules and the repositories received as parameters  |
|                    | DTO Mappers                | Map the stored documents to the data returned by the API, so internal fields are not exposed to clients |
|     **domain**     |                            | Business knowledge, independent of frameworks and persistence                                       |
|                    | Aggregate Rules            | One module per aggregate with pure validation functions and value factories; they work on plain objects, have no framework or database dependency and report violations with a domain error |
|                    | Configuration Schemas      | JSON Schemas of the kitchen and assembly line configurations, checked before the domain rules |
|                    | Permission Matrix          | Roles and the permissions of each role ([ADR-0053](../adr/0053-permission-based-authorization-matrix.md)), plus the material and spatial rules shared by several aggregates |
| **infrastructure** |                            | Technical implementations that support the other modules                                            |
|                    | Repositories               | Read and write the aggregates through Mongoose; passed to the use cases as parameters               |
|                    | MongoDB Persistence        | Database connection, document schemas and mapping between documents and domain objects              |
|                    | Password Hasher            | Secures user passwords using the Argon2 algorithm                                                   |
|                    | Token Service              | Generates and validates JSON Web Tokens (JWT) for authenticated sessions                            |
|                    | Migrations & Seed          | Evolves the database structures and loads the initial reproducible data                             |
|                    | Config                     | Environment configuration and secrets used by the infrastructure                                    |
|                    | AI Service Client          | Calls `POST /service/{kind}` of the AI Scheduling Module with the service key and a timeout, and maps its answers to 200, 422, 503 or 504 |
|                    | Cache                      | Cache-aside over Redis with a TTL, invalidated by namespace on writes; disabled without `REDIS_URL` ([ADR-0016](../adr/0016-introduce-redis-for-caching.md)) |
|                    | E-mail Sender              | Sends the activation and password-recovery e-mails through SMTP ([ADR-0024](../adr/0024-e-mail-delivery-with-nodemailer-and-mailpit.md)) |
|                    | OIDC Client                | Authorization code flow with PKCE against Google and Microsoft ([ADR-0056](../adr/0056-external-authentication-with-openid-connect.md)) |

**Difference from [ADR-0001](../adr/0001-layered-domain-driven-design-%28ddd%29-architecture.md).** The domain depends on nothing, as decided. The inversion of the dependency on persistence is done by **parameter injection**, not by interface files in the domain, because JavaScript has no interfaces: each use case receives its repositories as parameters (for example `listConfigurations(kitchenRepo = defaultKitchenRepo)`, or `createPlanningService({ loadSnapshot, aiServiceClient, planningRunRepository })`). The default value is the Mongoose implementation, so the application module imports it; the tests pass mocks instead ([ADR-0033](../adr/0033-mock-based-unit-testing.md)). The `api` module is the composition root of the modules that need wiring (authentication, AI data and planning), so it also imports infrastructure. A few infrastructure models import enums from the domain (roles, account status).



### Level 3 Development View - Web Application

This view shows how the code of the Web Application is decomposed into modules and which module may use which. The pages are organized by feature ([ADR-0007](../adr/0007-web-application-%28spa%29-technology-and-structure.md)); the dependencies below are the ones found in the imports of the code.

```mermaid
flowchart LR
    subgraph web["Web Application [Container: React, Vite, React Three Fiber]"]
        subgraph entry["<b>entry</b> [Module]"]
            Boot["<b>Bootstrap & Routes</b><br/>[Element: entry]<br/>Starts the providers and<br/>builds the routes."]
        end
        subgraph features["<b>features</b> [Module]"]
            Registry["<b>Feature Registry</b><br/>[Element: features]<br/>Path, permission and lazy<br/>loader of every page."]
            Pages["<b>Feature Folders</b><br/>[Element: features]<br/>Page, form, detail, API module<br/>and error mapping of each page."]
            Viewer["<b>3D Viewer</b><br/>[Element: features]<br/>React Three Fiber scene of<br/>the active kitchen."]
        end
        subgraph shared["<b>shared</b> [Module]"]
            Http["<b>HTTP Client</b><br/>[Element: shared]<br/>Base URL, timeouts, errors<br/>and the query client."]
            Auth["<b>Session & Guard</b><br/>[Element: shared]<br/>Session, refresh, permissions<br/>and the route guard."]
            Ui["<b>UI, Forms & Feedback</b><br/>[Element: shared]<br/>Layout, widgets, validation,<br/>toasts and translations."]
        end
        subgraph api["<b>api</b> [Module]"]
            Generated["<b>Generated Client</b><br/>[Element: api]<br/>Hooks and types generated<br/>from the OpenAPI contract."]
            Mutator["<b>Client Adapter</b><br/>[Element: api]<br/>Sends the generated calls<br/>through the HTTP Client."]
        end
    end

    entry -.->|"imports"| Registry
    entry -.->|"imports"| shared
    Registry -.->|"lazy import"| Pages
    Registry -.->|"lazy import"| Viewer
    Pages -.->|"imports"| shared
    Pages -.->|"imports"| Generated
    Pages -.->|"imports (exceptions)"| Pages
    Viewer -.->|"imports"| shared
    Generated -.->|"imports"| Mutator
    Mutator -.->|"imports"| Http
    Ui -.->|"imports (menu, breadcrumbs)"| Registry

    classDef component fill:#85bbf0,stroke:#5d9fd8,color:#000

    class Boot,Registry,Pages,Viewer,Http,Auth,Ui,Generated,Mutator component
    style web fill:none,stroke:#888,stroke-dasharray:5 5
    style entry fill:none,stroke:#888,stroke-dasharray:5 5
    style features fill:none,stroke:#888,stroke-dasharray:5 5
    style shared fill:none,stroke:#888,stroke-dasharray:5 5
    style api fill:none,stroke:#888,stroke-dasharray:5 5
```

#### Element Catalogue

|   Module     | Element              | Responsibility                                                                                                                         |
| :----------: | :------------------- | :------------------------------------------------------------------------------------------------------------------------------------- |
| **entry**    |                      | Starting point of the SPA                                                                                                              |
|              | Bootstrap & Routes   | Starts the query client, the session, the translations and the theme, and builds one route per page of the Feature Registry, each one behind the route guard |
| **features** |                      | One folder per page, plus the registry                                                                                                 |
|              | Feature Registry     | Declares the 23 pages (path, label, whether a session is needed, permission and lazy loader) and builds the menu from them ([ADR-0054](../adr/0054-permission-driven-navigation-in-the-web-application.md)) |
|              | Feature Folders      | One folder per page with its page, form, detail, API module and error mapping; the AI page (WEB07) has its own sub-folders for forecasts, suppliers, planning, runs and the parts they share |
|              | 3D Viewer            | Scene, lighting, controls, camera, models and textures of the kitchen, and the viewer that fetches the active configuration (VIS02-VIS07) |
| **shared**   |                      | Code used by every feature; holds no page                                                                                              |
|              | HTTP Client          | Base URL `/api/v2`, timeouts, normalized API errors, the query client and cache invalidation                                           |
|              | Session & Guard      | Session store, token refresh, permissions of the session, route guard, and the helpers of external login and account activation       |
|              | UI, Forms & Feedback | Layout, breadcrumbs and common widgets, client-side form validation, toasts and confirmations, translations and theme                 |
| **api**      |                      | Client generated from the contract of the back end                                                                                     |
|              | Generated Client     | Hooks and types generated with Orval from the OpenAPI contract of the back end; regenerated, never edited by hand ([ADR-0010](../adr/0010-generate-dynamic-http-client-with-orval.md)) |
|              | Client Adapter       | The only hand-written element of the module: sends every generated call through the HTTP Client                                         |

#### Constraints

- `entry` imports only the Feature Registry and `shared`; pages are reached only through the lazy loader of the registry, so each page is a separate chunk loaded when it is opened.
- A feature folder imports `shared` and the `api` module. No feature calls the browser HTTP API directly: every request goes through the HTTP Client, so timeouts, `/api/v2` and the error format are the same everywhere.
- The Generated Client is regenerated from the OpenAPI contract and is not edited; its only link to the rest of the code is the Client Adapter.
- `shared` holds no page. **Exception:** the layout and the breadcrumbs of UI, Forms & Feedback read the Feature Registry to build the menu and the breadcrumbs.
- A feature folder may import another feature folder only to reuse a part of a related page. The imports found in the code are:

| From (feature)                | To (feature)                  | What is reused                                              |
| :---------------------------- | :---------------------------- | :---------------------------------------------------------- |
| Kitchen configuration         | Assembly line configuration   | API module, section and picker of the assembly line          |
| Assembly line configuration   | Kitchen configuration         | Configuration form                                          |
| Kitchen configuration         | 3D Viewer                     | The kitchen scene, rendered by the viewer                   |
| 3D Viewer                     | Kitchen configuration         | The viewer, embedded by the visualization page              |
| Products                      | Product size configurations   | Size configurations shown in the product page               |
| Product size configurations   | Products                      | Product references and error mapping                        |
| Catalogue                     | Products                      | Product references                                          |

**Known limitation.** Three pairs of feature folders depend on each other in both directions (kitchen and assembly line configuration, kitchen configuration and 3D viewer, products and size configurations). The application builds and works, but these folders cannot be changed or removed independently. Moving the shared parts to `shared` or merging the pairs would remove the cycles.

### Level 3 Component and Connector View

This view is at Level 3: it shows the interfaces provided and required by the components of the Back-End Application, with the other containers as their clients or providers.

This view shows the interfaces provided and required by the main components of the system.

A circle is an interface provided by the component it is attached to; a dotted arrow means the source component requires that interface.

```mermaid
flowchart LR
    webApp["<b>Web Application</b><br/>[Container: React, Vite, React Three Fiber]<br/>Consumes the provided interfaces."]

    IAuth(("Auth API"))
    IUser(("Users API"))
    ICust(("Customers API"))
    ICat(("Categories API"))
    IProd(("Products API"))
    ICatalogue(("Catalogue API"))
    IPizza(("Pizza API"))
    IStock(("Stock API"))
    IKitchen(("Kitchen API"))
    IPlanning(("Planning API"))
    IShared(("Shared Resources API"))
    IAi(("AI Service API"))

    subgraph backend["Back-End Application [Container: Node.js, Express]"]
        AuthMod["<b>Auth Module</b><br/>[Component: Service & Controller]<br/>Local and external login,<br/>sessions and activation."]
        UsersMod["<b>Users & Customers Module</b><br/>[Component: Service & Controller]<br/>Manages users, roles<br/>and customer profiles."]
        ProdMod["<b>Products Module</b><br/>[Component: Service & Controller]<br/>Manages products, categories,<br/>allergens, and catalogue."]
        PizzaMod["<b>Pizza Config Module</b><br/>[Component: Service & Controller]<br/>Manages pizza sizes, component<br/>types, and predefined pizzas."]
        StockMod["<b>Stock Module</b><br/>[Component: Service & Controller]<br/>Manages inventory quantities<br/>and adjustments."]
        KitchenMod["<b>Kitchen Configuration Module</b><br/>[Component: Service & Controller]<br/>Kitchen and assembly line<br/>configurations and the active layout."]
        PlanningMod["<b>Planning Module</b><br/>[Component: Service & Controller]<br/>Forecasts, supplier scenarios,<br/>snapshot and planning runs."]
        SharedMod["<b>Shared Resources Module</b><br/>[Component: Service & Controller]<br/>Shared files."]
    end

    ai["<b>AI Scheduling Module</b><br/>[Container: SWI-Prolog]<br/>Provides planning capabilities."]

    IAuth o--- AuthMod
    IUser o--- UsersMod
    ICust o--- UsersMod
    ICat o--- ProdMod
    IProd o--- ProdMod
    ICatalogue o--- ProdMod
    IPizza o--- PizzaMod
    IStock o--- StockMod
    IKitchen o--- KitchenMod
    IPlanning o--- PlanningMod
    IShared o--- SharedMod
    IAi o--- ai

    webApp -.-> IAuth
    webApp -.-> IUser
    webApp -.-> ICust
    webApp -.-> ICat
    webApp -.-> IProd
    webApp -.-> IPizza
    webApp -.-> IStock
    webApp -.-> IKitchen
    webApp -.-> ICatalogue
    webApp -.-> IPlanning
    webApp -.-> IShared
    PlanningMod -.-> IAi

    classDef person fill:#08427b,stroke:#073b6f,color:#fff
    classDef container fill:#438dd5,stroke:#3c7fc0,color:#fff
    classDef component fill:#85bbf0,stroke:#5d9fd8,color:#000
    classDef iface fill:#fff,stroke:#5d9fd8,color:#000

    class webApp,ai container
    class AuthMod,UsersMod,ProdMod,PizzaMod,StockMod,KitchenMod,PlanningMod,SharedMod component
    class IAuth,IUser,ICust,ICat,IProd,ICatalogue,IPizza,IStock,IKitchen,IPlanning,IShared,IAi iface
    style backend fill:none,stroke:#888,stroke-dasharray:5 5
```

#### Element Catalogue

| Element                      | Type      | Provides                                          | Requires                                                         |
| :--------------------------- | :-------- | :------------------------------------------------ | :--------------------------------------------------------------- |
| Auth Module                  | Component | Auth API                                          |                                                                  |
| Users & Customers Module     | Component | Users API, Customers API                          |                                                                  |
| Products Module              | Component | Categories API, Products API, Catalogue API       |                                                                  |
| Pizza Config Module          | Component | Pizza API                                         |                                                                  |
| Stock Module                 | Component | Stock API                                         |                                                                  |
| Kitchen Configuration Module | Component | Kitchen API                                       |                                                                  |
| Planning Module              | Component | Planning API                                      | AI Service API                                                   |
| Shared Resources Module      | Component | Shared Resources API                              |                                                                  |
| AI Scheduling Module         | Container | AI Service API                                    |                                                                  |
| Web Application              | Container |                                                   | Auth, Users, Customers, Categories, Products, Pizza, Stock, Catalogue, Kitchen, Planning and Shared Resources APIs |

#### Interfaces

| Interface            | Provided by                  | Required by                       | Purpose                                                   |
| :------------------- | :--------------------------- | :-------------------------------- | :-------------------------------------------------------- |
| Auth API             | Auth Module                  | Web Application                   | Local and external login, sessions, password recovery, account activation and the permissions of the session (`/auth`) |
| Users API            | Users & Customers Module     | Web Application                   | Management of users, roles and activation invitations     |
| Customers API        | Users & Customers Module     | Web Application                   | Management of customer profiles                           |
| Categories API       | Products Module              | Web Application                   | Management of product categories                          |
| Products API         | Products Module              | Web Application                   | Management of products, product aggregates and allergens  |
| Catalogue API        | Products Module              | Web Application                   | Consultation of the catalogue                             |
| Pizza API            | Pizza Config Module          | Web Application                   | Pizza sizes, component types, component size configurations and predefined pizzas |
| Kitchen API          | Kitchen Configuration Module | Web Application (including the 3D viewer) | Import, activation and consultation of kitchen and assembly line configurations, and the active kitchen layout |
| Stock API            | Stock Module                 | Web Application                   | Inventory quantities and adjustments                      |
| Planning API         | Planning Module              | Web Application                   | Forecasts, supplier scenarios, product export, BOM and requirements executions and the saved runs (`/forecasts`, `/supplier-scenarios`, `/ai-data`, `/planning`) |
| Shared Resources API | Shared Resources Module      | Web Application                   | Upload, list, download and delete shared files            |
| AI Service API       | AI Scheduling Module         | Planning Module                   | `POST /service/bom` and `POST /service/requirements` with the service key; contract in [AI Service Interface](../flows/ai-service-access/service-interface.md) |



### Level 3 Process View

This view shows how the components of the containers interact in each use case. It is documented per aggregate as C4 dynamic diagrams in the `docs/flows` folder, where the README of each aggregate holds the notation key and the element catalogue.

#### Kitchen Configuration Flows

| Use Case                                   | Interaction                                                                                                    | Containers involved                              | ADRs                                |
| :----------------------------------------- | :------------------------------------------------------------------------------------------------------------- | :----------------------------------------------- | :---------------------------------- |
| [UC1 - Create / Import Kitchen Configuration](../flows/kitchen-configuration/create-import-kitchen-configuration.md) | The file is read in the browser and sent as JSON; the structure and the domain rules are validated; the configuration is stored inactive | Web Application, Back-End Application, Database | [ADR-0025](../adr/0025-strorage-model-of-kitchen-configurations.md), [ADR-0026](../adr/0026-asset-references-strategy.md), [ADR-0027](../adr/0027-content-validation-strategy.md), [ADR-0031](../adr/0031-import-approach.md) |
| [UC2 - Activate Kitchen Configuration](../flows/kitchen-configuration/activate-kitchen-configuration.md) | The previous configuration is deactivated and the new one activated, restoring the previous one if the second step fails; a partial unique index keeps at most one active; the 3D viewer is remounted with a new React key | Web Application, Back-End Application, Database | [ADR-0028](../adr/0028-atomic-activation-strategy.md), [ADR-0032](../adr/0032-viewer-reload-mechanism-in-the-frontend.md) |
| [UC3 - Get Active Kitchen Configuration](../flows/kitchen-configuration/get-active-kitchen-configuration.md) | The viewer fetches the active layout and loads its assets by URL/URI; 404 when none is active, with no fallback | Web Application, Back-End Application, Database, Asset Host | [ADR-0026](../adr/0026-asset-references-strategy.md), [ADR-0030](../adr/0030-active-configuration-endpoint-and-no-fallback-policy.md) |

The context, container and component views of the feature, for the Back-End Application module and for the Web Application page, are in the [Kitchen Configuration C4 Views](../flows/kitchen-configuration/c4-views.md).

#### Kitchen Layout Flows

| Use Case | Interaction | Containers involved | ADRs |
| :------- | :---------- | :------------------ | :--- |
| [VIS02 UC1 - View the Kitchen Layout](../flows/kitchen-layout/view-kitchen-layout.md) | The viewer reads the active configuration and draws the floor, the walls and each element at its position, rotation and size, with the furniture model of the element; without an active configuration nothing is drawn | Web Application, Back-End Application, Database | [ADR-0030](../adr/0030-active-configuration-endpoint-and-no-fallback-policy.md), [ADR-0039](../adr/0039-adoption-of-r3f-for-3d-module-integration.md) |

The layout properties, the models of each element and the element catalogue are in the [Kitchen Layout README](../flows/kitchen-layout/README.md).

#### 3D Visualization Flows

These flows run in the browser, inside the Web Application: the 3D Kitchen Viewer and its React Three Fiber components are the participants (C4 dynamic, Level 3), listed in the element catalogue of each README.

| Use Case | Interaction | Containers involved | ADRs |
| :------- | :---------- | :------------------ | :--- |
| [VIS03 UC1 - View the Automated Assembly Line](../flows/assembly-line/view-assembly-line.md) | The viewer reads the assembly line referenced by the active kitchen and places it at the position of the placement; a broken reference is reported, never replaced | Web Application, Back-End Application, Database | [ADR-0042](../adr/0042-assembly-line-referenced-by-kitchen.md) |
| [VIS04 UC1 - View Textured Models](../flows/textures-and-materials/view-textured-models.md) | Every element and the floor are drawn with the textures of their material, loaded from the Asset Host; a missing texture does not break the scene | Web Application, Asset Host | [ADR-0026](../adr/0026-asset-references-strategy.md) |
| [VIS05 UC1 - View Lit Kitchen Scene](../flows/scene-lighting/view-lit-kitchen-scene.md) | The scene is lit by five lights at fixed positions derived from the room, three of them casting shadows | Web Application | [ADR-0044](../adr/0044-scene-lighting-setup.md) |
| [VIS06 UC1-UC4 - Lighting Controls](../flows/scene-lighting/switch-light-on-off.md) | Switch lights on and off, change colour and intensity, adjust the spotlight angle and penumbra, and reset ([UC2](../flows/scene-lighting/change-light-colour-and-intensity.md), [UC3](../flows/scene-lighting/adjust-spotlight-angle-and-penumbra.md), [UC4](../flows/scene-lighting/reset-lighting.md)) | Web Application | [ADR-0045](../adr/0045-lighting-controls-with-lil-gui.md) |
| [VIS07 UC1-UC4 - Camera Interaction](../flows/camera-interaction/pan-camera.md) | Pan, orbit and dolly the perspective camera within limits derived from the kitchen, and reset the view ([UC2](../flows/camera-interaction/orbit-camera.md), [UC3](../flows/camera-interaction/dolly-camera.md), [UC4](../flows/camera-interaction/reset-view.md)) | Web Application | [ADR-0050](../adr/0050-perspective-camera-controls-with-limits-derived-from-the-kitchen.md) |

The rules, the lighting and camera parameters and the element catalogues are in the READMEs of [Assembly Line](../flows/assembly-line/README.md), [Textures and Materials](../flows/textures-and-materials/README.md), [Scene Lighting](../flows/scene-lighting/README.md) and [Camera Interaction](../flows/camera-interaction/README.md).

#### AI Planning Flows

| Use Case | Interaction | Containers involved | ADRs |
| :------- | :---------- | :------------------ | :--- |
| [UC1 - Create Forecast](../flows/ai-planning/create-forecast.md) | The form is checked in the browser; the back end validates with Joi and the forecast rules and assigns the next version of the name | Web Application, Back-End Application, Database | [ADR-0046](../adr/0046-immutable-versioned-forecasts-and-supplier-scenarios.md) |
| [UC2 - List and Consult Forecasts](../flows/ai-planning/list-and-consult-forecasts.md) | Only active versions are listed, grouped by name; the detail comes from the list | Web Application, Back-End Application, Database | [ADR-0046](../adr/0046-immutable-versioned-forecasts-and-supplier-scenarios.md) |
| [UC3 - Edit Forecast (new version)](../flows/ai-planning/edit-forecast.md) | Saving with the same name creates the next version; the edited version is never changed | Web Application, Back-End Application, Database | [ADR-0046](../adr/0046-immutable-versioned-forecasts-and-supplier-scenarios.md), [ADR-0047](../adr/0047-recording-planning-runs-with-their-input-versions.md) |
| [UC4 - Delete (Deactivate) Forecast](../flows/ai-planning/deactivate-forecast.md) | After a confirmation, the forecast is deactivated and kept for the saved runs | Web Application, Back-End Application, Database | [ADR-0046](../adr/0046-immutable-versioned-forecasts-and-supplier-scenarios.md) |
| [UC5 - Export Products](../flows/ai-planning/export-products.md) | The products that can be bought are exported as JSON | Web Application, Back-End Application, Database | [ADR-0048](../adr/0048-supplier-import-with-client-side-checks-and-server-dry-run.md) |
| [UC6 - Import Supplier Scenario](../flows/ai-planning/import-supplier-scenario.md) | Parse and structure checks in the browser, server dry-run, preview, then save on confirmation | Web Application, Back-End Application, Database | [ADR-0046](../adr/0046-immutable-versioned-forecasts-and-supplier-scenarios.md), [ADR-0048](../adr/0048-supplier-import-with-client-side-checks-and-server-dry-run.md) |
| [UC7 - List and Consult Supplier Scenarios](../flows/ai-planning/list-and-consult-supplier-scenarios.md) | Only active versions are listed; offers are shown as simulated, products without offers as "No configured supplier" | Web Application, Back-End Application, Database | [ADR-0046](../adr/0046-immutable-versioned-forecasts-and-supplier-scenarios.md) |
| [UC8 - Deactivate Supplier Scenario](../flows/ai-planning/deactivate-supplier-scenario.md) | After a confirmation, the scenario is deactivated and kept for the saved runs | Web Application, Back-End Application, Database | [ADR-0046](../adr/0046-immutable-versioned-forecasts-and-supplier-scenarios.md) |
| [UC9 - Execute Forecast](../flows/ai-planning/execute-forecast.md) | The back end builds the snapshot, calls the AI Scheduling Module with a service key and saves the run; stock is never changed | Web Application, Back-End Application, Database, AI Scheduling Module | [ADR-0047](../adr/0047-recording-planning-runs-with-their-input-versions.md), [ADR-0049](../adr/0049-synchronous-ai-execution-with-duplicate-submission-guard.md) |
| [UC10 - Consult Planning Results](../flows/ai-planning/consult-planning-results.md) | Saved runs are listed with the versions of their inputs; one run is opened with its full plan | Web Application, Back-End Application, Database | [ADR-0047](../adr/0047-recording-planning-runs-with-their-input-versions.md) |

The REST API summary, the business rules and the element catalogue of the feature are in the [AI Planning README](../flows/ai-planning/README.md).

#### AI Bill of Materials Flows

| Use Case | Interaction | Containers involved | ADRs |
| :------- | :---------- | :------------------ | :--- |
| [UC1 - Define Product Aggregates](../flows/ai-bill-of-materials/define-product-aggregates.md) | The aggregate is validated with Joi and the domain rules (one level, items active and not pizzas) and saved with the product; the planning caches are invalidated | Back-End Application, Database | [ADR-0040](../adr/0040-product-aggregates-and-stock-first-bom-expansion.md) |
| [UC2 / UC3 - Calculate Bill of Materials](../flows/ai-bill-of-materials/calculate-bill-of-materials.md) | Pull path (AI01): the AI Scheduling Module fetches the scenario snapshot with the Manager token (live or scenario stock), loads it and expands the orders with the aggregate stock first; nothing is written. In the Web Application the same calculation goes through the back end (push path, see [AI Service Access Flows](#ai-service-access-flows)) | AI Scheduling Module, Back-End Application, Database | [ADR-0040](../adr/0040-product-aggregates-and-stock-first-bom-expansion.md), [ADR-0041](../adr/0041-simulated-bom-scenarios-with-selectable-stock-and-a-resettable-demo-seed.md), [ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md) |

The calculation rules, the demonstration scenarios and the element catalogue are in the [AI Bill of Materials README](../flows/ai-bill-of-materials/README.md).

#### AI Requirements Planning Flows

| Use Case | Interaction | Containers involved | ADRs |
| :------- | :---------- | :------------------ | :--- |
| [UC1 / UC3 - Calculate Requirements Planning](../flows/ai-requirements-planning/calculate-requirements-planning.md) | The AI Scheduling Module fetches the scenario snapshot (forecast, supplier scenario, live or scenario stock) with the Manager token, derives the daily needs through the BOM and the stock, and plans the purchases; nothing is written | AI Scheduling Module, Back-End Application, Database | [ADR-0058](../adr/0058-requirements-planning-with-chronological-net-needs-and-on-time-cheapest-supplier.md), [ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md) |
| [UC2 - Select Suppliers](../flows/ai-requirements-planning/select-suppliers.md) | For each product with needs: cheapest on-time offer on a stock-unit price, then the earliest late delivery; limits cumulative, missing limits flagged | AI Scheduling Module | [ADR-0058](../adr/0058-requirements-planning-with-chronological-net-needs-and-on-time-cheapest-supplier.md) |

The calculation and supplier selection rules, a worked example and the element catalogue are in the [AI Requirements Planning README](../flows/ai-requirements-planning/README.md).

#### AI Knowledge Base Flows

| Use Case | Interaction | Containers involved | ADRs |
| :------- | :---------- | :------------------ | :--- |
| [UC1 - Provide Planning Snapshot](../flows/ai-knowledge-base/provide-planning-snapshot.md) | The back end builds the planning snapshot from the current data; the Prolog service fetches it with the Manager token (pull) or receives it from the back end (push) | AI Scheduling Module, Back-End Application, Database | [ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md) |
| [UC2 - Build Knowledge Base](../flows/ai-knowledge-base/build-knowledge-base.md) | The snapshot is validated as a whole and loaded as facts in one transaction, or rejected with 422 | AI Scheduling Module | [ADR-0021](../adr/0021-knowledge-base-loaded-per-calculation.md) |
| [UC3 - Refresh Data per Calculation](../flows/ai-knowledge-base/refresh-per-calculation.md) | Each calculation gets a new snapshot; the knowledge base is serialized by a mutex and cleared after use | Web Application, Back-End Application, Database, AI Scheduling Module | [ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md), [ADR-0021](../adr/0021-knowledge-base-loaded-per-calculation.md) |

The REST API summary, the snapshot format and the facts of the knowledge base are in the [AI Knowledge Base README](../flows/ai-knowledge-base/README.md).

#### AI Service Access Flows

| Use Case | Interaction | Containers involved | ADRs |
| :------- | :---------- | :------------------ | :--- |
| [AI05 UC1 - Calculate Bill of Materials](../flows/ai-service-access/calculate-bom.md) | The Manager executes the BOM in the Web Application; the back end checks `planning:execute`, builds the snapshot, calls `POST /service/bom` with the service key and saves the run | Web Application, Back-End Application, Database, AI Scheduling Module | [ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md), [ADR-0047](../adr/0047-recording-planning-runs-with-their-input-versions.md), [ADR-0049](../adr/0049-synchronous-ai-execution-with-duplicate-submission-guard.md) |
| [AI05 UC4 - Request a Calculation from the AI Service](../flows/ai-service-access/request-calculation.md) | The AI service accepts only the service key on `/service/*`, validates the request and the snapshot, and answers 200, 400, 401 or 422 | Back-End Application, AI Scheduling Module | [ADR-0021](../adr/0021-knowledge-base-loaded-per-calculation.md) |

The contract of the service routes is in [AI Service Interface](../flows/ai-service-access/service-interface.md); the outcomes seen by the Web Application and the element catalogue are in the [AI Service Access README](../flows/ai-service-access/README.md).

#### Authentication and Access Flows

| Feature | Use Cases | ADRs |
| :------ | :-------- | :--- |
| Local authentication (AA01) | [UC1 - Log In with a Local Account](../flows/authentication/local-login.md), [UC2 - End Sessions](../flows/authentication/end-sessions.md), [UC3 - Request Password Recovery](../flows/authentication/request-password-recovery.md), [UC4 - Reset Password](../flows/authentication/reset-password.md), [UC5 - Change Password](../flows/authentication/change-password.md), [UC6 - Create a Local Account](../flows/authentication/create-local-account.md) | [ADR-0012](../adr/0012-implement-refresh-tokens-for-secure-sessions.md), [ADR-0022](../adr/0022-local-login-without-account-enumeration-and-with-progressive-lockout.md), [ADR-0023](../adr/0023-password-recovery-with-single-use-hashed-tokens.md), [ADR-0024](../adr/0024-e-mail-delivery-with-nodemailer-and-mailpit.md) |
| External authentication (AA02) | [External Authentication](../flows/authentication/external-authentication.md) | [ADR-0056](../adr/0056-external-authentication-with-openid-connect.md), [ADR-0057](../adr/0057-external-identity-model-and-account-resolution.md) |
| Roles, sessions and invitations (AA03, AA04, AA06) | [Role Resolution](../flows/authentication/role-resolution.md), [Session Handling](../flows/authentication/session-handling.md), [Role Assignment and Activation Invitation](../flows/authentication/role-assignment-and-invitations.md) | [ADR-0043](../adr/0043-secure-session-handling-in-the-api-and-the-spa.md), [ADR-0051](../adr/0051-administrator-role-role-change-records-and-activation-invitations.md) |
| Account activation (AA07) | [UC1 - Check Activation Link](../flows/account-activation/inspect-activation-link.md), [UC2 - Activate Local Account](../flows/account-activation/activate-local-account.md), [UC3 - Activate External Account](../flows/account-activation/activate-external-account.md) | [ADR-0052](../adr/0052-account-activation-method-session-and-oidc-transaction.md) |
| Authorization (AA05) | [UC1 - Access Protected Functionality](../flows/authorization/access-protected-functionality.md), [UC2 - Consult Session Permissions](../flows/authorization/consult-session-permissions.md), [UC3 - Consult Guest Permissions](../flows/authorization/consult-guest-permissions.md), [UC4 - Consult Own Customer Data](../flows/authorization/consult-own-customer-data.md) | [ADR-0053](../adr/0053-permission-based-authorization-matrix.md) |
| Role-based navigation (WEB03) | [UC1 - Navigate with the Permitted Menu](../flows/role-based-navigation/navigate-with-permitted-menu.md), [UC2/UC3 - Open a Page by URL](../flows/role-based-navigation/open-page-by-url.md), [UC4 - Use Permitted Actions](../flows/role-based-navigation/use-permitted-actions.md), [UC5 - Reflect Role and Status Changes](../flows/role-based-navigation/reflect-role-and-status-changes.md) | [ADR-0054](../adr/0054-permission-driven-navigation-in-the-web-application.md) |
| Web Application (WEB01, WEB02) | [WEB01 UC1 - Open a Page of the Web Application](../flows/web-application/open-web-application.md) | [ADR-0007](../adr/0007-web-application-%28spa%29-technology-and-structure.md), [ADR-0019](../adr/0019-internationalization-of-the-web-application-%28english-and-portuguese%29.md) |

The notation key and the element catalogue of each feature are in the READMEs of [Authentication](../flows/authentication/README.md), [Account Activation](../flows/account-activation/README.md), [Authorization](../flows/authorization/README.md), [Role-Based Navigation](../flows/role-based-navigation/README.md) and [Web Application](../flows/web-application/README.md).

#### User Feedback Flows

| Use Case | Interaction | Containers involved | ADRs |
| :------- | :---------- | :------------------ | :--- |
| [WEB04 UC1 - Submit a Form](../flows/user-feedback/submit-form.md) | Client rules first, one submission at a time; the API answers 400 with structured details shown on the fields, typed values kept, success toast | Web Application, Back-End Application, Database | [ADR-0055](../adr/0055-ui-consistency-and-input-validation-after-the-sprint-2-review.md) |
| [WEB04 UC2 - Confirm a Significant Action](../flows/user-feedback/confirm-significant-action.md) | A dialog states the consequence; cancelling sends nothing | Web Application, Back-End Application, Database | [ADR-0055](../adr/0055-ui-consistency-and-input-validation-after-the-sprint-2-review.md) |
| [WEB04 UC3 - Wait for Information](../flows/user-feedback/wait-for-information.md) | Every request feeds the progress bar; lists keep their room while loading | Web Application, Back-End Application, Database | [ADR-0055](../adr/0055-ui-consistency-and-input-validation-after-the-sprint-2-review.md) |
| [WEB04 UC4 - Recover from a Failure](../flows/user-feedback/recover-from-failure.md) | Errors translated by kind without internal details; global failures as one toast; "Try again" on lists; a write without answer is reported as possibly done | Web Application, Back-End Application | [ADR-0055](../adr/0055-ui-consistency-and-input-validation-after-the-sprint-2-review.md) |

The error contract and the shared components are in the [User Feedback and Validation README](../flows/user-feedback/README.md).

## Non-Functional View

| Attribute                       | Scenario and Expected Result                                                                                                                                                                                                                                           | Architectural Response                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Status                                                          |
| :------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------- |
| Security and access control     | A request without valid credentials, or from roles without permission, reaches a protected operation: it is rejected (401 when unauthenticated, 403 when the roles are not allowed); passwords are never stored in clear text; only the personal data needed is stored | Passwords hashed with Argon2 before being stored; JSON Web Tokens with a 35-minute expiration carrying the user id and roles; roles defined as enum (`MANAGER`, `EMPLOYEE`, `CUSTOMER`); a middleware in the `api` module enforces the roles on protected routes (e.g. `/api/v1/users` requires `MANAGER`), and only `/api/v1/auth/login` is public; credentials (`User`) are kept separate from the customer profile through an optional `customerId`; the first `MANAGER` is created by a seed script ([ADR-0003](../adr/0003-authentication-and-authorization.md)) | Sprint 1                                                        |
| Data integrity                  | A category, allergen, size or product referenced elsewhere is removed: the removal is refused or becomes a deactivation; the business invariants hold                                                                                                                  | Invariants in the domain; checks in the use cases; unique indexes ([ADR-0002](../adr/0002-persistence-and-seed-data-mechanism.md)); module views (3.2, 3.3)                                                                                                                                                                                                                                                                                                                                                                                                  | Sprint 1                                                        |
| Recoverability                  | Business data is accidentally deleted or corrupted: it can be restored                                                                                                                                                                                                 | Products deactivated instead of deleted; reproducible schema and seed data ([ADR-0002](../adr/0002-persistence-and-seed-data-mechanism.md)); database backups (depends on the Atlas plan)                                                                                                                                                                                                                                                                                                                                                                    | Partly Sprint 1; backups and recovery procedure planned (ASIST) |
| Stability and scalability       | The number of clients or requests grows: the system keeps working; the System Specification gives no numeric targets                                                                                                                                                   | Separate components over a versioned REST API (3.4); configuration in the environment; stateless authentication, since the token carries the identity and roles and no session state is kept ([ADR-0003](../adr/0003-authentication-and-authorization.md)); further measures (replication, load balancing, containers) planned with ASIST                                                                                                                                                                                                                             | Considered; not assessed                                        |
| Interoperability                | A new client (Web Application, AI Scheduling Module) is integrated: it uses only the OpenAPI contract                                                                                                                                                                  | Contract-first REST API under `/api/v1` ([ADR-0004](../adr/0004-contract-first-rest-api.md)); Level 2 Logical View (3.4)                                                                                                                                                                                                                                                                                                                                                                                                                             | Sprint 1                                                        |
| Maintainability and testability | A new Pizza Component Type is added, or a team member runs the tests without a database: no source code change; tests pass without external services                                                                                                                   | Layers and repository interfaces in `domain` ([ADR-0001](../adr/0001-layered-domain-driven-design-%28ddd%29-architecture.md)); configurable data and seed data ([ADR-0002](../adr/0002-persistence-and-seed-data-mechanism.md)); native `node:test` mocks ([ADR-0033](../adr/0033-mock-based-unit-testing.md)); CI                                                                                                                                                                                                                                                                                                                                                      | Sprint 1                                                        |
| Consistency and availability of the active configuration | Two Managers activate different kitchen configurations at the same time, a Manager tries to delete the active configuration, or no configuration is active: there is never more than one active configuration, the active one cannot be deleted, and a missing active configuration is reported explicitly (404) instead of being hidden | Boolean flag with a partial unique index (at most one active configuration) and ordered updates that deactivate the previous configuration and activate the new one, restoring the previous one if the second step fails; a concurrent activation answers 409 ([ADR-0028](../adr/0028-atomic-activation-strategy.md)); deletion of the active configuration is rejected and edits are validated again ([ADR-0029](../adr/0029-rules-for-editing-and-deleting-the-active-configuration.md)); dedicated endpoint with a strict 404 and no fallback layout ([ADR-0030](../adr/0030-active-configuration-endpoint-and-no-fallback-policy.md)); the viewer is remounted with a React key reset ([ADR-0032](../adr/0032-viewer-reload-mechanism-in-the-frontend.md)) | Sprint 2 (WEB06) |
| Validation of imported content | A Manager imports a file that is not valid JSON, does not follow the expected structure or breaks a physical rule (for example duplicated equipment ids): it is rejected with the exact property paths and nothing is stored | File read and parsed in the browser ([ADR-0031](../adr/0031-import-approach.md)); JSON Schema for the structure, with path-based errors, plus domain rules for the business invariants ([ADR-0027](../adr/0027-content-validation-strategy.md)); nested BSON object stored as a free-form document, so the structure is guaranteed by the validation in the domain, not by the persistence layer ([ADR-0025](../adr/0025-strorage-model-of-kitchen-configurations.md)) | Sprint 2 (WEB06) |
| Load time of the 3D viewer | The 3D viewer loads the active kitchen layout: it needs one request to the Back-End Application and fetches its assets directly | Self-contained configuration payload with URL/URI asset references, without joins or secondary requests to the Back-End Application ([ADR-0026](../adr/0026-asset-references-strategy.md)); configuration read as a single document ([ADR-0025](../adr/0025-strorage-model-of-kitchen-configurations.md)) | Sprint 2 (WEB06); not measured |

**Trade-offs and limitations**

- **Session length vs usability:** a short-lived access token (60 minutes by default) is renewed with a rotating refresh token in an `HttpOnly` cookie, and the session ends after 30 minutes without activity ([ADR-0012](../adr/0012-implement-refresh-tokens-for-secure-sessions.md), [ADR-0043](../adr/0043-secure-session-handling-in-the-api-and-the-spa.md)). A stolen access token is useful only for a short time, and an active user is not logged out; the cost is the refresh logic in the SPA and the `AuthSession` collection.
- **Roles read on every request:** every protected request loads the user and the session, so a role change, a disabled account or an ended session takes effect on the next request (AA03, AA04); the cost is two database reads per protected request.
- **Roles in code:** the roles are fixed in the code, so adding a new role requires a code change.
- **No multi-document transactions:** MongoDB runs standalone (in production, the DEI server shared with staging), so multi-document transactions are not available. The activation of a kitchen configuration and the AA06/AA07 operations use ordered conditional updates with compensation instead ([ADR-0028](../adr/0028-atomic-activation-strategy.md), [ADR-0051](../adr/0051-administrator-role-role-change-records-and-activation-invitations.md), [ADR-0052](../adr/0052-account-activation-method-session-and-oidc-transaction.md)). A failure between two updates is undone by the compensation, but a reader can briefly see the intermediate state (no configuration active).
- **Duplicated asset URLs:** self-contained URL/URIs keep the viewer fast and the backend simple, but the same URL is repeated in several configurations and a changed URL must be updated by hand ([ADR-0026](../adr/0026-asset-references-strategy.md)).
- **New 3D properties:** the content is stored as a free-form nested object and validated by the JSON Schema in the domain, so a property required by the viewer needs an update of `kitchen-configuration.schema.json`, not a database migration ([ADR-0025](../adr/0025-strorage-model-of-kitchen-configurations.md)).
- **Viewer remount:** the React key reset gives a clean Three.js scene after an activation or an edit of the active configuration, at the cost of a brief loading flicker ([ADR-0032](../adr/0032-viewer-reload-mechanism-in-the-frontend.md)).
