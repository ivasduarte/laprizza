# Views

This section describes the architecture through the views listed below, chosen to answer the concerns of stakeholders mentioned in 1.2 and 1.3. Technologies are shown only in the [Level 2 Physical View](#level-2-physical-view); the other views describe responsibilities, structure and interactions independently of the technology used.

The structural diagrams use the UML interface notation: a small circle (lollipop) joined by a solid line to an element is an interface **provided** by that element, with the interface name on the line; a dotted arrow from an element to a circle means that element **requires** (uses) the interface. The views written in PlantUML draw the same notation as ball-and-socket: the circle is the provided interface and the half circle that receives it is the required one. The Level 2 Process View (sequence diagram) and the Level 3 Development Views (code dependencies) keep their own notation.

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
    - [Level 3 Logical View - Back-End](#level-3-logical-view---back-end)
      - [Element Catalogue](#element-catalogue-4)
      - [Interfaces](#interfaces-2)
    - [Level 3 Logical View - Web Application](#level-3-logical-view---web-application)
      - [Element Catalogue](#element-catalogue-5)
      - [Interfaces](#interfaces-3)
    - [Level 3 Logical View - AI Scheduling Module](#level-3-logical-view---ai-scheduling-module)
      - [Element Catalogue](#element-catalogue-6)
      - [Interfaces](#interfaces-4)
    - [Level 3 Development View - Back-End](#level-3-development-view---back-end)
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
      - [AI Preparation Scheduling Flows](#ai-preparation-scheduling-flows)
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

    iUI@{ shape: sm-circ }
    laprizza["<b>LaPrizza Information System</b><br/>[System]<br/>Manages the restaurant operations, from online ordering<br/>and 3D configuration to stock and food preparation scheduling."]
    iAuth@{ shape: sm-circ }
    iAssets@{ shape: sm-circ }
    idp["<b>External Identity Provider</b><br/>[External System]<br/>Authenticates users with<br/>external accounts."]
    assets["<b>Asset Host</b><br/>[External System]<br/>Serves the 3D models and textures<br/>referenced by the kitchen configurations."]

    customer -.-> iUI
    employee -.-> iUI
    manager -.-> iUI
    admin -.-> iUI
    iUI ---|"User Interface"| laprizza
    laprizza -.-> iAuth
    laprizza -.-> iAssets
    iAuth ---|"External Authentication"| idp
    iAssets ---|"Asset Delivery"| assets

    classDef person fill:#08427b,stroke:#073b6f,color:#fff
    classDef system fill:#1168bd,stroke:#0b4884,color:#fff
    classDef external fill:#999999,stroke:#8a8a8a,color:#fff
    classDef iface fill:#ffffff,stroke:#444444,stroke-width:2px

    class customer,employee,manager,admin person
    class laprizza system
    class idp,assets external
    class iUI,iAuth,iAssets iface
```

#### Element Catalogue

| Element                     | Type            | Description                                                                                                            |
| :-------------------------- | :-------------- | :--------------------------------------------------------------------------------------------------------------------- |
| Customer                    | Person          | Browses catalogue, places orders, and customizes pizzas.                                                               |
| LaPrizza Employee           | Person          | Consults catalogue, adjusts stock, and manages kitchen operations.                                                     |
| LaPrizza Manager            | Person          | Manages business rules, catalogue, stock, kitchen configurations and AI planning.                                      |
| LaPrizza Administrator      | Person          | Manages users, roles and activation invitations, and the files of the shared folder; grants no restaurant management ([ADR-0051](../adr/0051-administrator-role-role-change-records-and-activation-invitations.md)). |
| LaPrizza Information System | System          | Manages the restaurant operations, from online ordering and 3D configuration to stock and food preparation scheduling. |
| External Identity Provider  | External System | Authenticates users who sign in with a Google or Microsoft account ([ADR-0056](../adr/0056-external-authentication-with-openid-connect.md)). |
| Asset Host                  | External System | Serves the 3D models and textures that a kitchen configuration references by URL/URI ([ADR-0026](../adr/0026-asset-references-strategy.md)). Its location is not constrained by the ADR. |

## Level 2

### Level 2 Logical View

```mermaid
flowchart TB
    user(["<b>System User</b><br/>[Person]<br/>Customer, Employee, Manager<br/>or Administrator."])

    subgraph laprizza["LaPrizza Information System [System]&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;"]
        iUI@{ shape: sm-circ }
        webApp["<b>Web Application</b><br/>[Container]<br/>User interface,<br/>including the 3D kitchen viewer."]
        iApi@{ shape: sm-circ }
        backend["<b>Back-End Application</b><br/>[Container]<br/>API and business logic."]
        iAi@{ shape: sm-circ }
        iDb@{ shape: sm-circ }
        iCache@{ shape: sm-circ }
        iMail@{ shape: sm-circ }
        ai["<b>AI Scheduling Module</b><br/>[Container]<br/>Calculates the Bill of Materials and<br/>the requirements planning, and<br/>schedules the pizza preparation."]
        db[("<b>Database</b><br/>[Container]<br/>Persists business data.")]
        cache[("<b>Cache</b><br/>[Container]<br/>Optional cache of frequent reads.")]
        mail["<b>Mail Server</b><br/>[Container]<br/>Receives the e-mails sent by the system."]
    end

    iAssets@{ shape: sm-circ }
    iIdp@{ shape: sm-circ }
    assets["<b>Asset Host</b><br/>[External System]<br/>Serves 3D models and textures."]
    idp["<b>External Identity Provider</b><br/>[External System]<br/>Authenticates external accounts."]

    user -.-> iUI
    iUI ---|"User Interface"| webApp
    webApp -.-> iApi
    webApp -.-> iAssets
    iApi ---|"Back-End API"| backend
    backend -.-> iAi
    backend -.-> iDb
    backend -.-> iCache
    backend -.-> iMail
    backend -.-> iIdp
    iAi ---|"AI Service API"| ai
    iDb ---|"Persistence"| db
    iCache ---|"Cache Access"| cache
    iMail ---|"E-mail Delivery"| mail
    iAssets ---|"Asset Delivery"| assets
    iIdp ---|"External Authentication"| idp

    classDef person fill:#08427b,stroke:#073b6f,color:#fff
    classDef container fill:#438dd5,stroke:#3c7fc0,color:#fff
    classDef external fill:#999999,stroke:#8a8a8a,color:#fff
    classDef iface fill:#ffffff,stroke:#444444,stroke-width:2px

    class user person
    class webApp,backend,ai,db,cache,mail container
    class assets,idp external
    class iUI,iApi,iAi,iDb,iCache,iMail,iAssets,iIdp iface
    style laprizza fill:none,stroke:#888,stroke-dasharray:5 5
```

#### Element Catalogue

| Element                    | Type            | Responsibility |
| :------------------------- | :-------------- | :------------- |
| System User                | Person          | Customer, Employee, Manager or Administrator. Consults the catalogue, customizes pizzas, places orders, manages the business information and administers the users. |
| Web Application            | Container       | Main user interface for customers and staff; menu and actions follow the permissions of the session ([ADR-0054](../adr/0054-permission-driven-navigation-in-the-web-application.md)). Includes the 3D kitchen viewer (VIS02-VIS07) as part of the same application ([ADR-0039](../adr/0039-adoption-of-r3f-for-3d-module-integration.md)); detailed in the Level 3 view of the Web Application. |
| Back-End Application       | Container       | Exposes the API, enforces business rules and invariants, handles authentication and authorization, builds the planning snapshot and persists the business data. |
| AI Scheduling Module       | Container       | Calculates the Bill of Materials and the requirements planning with supplier selection (AI01, AI02), and schedules the assembly and cooking of the pending pizzas (AI07), from the snapshot sent by the back end; never writes data. |
| Database                   | Container       | Persistent store of the business data; accessed only by the Back-End Application. |
| Cache                      | Container       | Cache of frequent reads (catalogue, predefined pizzas, planning data), invalidated by namespace on writes. Optional: when it is not configured, the back end reads from the database ([ADR-0016](../adr/0016-introduce-redis-for-caching.md)). |
| Mail Server                | Container       | Receives the activation and password-recovery e-mails; no e-mail leaves the environment ([ADR-0024](../adr/0024-e-mail-delivery-with-nodemailer-and-mailpit.md)). |
| Asset Host                 | External System | Serves the 3D models and textures referenced by the kitchen configurations; used only by the 3D viewer of the Web Application ([ADR-0026](../adr/0026-asset-references-strategy.md)). |
| External Identity Provider | External System | Authenticates users who sign in with Google or Microsoft ([ADR-0056](../adr/0056-external-authentication-with-openid-connect.md)). |

#### Interfaces

| Interface               | Provided by                | Required by          | Purpose |
| :---------------------- | :------------------------- | :------------------- | :------ |
| User Interface          | Web Application            | System User          | User interaction |
| Back-End API            | Back-End Application       | Web Application      | Reads and writes business data through `/api/v2`, including the active kitchen configuration and its assembly line for the 3D viewer (`/api/v1` is a deprecated alias, [ADR-0015](../adr/0015-api-uri-routing-versioning-strategy.md)) |
| AI Service API          | AI Scheduling Module       | Back-End Application | `POST /service/bom`, `POST /service/requirements` (AI05) and `POST /service/schedule` (AI07) with the service key, the request and the snapshot |
| Persistence             | Database                   | Back-End Application | Reads and writes |
| Cache Access            | Cache                      | Back-End Application | Reads and invalidates cached entries |
| E-mail Delivery         | Mail Server                | Back-End Application | Activation and password-recovery e-mails |
| Asset Delivery          | Asset Host                 | Web Application      | Models and textures referenced by the kitchen configuration |
| External Authentication | External Identity Provider | Back-End Application | Validation of external logins |

The protocols of each interface are in the [Level 2 Physical View](#interfaces-1).

### Level 2 Process View

This view shows the interactions between the containers when a forecast is executed through the AI requirements planning (Sprint 2, WEB07). The Manager chooses the forecast version and the supplier scenario; without them, the back end uses the most recently created active ones. The full flow, with its components and error cases, is in [UC9 - Execute Forecast](../flows/ai-planning/execute-forecast.md).

```mermaid
%%{init: {'theme':'base','themeVariables':{'actorBkg':'#438dd5','actorBorder':'#3c7fc0','actorTextColor':'#ffffff','actorLineColor':'#888888','signalColor':'#444444','signalTextColor':'#333333','noteBkgColor':'#ffffff'}}}%%
sequenceDiagram
    autonumber

    actor manager as LaPrizza Manager<br/>[Person]
    participant spa as Web Application<br/>[Container]
    participant backend as Back-End Application<br/>[Container]
    participant db as Database<br/>[Container]
    participant ai as AI Scheduling Module<br/>[Container]

    manager->>spa: Chooses the forecast version, the supplier<br/>scenario and the AI scenario, and executes
    spa->>backend: POST /api/v2/planning/requirements
    backend->>db: Reads the planning data
    db-->>backend: Returns the planning data
    backend->>backend: Builds the snapshot
    backend->>ai: POST /service/requirements<br/>(service key, request and snapshot)
    ai->>ai: Calculates the planning
    ai-->>backend: Returns the requirements, the purchase<br/>plan and the warnings
    backend->>db: Saves the planning run
    backend-->>spa: Returns the result and the run id
    spa-->>manager: Displays the planning result
```

#### Interaction Steps

| Step | From                 | To                   | Interaction |
| :--: | :------------------- | :------------------- | :---------- |
|  1   | LaPrizza Manager     | Web Application      | Chooses the forecast version, the supplier scenario, the AI scenario and the stock mode on the AI page, and executes |
|  2   | Web Application      | Back-End Application | `POST /api/v2/planning/requirements` with `{ scenarioId, stockMode, forecastId?, supplierScenarioId? }` |
|  3   | Back-End Application | Database             | Reads the AI scenario, the catalogue and BOM, the stock (live, or the AI scenario's own stock), the chosen forecast and supplier scenario (the most recent active ones when no id is given) |
|  4   | Database             | Back-End Application | Returns the required business data |
|  5   | Back-End Application | Back-End Application | Builds the snapshot: content hash (`snapshotId`), BOM version and the versions of the forecast and supplier scenario |
|  6   | Back-End Application | AI Scheduling Module | `POST /service/requirements` with the service key (never the user's token) and `{ request, snapshot }`; waits at most 15 s |
|  7   | AI Scheduling Module | AI Scheduling Module | Runs the planning rules |
|  8   | AI Scheduling Module | Back-End Application | Returns the daily requirements, production, purchase plan by supplier, unmet needs and warnings (422 when data is missing) |
|  9   | Back-End Application | Database             | Saves the planning run with the versions of its inputs; stock and purchase orders are never changed, and a failure saves nothing |
|  10  | Back-End Application | Web Application      | Returns `200 OK` with the result and the `runId` |
|  11  | Web Application      | LaPrizza Manager     | Displays the daily needs, the purchase plan with suppliers and delivery dates, the unmet needs and the warnings |

### Level 2 Development View

This view shows the dependencies between the containers of the system.

```mermaid
flowchart TB
    subgraph laprizza["LaPrizza Information System [System]&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;"]
        webApp["<b>Web Application</b><br/>[Container]"]
        iApi@{ shape: sm-circ }
        backend["<b>Back-End Application</b><br/>[Container]"]
        iAi@{ shape: sm-circ }
        iDb@{ shape: sm-circ }
        iCache@{ shape: sm-circ }
        iMail@{ shape: sm-circ }
        ai["<b>AI Scheduling Module</b><br/>[Container]"]
        db[("<b>Database</b><br/>[Container]")]
        cache[("<b>Cache</b><br/>[Container]")]
        mail["<b>Mail Server</b><br/>[Container]"]
    end

    webApp -.-> iApi
    iApi ---|"Back-End API"| backend
    backend -.-> iAi
    backend -.-> iDb
    backend -.-> iCache
    backend -.-> iMail
    iAi ---|"AI Service API"| ai
    iDb ---|"Persistence"| db
    iCache ---|"Cache Access"| cache
    iMail ---|"E-mail Delivery"| mail
    ai -.->|"pull path only"| iApi

    classDef container fill:#438dd5,stroke:#3c7fc0,color:#fff
    classDef iface fill:#ffffff,stroke:#444444,stroke-width:2px

    class webApp,backend,ai,db,cache,mail container
    class iApi,iAi,iDb,iCache,iMail iface
    style laprizza fill:none,stroke:#888,stroke-dasharray:5 5
```

#### Element Catalogue

| Element              | Type      | Responsibility | May Use |
| :------------------- | :-------- | :------------- | :------ |
| Web Application      | Container | Provides the main user interface, including the 3D kitchen viewer | Back-End Application |
| Back-End Application | Container | Exposes the API under `/api/v2` (`/api/v1` deprecated), enforces the business rules, builds the planning snapshot and persists the business data | AI Scheduling Module, Database, Cache, Mail Server |
| AI Scheduling Module | Container | Calculates the Bill of Materials (BOM) and the requirements planning with supplier selection, and schedules the pizza preparation (AI07) | Back-End Application, only on the pull path (`GET /ai-data/snapshot` with the Manager token, AI01); the back end path (AI05) needs nothing |
| Database             | Container | Persistent store of the business data | nothing |
| Cache                | Container | Optional cache of frequent reads | nothing |
| Mail Server          | Container | Receives the e-mails sent by the back end | nothing |

#### Constraints

- A container may only use the containers listed in its "May Use" column.
- The Web Application, including its 3D viewer, accesses the business data only through the API of the Back-End Application.
- The Database, the Cache and the Mail Server are accessed only by the Back-End Application.
- The AI Scheduling Module is called only by the Back-End Application (`/service/*`, with the service key) or, on the pull path, by a Manager through its own routes; it never accesses the Database ([ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md)).
- The 3D viewer of the Web Application loads the assets referenced by a kitchen configuration directly from their URL/URIs, without going through the Back-End Application ([ADR-0026](../adr/0026-asset-references-strategy.md)).

### Level 2 Physical View

This view shows where the containers run in **production** (Sprint 2), as configured in [Production Environment](../sys-admin/sprint-2/production-environment.md), and the technologies of each one. The 3D kitchen viewer is part of the SPA bundle, so it runs in the browser inside the Web Application.

```mermaid
flowchart TB
    subgraph client["<b>Client Device</b> [Desktop / Mobile]"]
        subgraph browser["<b>Web Browser</b> [Chrome, Firefox, Safari]"]
            spa["<b>Web Application</b><br/>[Container: React, Vite, React Three Fiber]<br/>Runs the SPA, including<br/>the 3D kitchen viewer."]
        end
    end

    iGate@{ shape: sm-circ }
    gate["<b>DEI Gateway</b><br/>[Deployment node: vs-gate.dei.isep.ipp.pt:10944]<br/>Terminates HTTPS and forwards HTTP."]

    subgraph vm["<b>Production VM</b> [vs944, Ubuntu 24.04]"]
        iNginx@{ shape: sm-circ }
        nginx["<b>Reverse Proxy</b><br/>[nginx 1.24, port 2226]<br/>Serves the SPA files and proxies /api."]
        subgraph node["<b>Node.js Runtime</b> [Node.js 24, systemd: laprizza-api]"]
            iBackend@{ shape: sm-circ }
            backend["<b>Back-End Application</b><br/>[Container: Node.js, Express]<br/>127.0.0.1:3000"]
        end
        subgraph prolog["<b>Prolog Runtime</b> [SWI-Prolog 9, systemd: laprizza-ai]"]
            iAi@{ shape: sm-circ }
            ai["<b>AI Scheduling Module</b><br/>[Container: SWI-Prolog]<br/>127.0.0.1:5000"]
        end
        iMail@{ shape: sm-circ }
        mail["<b>Mail Server</b><br/>[Container: Mailpit, systemd]<br/>127.0.0.1:1025"]
    end

    subgraph dbsrv["<b>Database Server</b> [DEI internal network, 10.9.22.16]"]
        iDb@{ shape: sm-circ }
        db[("<b>Database</b><br/>[Container: MongoDB 9, standalone]<br/>laprizza_prod")]
    end

    iAssets@{ shape: sm-circ }
    iIdp@{ shape: sm-circ }
    assets["<b>Asset Host</b><br/>[External System]"]
    idp["<b>External Identity Provider</b><br/>[External System: Google, Microsoft]"]

    spa -.-> iGate
    spa -.-> iAssets
    iGate ---|"HTTPS :10944"| gate
    gate -.-> iNginx
    iNginx ---|"HTTP :2226"| nginx
    nginx -.->|"/api"| iBackend
    iBackend ---|"HTTP :3000"| backend
    backend -.-> iAi
    backend -.-> iMail
    backend -.->|"Mongoose"| iDb
    backend -.-> iIdp
    iAi ---|"JSON/HTTP :5000 X-Api-Key"| ai
    iMail ---|"SMTP :1025"| mail
    iDb ---|"TCP :27017"| db
    iAssets ---|"HTTPS"| assets
    iIdp ---|"OIDC/ HTTPS"| idp

    classDef container fill:#438dd5,stroke:#3c7fc0,color:#fff
    classDef node fill:#ffffff,stroke:#5d9fd8,color:#000
    classDef external fill:#999999,stroke:#8a8a8a,color:#fff
    classDef iface fill:#ffffff,stroke:#444444,stroke-width:2px

    class spa,backend,ai,db,mail container
    class gate,nginx node
    class assets,idp external
    class iGate,iNginx,iBackend,iAi,iMail,iDb,iAssets,iIdp iface
    style client fill:none,stroke:#888,stroke-dasharray:5 5
    style browser fill:none,stroke:#888,stroke-dasharray:5 5
    style vm fill:none,stroke:#888,stroke-dasharray:5 5
    style node fill:none,stroke:#888,stroke-dasharray:5 5
    style prolog fill:none,stroke:#888,stroke-dasharray:5 5
    style dbsrv fill:none,stroke:#888,stroke-dasharray:5 5
```

#### Element Catalogue

| Element                    | Type                  | Responsibility | Technology |
| :------------------------- | :-------------------- | :------------- | :--------- |
| Client Device              | Deployment node       | End-user device that runs the browser | Desktop / Mobile |
| Web Browser                | Execution environment | Runs the SPA, including the 3D viewer | Chrome, Firefox, Safari |
| Web Application            | Container             | Runs the SPA user interface, including the 3D kitchen viewer ([ADR-0007](../adr/0007-web-application-%28spa%29-technology-and-structure.md), [ADR-0039](../adr/0039-adoption-of-r3f-for-3d-module-integration.md)) | React, Vite, React Router, React Three Fiber, Three.js, drei, lil-gui, React Query, Orval, react-i18next |
| DEI Gateway                | Deployment node       | Public entry point: terminates HTTPS and forwards HTTP to the VM; keeps the session cookie `Secure` | `vs-gate.dei.isep.ipp.pt` |
| Production VM              | Deployment node       | Runs every application process; only nginx is reachable from outside | Ubuntu 24.04 (`vs944`) |
| Reverse Proxy              | Execution environment | Serves the compiled SPA and forwards `/api` to the back end on the same origin (no CORS) | nginx 1.24 |
| Node.js Runtime            | Execution environment | Runtime of the Back-End Application, managed by systemd (`laprizza-api`) | Node.js 24 |
| Back-End Application       | Container             | REST API (`/api/v2`) and business logic; listens on `127.0.0.1:3000` | Node.js, Express, Joi, Mongoose, Argon2, JWT, Nodemailer, ioredis |
| Prolog Runtime             | Execution environment | Runtime of the AI Scheduling Module, managed by systemd (`laprizza-ai`) | SWI-Prolog 9 |
| AI Scheduling Module       | Container             | BOM, requirements planning and preparation scheduling; listens on `127.0.0.1:5000`, reachable only by the back end | SWI-Prolog, SWI-Prolog HTTP server |
| Mail Server                | Container             | Receives the activation and recovery e-mails on `127.0.0.1`; no e-mail leaves the VM ([ADR-0024](../adr/0024-e-mail-delivery-with-nodemailer-and-mailpit.md)) | Mailpit |
| Database Server            | Deployment node       | MongoDB server of the DEI internal network, shared with staging (separate database and user) | Linux |
| Database                   | Container             | Persistent store of the business data; standalone MongoDB, without multi-document transactions | MongoDB 9 (`laprizza_prod`) |
| Asset Host                 | External System       | Serves the 3D models and textures referenced by the kitchen configurations ([ADR-0026](../adr/0026-asset-references-strategy.md)) | HTTPS |
| External Identity Provider | External System       | Google and Microsoft sign-in ([ADR-0056](../adr/0056-external-authentication-with-openid-connect.md)) | OpenID Connect (OAuth 2.0) |

#### Interfaces

| Interface       | Provided by                | Required by                 | Protocol                                  | Purpose |
| :-------------- | :------------------------- | :-------------------------- | :---------------------------------------- | :------ |
| HTTPS :10944    | DEI Gateway                | Web Browser                 | HTTPS                                     | Downloads the SPA and calls `/api/v2` |
| HTTP :2226      | Reverse Proxy              | DEI Gateway                 | HTTP (VM port 2226)                       | Forwards every request; nginx sends `X-Forwarded-Proto: https` |
| HTTP :3000      | Back-End Application       | Reverse Proxy               | HTTP (`127.0.0.1:3000`)                   | `/api` requests |
| JSON/HTTP :5000 X-Api-Key | AI Scheduling Module | Back-End Application   | JSON/HTTP (`127.0.0.1:5000`), `X-Api-Key` | Planning and scheduling calculations with the snapshot; timeout of 15 s (a schedule with a time limit: that limit + 10 s when longer) |
| SMTP :1025      | Mail Server                | Back-End Application        | SMTP (`127.0.0.1:1025`)                   | Activation and password-recovery e-mails |
| TCP :27017      | Database                   | Back-End Application        | Mongoose / TCP (DEI internal network)     | Reads and writes |
| OIDC/HTTPS      | External Identity Provider | Back-End Application        | OIDC / HTTPS (authorization code + PKCE)  | External login and ID token validation |
| HTTPS           | Asset Host                 | Web Application (3D viewer) | HTTPS                                     | Models and textures |

**Staging** uses the same processes on DEI VMs that are reachable only through the ISEP VPN (the back end on `laprizza-backend`, the SPA on the front-end VM), with the network allowlist of [SYS02](../sys-admin/sprint-2/network-access-restriction/network-access-restriction.md) and [SYS03](../sys-admin/sprint-2/allowed-endpoints/allowed-endpoints.md), and the database `laprizza` on the same MongoDB server. The team also reaches the shared folder of the back-end VM over SMB (TCP 445, same approved networks, [SYS17](../sys-admin/sprint-3/asist-report.md#sys17--authenticated-smb-or-nfs-resource-sharing), [ADR-0074](../adr/0074-shared-folder-over-smb-with-validation-after-the-write.md)). The Redis cache is optional and is not configured in production (no `REDIS_URL`, [ADR-0016](../adr/0016-introduce-redis-for-caching.md)).

## Level 3

### Level 3 Logical View - Back-End

This view shows the components of the Back-End Application and how they relate to the other containers.

```mermaid
flowchart TB
    webApp["<b>Web Application</b><br/>[Container]"]

    subgraph backend["Back-End Application [Container]&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;"]
        iApi@{ shape: sm-circ }
        api["<b>API Router & Middleware</b><br/>[Component]<br/>Routing, API versions, authentication,<br/>validation, permissions and rate limiting."]
        iFeat@{ shape: sm-circ }
        features["<b>Feature Modules</b><br/>[Component]<br/>One module per business area<br/>(see the element catalogue)."]
        iDom@{ shape: sm-circ }
        iInfra@{ shape: sm-circ }
        domain["<b>Domain Layer</b><br/>[Component]<br/>Business rules per aggregate<br/>and the permission matrix."]
        infra["<b>Infrastructure</b><br/>[Component]<br/>Repositories and clients of<br/>the external services."]
    end

    iDb@{ shape: sm-circ }
    iAi@{ shape: sm-circ }
    iCache@{ shape: sm-circ }
    iMail@{ shape: sm-circ }
    iIdp@{ shape: sm-circ }
    db[("<b>Database</b><br/>[Container]")]
    ai["<b>AI Scheduling Module</b><br/>[Container]"]
    cache[("<b>Cache</b><br/>[Container]")]
    mail["<b>Mail Server</b><br/>[Container]"]
    idp["<b>External Identity Provider</b><br/>[External System]"]

    webApp -.-> iApi
    iApi ---|"Back-End API"| api
    api -.-> iFeat
    iFeat ---|"Use Cases"| features
    features -.-> iDom
    features -.-> iInfra
    iDom ---|"Domain Rules"| domain
    iInfra ---|"Repositories & Clients"| infra
    infra -.-> iDb
    infra -.-> iAi
    infra -.-> iCache
    infra -.-> iMail
    infra -.-> iIdp
    iDb ---|"Persistence"| db
    iAi ---|"AI Service API"| ai
    iCache ---|"Cache Access"| cache
    iMail ---|"E-mail Delivery"| mail
    iIdp ---|"External Authentication"| idp

    classDef container fill:#438dd5,stroke:#3c7fc0,color:#fff
    classDef component fill:#85bbf0,stroke:#5d9fd8,color:#000
    classDef external fill:#999999,stroke:#8a8a8a,color:#fff
    classDef iface fill:#ffffff,stroke:#444444,stroke-width:2px

    class webApp,db,ai,cache,mail container
    class idp external
    class api,features,domain,infra component
    class iApi,iFeat,iDom,iInfra,iDb,iAi,iCache,iMail,iIdp iface
    style backend fill:none,stroke:#888,stroke-dasharray:5 5
```

#### Element Catalogue

| Element                 | Type      | Responsibility |
| :---------------------- | :-------- | :------------- |
| API Router & Middleware | Component | Routing and API versions (`/api/v2`, `/api/v1` deprecated), access token verification, request validation, permission checks against the role matrix ([ADR-0053](../adr/0053-permission-based-authorization-matrix.md)) and rate limiting ([ADR-0009](../adr/0009-implement-rate-limiting-policies.md)) |
| Feature Modules         | Component | Business functionality, one module per area: **Auth** (local and external login, sessions, password recovery, account activation), **Users & Customers** (users, roles, role-change records, customer profiles), **Products** (products and aggregates, categories, allergens, catalogue), **Pizza Config** (sizes, component types, component size configurations, predefined pizzas), **Stock** (quantities and adjustments), **Kitchen Configuration** (kitchen and assembly line configurations, activation, active layout), **Planning** (forecasts, supplier scenarios, AI scenarios, snapshot, calls to the AI Scheduling Module, planning runs) and **Shared Resources** (files of the shared folder) |
| Domain Layer            | Component | Pure business rules with no dependency on frameworks or persistence: validation functions and value factories per aggregate, the schemas of the 3D configurations and the permission matrix |
| Infrastructure          | Component | Repositories, AI service client, cache, e-mail sender and identity provider client |
| Web Application, AI Scheduling Module, Database, Cache, Mail Server | Container | External to this view (see the [Level 2 Logical View](#level-2-logical-view)) |
| External Identity Provider | External System | External to this view |

The feature modules are shown as one component because they all relate to the other components in the same way; the interfaces each one provides are in the [Level 3 Component and Connector View](#level-3-component-and-connector-view). The components inside the Kitchen Configuration Module are detailed in the [Kitchen Configuration C4 Views](../flows/kitchen-configuration/c4-views.md#level-3-components-of-the-back-end-module); the components used by each use case are listed in the element catalogue of each flow README ([Level 3 Process View](#level-3-process-view)).

#### Interfaces

| Interface               | Provided by                | Required by             | Purpose |
| :---------------------- | :------------------------- | :---------------------- | :------ |
| Back-End API            | API Router & Middleware    | Web Application         | The `/api/v2` endpoints, including the active kitchen configuration for the 3D viewer |
| Use Cases               | Feature Modules            | API Router & Middleware | The validated, authorized request is routed to the module |
| Domain Rules            | Domain Layer               | Feature Modules         | Business rules and domain validations |
| Repositories & Clients  | Infrastructure             | Feature Modules         | Persisted data and calls to the external services |
| Persistence             | Database                   | Infrastructure          | Reads and writes the business data |
| AI Service API          | AI Scheduling Module       | Infrastructure          | `POST /service/bom`, `POST /service/requirements` and `POST /service/schedule` with the request and the snapshot; timeout of 15 s (a schedule with a time limit: that limit + 10 s when longer) |
| Cache Access            | Cache                      | Infrastructure          | Reads, writes and invalidates cached entries by namespace |
| E-mail Delivery         | Mail Server                | Infrastructure          | Activation and password-recovery e-mails |
| External Authentication | External Identity Provider | Infrastructure          | Validation of external logins |

### Level 3 Logical View - Web Application

This view shows the components of the Web Application, including the 3D kitchen viewer, and how they relate to the other containers.

```plantuml
@startuml
title LaPrizza - Level 3 Logical View (C4 Component) - Web Application
!pragma layout smetana
skinparam componentStyle rectangle

actor "System User\n[Person]" as user

rectangle "Web Application [Container]" {
    component "App Shell & Navigation\n[Component]" as shell
    component "Session & Route Guard\n[Component]" as guard
    component "Feature Pages\n[Component]" as pages
    component "3D Kitchen Viewer\n[Component]" as viewer
    component "Pending Pizza Feed\n[Component]" as feed
    component "Shared UI\n[Component]" as common
    component "API Client\n[Component]" as client

    interface " " as iGuard
    interface " " as iPages
    interface " " as iViewer
    interface " " as iFeed
    interface " " as iCommon
    interface " " as iClient
}

component "Back-End Application\n[Container]" as backend
component "Asset Host\n[External System]" as assets
interface " " as iUI
interface " " as iApi
interface " " as iAssets

user --( iUI
iUI -- shell : User Interface
shell --( iGuard
iGuard -- guard : Route Protection
shell --( iPages
iPages -- pages : Pages
pages --( iViewer
iViewer -- viewer : 3D Scene
pages --( iFeed
viewer --( iFeed
iFeed -- feed : Pending Pizzas
pages --( iCommon
viewer --( iCommon
feed --( iCommon
iCommon -- common : Shared Widgets
guard --( iClient
pages --( iClient
viewer --( iClient
feed --( iClient
iClient -- client : API Calls
client --( iApi
iApi -- backend : Back-End API
viewer --( iAssets
iAssets -- assets : Asset Delivery
@enduml
```

#### Element Catalogue

| Element                | Type            | Responsibility |
| :--------------------- | :-------------- | :------------- |
| App Shell & Navigation | Component       | Starts the application (request cache, session, translations, theme) and builds the menu and the routes from the page catalogue, where every page is declared once with its path, label, whether it needs a session, the permission it needs and how it is loaded; each page is loaded only when opened ([ADR-0054](../adr/0054-permission-driven-navigation-in-the-web-application.md)) |
| Session & Route Guard  | Component       | Keeps the session, refreshes the access token, exposes the permissions of the session to the pages and blocks the pages the user may not open ([ADR-0043](../adr/0043-secure-session-handling-in-the-api-and-the-spa.md)) |
| Feature Pages          | Component       | One component per page: lists, forms, details and the AI page (WEB07) |
| 3D Kitchen Viewer      | Component       | Fetches the active kitchen configuration, or the one of the chosen plan in the versions it was calculated with, and its assembly line; renders them with lighting, shadows, textures and camera controls (VIS02-VIS07); plays the plan (VIS08), shows the choices of a special pizza over the scene (VIS09, [ADR-0075](../adr/0075-special-pizza-panel-as-html-over-the-canvas.md)) and holds the operational mode, which records the progress of the pizzas (BCK17) and stops when the Active plan does not fit the active kitchen, and keeps the camera position for the tab (WEB10) ([ADR-0039](../adr/0039-adoption-of-r3f-for-3d-module-integration.md), [ADR-0044](../adr/0044-scene-lighting-setup.md), [ADR-0045](../adr/0045-lighting-controls-with-lil-gui.md), [ADR-0050](../adr/0050-perspective-camera-controls-with-limits-derived-from-the-kitchen.md)) |
| Pending Pizza Feed     | Component       | Reads the pizzas in preparation or still to start with one shared request, keeps one row per pizza, tries again after a failure and tells whether the data is current (WEB10) ([ADR-0071](../adr/0071-polling-for-the-pending-order-feed.md)) |
| API Client             | Component       | The only way to the back end: base URL `/api/v2`, timeouts, error normalization, request cache and calls generated from the API contract ([ADR-0010](../adr/0010-generate-dynamic-http-client-with-orval.md)) |
| Shared UI              | Component       | Translations (EN/PT, [ADR-0019](../adr/0019-internationalization-of-the-web-application-%28english-and-portuguese%29.md)), client-side form checks, toasts, confirmation dialogs and common widgets ([ADR-0055](../adr/0055-ui-consistency-and-input-validation-after-the-sprint-2-review.md)) |
| Back-End Application   | Container       | External to this view; API |
| Asset Host             | External System | External to this view; 3D models and textures |

#### Interfaces

| Interface        | Provided by            | Required by                                         | Purpose |
| :--------------- | :--------------------- | :-------------------------------------------------- | :------ |
| User Interface   | App Shell & Navigation | System User                                         | Menu, routes and pages |
| Route Protection | Session & Route Guard  | App Shell & Navigation                              | Access rule of each route, from the page catalogue |
| Pages            | Feature Pages          | App Shell & Navigation                              | The page of each route, loaded when opened |
| 3D Scene         | 3D Kitchen Viewer      | Feature Pages (visualization and kitchen configuration pages) | The 3D scene of the active kitchen, or of the kitchen of a plan |
| Pending Pizzas   | Pending Pizza Feed     | Feature Pages (visualization page), 3D Kitchen Viewer (operational mode) | Pizzas, state of the connection, time of the last successful read and "Resync" |
| Shared Widgets   | Shared UI              | Feature Pages, 3D Kitchen Viewer, Pending Pizza Feed | Translations, form checks, toasts and confirmations |
| API Calls        | API Client             | Feature Pages, 3D Kitchen Viewer, Pending Pizza Feed, Session & Route Guard | Generated calls and API modules (`/auth` for the guard) |
| Back-End API     | Back-End Application   | API Client                                          | Every call of the Web Application, including the 3D viewer, under `/api/v2` |
| Asset Delivery   | Asset Host             | 3D Kitchen Viewer                                   | Models and textures referenced by URL/URI ([ADR-0026](../adr/0026-asset-references-strategy.md)) |

### Level 3 Logical View - AI Scheduling Module

This view shows the components of the AI Scheduling Module and how they relate to the Back-End Application. Each component has one responsibility: communication (Request Handler), data representation and validation (Knowledge Base) and domain logic (BOM, Requirements and Scheduling). Scheduling (AI07) does not use the Knowledge Base: its snapshot is turned into a Prolog term and calculated directly.

```mermaid
flowchart TB
    backend["<b>Back-End Application</b><br/>[Container]"]
    manager(["<b>LaPrizza Manager</b><br/>[Person]<br/>Pull path only (AI01 demo)."])

    subgraph ai["AI Scheduling Module [Container]&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;"]
        iService@{ shape: sm-circ }
        iPull@{ shape: sm-circ }
        server["<b>Request Handler</b><br/>[Component]<br/>Routes, service key, request<br/>validation and errors."]
        iKb@{ shape: sm-circ }
        kb["<b>Knowledge Base</b><br/>[Component]<br/>Validates the snapshot, loads it<br/>as facts and clears them after use."]
        iReq@{ shape: sm-circ }
        req["<b>Requirements</b><br/>[Component]<br/>Daily net needs of the forecast<br/>and purchase plan by supplier."]
        iBom@{ shape: sm-circ }
        bom["<b>BOM</b><br/>[Component]<br/>Expands the orders through the BOM<br/>and compares with the stock."]
        iSched@{ shape: sm-circ }
        sched["<b>Scheduling</b><br/>[Component]<br/>Turns the queue snapshot into an instance,<br/>decodes a sequence and checks the plan."]
    end

    iSnapshot@{ shape: sm-circ }

    backend -.-> iService
    manager -.-> iPull
    iService ---|"Service Routes"| server
    iPull ---|"Pull Routes"| server
    server -.-> iKb
    server -.->|"pull path"| iSnapshot
    iKb ---|"Load & Calculate"| kb
    kb -.-> iReq
    kb -.-> iBom
    iReq ---|"Requirements Calculation"| req
    req -.->|"reuses the expansion"| iBom
    iBom ---|"BOM Calculation"| bom
    server -.-> iSched
    iSched ---|"Schedule Calculation"| sched
    iSnapshot ---|"Snapshot API"| backend

    classDef person fill:#08427b,stroke:#073b6f,color:#fff
    classDef container fill:#438dd5,stroke:#3c7fc0,color:#fff
    classDef component fill:#85bbf0,stroke:#5d9fd8,color:#000
    classDef iface fill:#ffffff,stroke:#444444,stroke-width:2px

    class manager person
    class backend container
    class server,kb,bom,req,sched component
    class iService,iPull,iKb,iReq,iBom,iSnapshot,iSched iface
    style ai fill:none,stroke:#888,stroke-dasharray:5 5
```

#### Element Catalogue

| Element              | Type      | Responsibility |
| :------------------- | :-------- | :------------- |
| Request Handler      | Component | Accepts requests only from the same machine; checks the service key (`/service/*`) or forwards the Manager token (pull path); validates `scenarioId` and `stockMode`, or the shape of a schedule request; maps errors to the back end's error format (400, 401, 404, 405, 422, 500, 503, 504) |
| Knowledge Base       | Component | Validates the whole snapshot and loads it as facts in one step, runs the calculation and clears the facts; calculations run one at a time ([ADR-0021](../adr/0021-knowledge-base-loaded-per-calculation.md)) |
| BOM                  | Component | Expands the order lines through the BOM, uses the aggregate stock first and expands only what is missing of a produced aggregate ([ADR-0040](../adr/0040-product-aggregates-and-stock-first-bom-expansion.md)); returns items, shortages, production and warnings, or `invalid_data` |
| Scheduling           | Component | `schedule_api.pl`, `schedule_plan.pl`, `schedule_snapshot.pl`, `schedule_model.pl`, `exhaustive.pl`, `readiness_gap.pl` (later cooking starts to make the readiness gap smaller, in every algorithm), `schedule_heuristic.pl`, `constructive.pl`, `insertion.pl` and `best_of_both.pl` (common interface, the two heuristics of AI12 and the mode that keeps the better plan): turns the queue and kitchen snapshot into an instance with durations from the versioned timing rules, runs `baseline`, `exhaustive`, `constructive`, `insertion-local-search` or `best-of-both`, decodes with the shared best-fit rule, checks the schedule independently and returns the plan with both objective totals (AI07) |
| Requirements         | Component | Derives the daily net needs of the forecast through the BOM and the stock, and allocates them to the cheapest on-time offer, then the earliest late one ([ADR-0058](../adr/0058-requirements-planning-with-chronological-net-needs-and-on-time-cheapest-supplier.md)) |
| Back-End Application | Container | External to this view; builds the snapshot and calls the service routes |
| LaPrizza Manager     | Person    | External to this view; calls the pull routes directly with a token (AI01 demonstration) |

#### Interfaces

| Interface                | Provided by          | Required by          | Purpose |
| :----------------------- | :------------------- | :------------------- | :------ |
| Service Routes           | Request Handler      | Back-End Application | `POST /service/bom` and `POST /service/requirements`: calculation with the snapshot in the body (push, AI05), contract in [AI Service Interface](../flows/ai-service-access/service-interface.md); `POST /service/schedule` (AI07), contract in [Scheduling Contract](../flows/ai-preparation-scheduling/schedule-contract.md) |
| Pull Routes              | Request Handler      | LaPrizza Manager     | `POST /bom` and `POST /requirements`: calculation that fetches the snapshot from the back end (pull, AI01) |
| Snapshot API             | Back-End Application | Request Handler      | `GET /ai-data/snapshot`: snapshot of the scenario (pull path only), [ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md) |
| Load & Calculate         | Knowledge Base       | Request Handler      | Loads the snapshot, runs a calculation and clears the facts |
| Requirements Calculation | Requirements         | Knowledge Base       | Daily net needs and purchase plan |
| BOM Calculation          | BOM                  | Knowledge Base, Requirements | BOM expansion, also reused by the requirements calculation |
| Schedule Calculation     | Scheduling           | Request Handler      | Preparation plan of the pending pizzas (`schedule_response/3`) |

`GET /health` is also provided by the Request Handler for operations (liveness check; it never calls the back end).

### Level 3 Development View - Back-End

This view shows how the code of the Back-End Application is decomposed into modules and elements, and the dependencies between the modules.

```mermaid
flowchart LR
    subgraph backend["Back-End Application [Container] - src/&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;"]
        subgraph api["<b>api</b> [Module]"]
            Routes["<b>Routes & Controllers</b><br/>[Element]<br/>Map the endpoints to the use cases<br/>and build the responses."]
            AuthMiddleware["<b>Authorization Middleware</b><br/>[Element]<br/>Verifies the access token and<br/>the permission of the route."]
        end
        subgraph app["<b>application</b> [Module]"]
            UseCases["<b>Use Cases</b><br/>[Element]<br/>Coordinate the domain rules<br/>and the injected repositories."]
            DTOs["<b>DTO Mappers</b><br/>[Element]<br/>Map stored data to the<br/>data returned by the API."]
        end
        subgraph dom["<b>domain</b> [Module]"]
            Rules["<b>Aggregate Rules & Schemas</b><br/>[Element]<br/>Validation per aggregate and<br/>schemas of the 3D configurations."]
            Permissions["<b>Permission Matrix</b><br/>[Element]<br/>Roles, permissions and<br/>shared rules."]
        end
        subgraph infra["<b>infrastructure</b> [Module]"]
            Persistence["<b>Persistence</b><br/>[Element]<br/>Repositories, connection,<br/>migrations and seed."]
            Security["<b>Security Services</b><br/>[Element]<br/>Password hashing and<br/>access tokens."]
            Clients["<b>External Service Clients</b><br/>[Element]<br/>AI service, cache, e-mail<br/>and identity provider."]
            Config["<b>Config</b><br/>[Element]<br/>Environment and secrets."]
        end
    end

    api -.->|"imports"| app
    api -.->|"wires dependencies from"| infra
    app -.->|"imports"| dom
    app -.->|"imports default<br/>implementations from"| infra
    infra -.->|"imports enums from"| dom

    classDef component fill:#85bbf0,stroke:#5d9fd8,color:#000

    class Routes,AuthMiddleware,UseCases,DTOs,Rules,Permissions,Persistence,Security,Clients,Config component
    style backend fill:none,stroke:#888,stroke-dasharray:5 5
    style api fill:none,stroke:#888,stroke-dasharray:5 5
    style app fill:none,stroke:#888,stroke-dasharray:5 5
    style dom fill:none,stroke:#888,stroke-dasharray:5 5
    style infra fill:none,stroke:#888,stroke-dasharray:5 5
```

#### Element Catalogue

|       Module       | Element                   | Responsibility |
| :----------------: | :------------------------ | :------------- |
|      **api**       |                           | Entry point of the back end for its clients |
|                    | Routes & Controllers      | Map the endpoints under `/api/v2` (and the deprecated `/api/v1` alias) to the use cases and build the responses and status codes |
|                    | Authorization Middleware  | Verifies the access token on protected routes and checks the permission of the route against the role matrix ([ADR-0053](../adr/0053-permission-based-authorization-matrix.md)) |
|  **application**   |                           | Orchestrates the business functionality |
|                    | Use Cases                 | Implement each use case, coordinating the domain rules and the repositories received as parameters |
|                    | DTO Mappers               | Map the stored data to the data returned by the API, so internal fields are not exposed to clients |
|     **domain**     |                           | Business knowledge, independent of frameworks and persistence |
|                    | Aggregate Rules & Schemas | One module per aggregate with pure validation functions and value factories over plain objects, reporting violations with a domain error; plus the schemas of the kitchen and assembly line configurations, checked before the rules |
|                    | Permission Matrix         | Roles and the permissions of each role ([ADR-0053](../adr/0053-permission-based-authorization-matrix.md)), plus the material and spatial rules shared by several aggregates |
| **infrastructure** |                           | Technical implementations that support the other modules |
|                    | Persistence               | Repositories passed to the use cases as parameters, database connection, document mapping, migrations and the reproducible seed data |
|                    | Security Services         | Password hashing and generation and validation of the access tokens |
|                    | External Service Clients  | AI service client (service key, timeout, answers mapped to 200, 422, 503 or 504), cache-aside with expiry and invalidation by namespace, disabled when not configured ([ADR-0016](../adr/0016-introduce-redis-for-caching.md)), e-mail sender ([ADR-0024](../adr/0024-e-mail-delivery-with-nodemailer-and-mailpit.md)) and identity provider client ([ADR-0056](../adr/0056-external-authentication-with-openid-connect.md)) |
|                    | Config                    | Environment configuration and secrets used by the infrastructure |

**Difference from [ADR-0001](../adr/0001-layered-domain-driven-design-%28ddd%29-architecture.md).** The domain depends on nothing, as decided. The inversion of the dependency on persistence is done by **parameter injection**, not by interface files in the domain: each use case receives its repositories as parameters (for example `listConfigurations(kitchenRepo = defaultKitchenRepo)`, or `createPlanningService({ loadSnapshot, aiServiceClient, planningRunRepository })`). The default value is the persistence implementation, so the application module imports it; the tests pass mocks instead ([ADR-0033](../adr/0033-mock-based-unit-testing.md)). The `api` module is the composition root of the modules that need wiring (authentication, AI data and planning), so it also imports infrastructure. A few infrastructure models import enums from the domain (roles, account status).

### Level 3 Development View - Web Application

This view shows how the code of the Web Application is decomposed into modules and which module may use which. The pages are organized by feature ([ADR-0007](../adr/0007-web-application-%28spa%29-technology-and-structure.md)); the dependencies below are the ones found in the imports of the code.

```plantuml
@startuml
title LaPrizza - Level 3 Development View - Web Application
!pragma layout smetana
left to right direction
skinparam componentStyle rectangle

package "Web Application [Container]" {
    package "entry [Module]" as entry {
        component "Bootstrap & Routes\n[Element]" as Boot
    }
    package "features [Module]" as features {
        component "Feature Registry\n[Element]" as Registry
        component "Feature Folders\n[Element]" as Pages
        [3D Viewer\n<<Element>>] as Viewer
    }
    package "shared [Module]" as shared {
        component "HTTP Client\n[Element]" as Http
        component "Session & Guard\n[Element]" as Auth
        component "UI, Forms & Feedback\n[Element]" as Ui
    }
    package "api [Module]" as api {
        component "Generated Client\n[Element]" as Generated
        component "Client Adapter\n[Element]" as Mutator
    }
}

Boot ..> Registry : <<import>>
Boot ..> Http : <<import>>
Boot ..> Auth : <<import>>
Boot ..> Ui : <<import>>
Registry ..> Pages : <<lazy import>>
Registry ..> Viewer : <<lazy import>>
Pages ..> Http : <<import>>
Pages ..> Auth : <<import>>
Pages ..> Ui : <<import>>
Pages ..> Generated : <<import>>
Pages ..> Viewer : <<import>>
Viewer ..> Pages : <<import>>
Viewer ..> Http : <<import>>
Viewer ..> Auth : <<import>>
Viewer ..> Ui : <<import>>
Viewer ..> Generated : <<import>>
Generated ..> Mutator : <<import>>
Mutator ..> Http : <<import>>
Ui ..> Registry : <<import>>\n(menu, breadcrumbs)
@enduml
```

#### Element Catalogue

|   Module     | Element              | Responsibility |
| :----------: | :------------------- | :------------- |
| **entry**    |                      | Starting point of the Web Application |
|              | Bootstrap & Routes   | Starts the request cache, the session, the translations and the theme, and builds one route per page of the Feature Registry, each one behind the route guard |
| **features** |                      | One folder per page, plus the registry |
|              | Feature Registry     | Declares the 28 pages (path, label, whether a session is needed, permission and lazy loader) and builds the menu from them ([ADR-0054](../adr/0054-permission-driven-navigation-in-the-web-application.md)) |
|              | Feature Folders      | One folder per page with its page, form, detail, API module and error mapping; the AI page (WEB07) has its own sub-folders for forecasts, suppliers, planning, runs and the parts they share |
|              | 3D Viewer            | Scene, lighting, controls, camera, models and textures of the kitchen, the playback of a plan (VIS08), the choice of the plan (WEB11), the special pizza (VIS09) and the operational mode (BCK17, WEB10). Its integration component, `KitchenViewer`, is in the kitchen configuration folder |
| **shared**   |                      | Code used by every feature; holds no page |
|              | HTTP Client          | Base URL `/api/v2`, timeouts, normalized API errors, the request cache and its invalidation |
|              | Session & Guard      | Session store, token refresh, permissions of the session, route guard, and the helpers of external login and account activation |
|              | UI, Forms & Feedback | Layout, breadcrumbs and common widgets, client-side form validation, toasts and confirmations, translations and theme |
| **api**      |                      | Client generated from the contract of the back end |
|              | Generated Client     | Calls and types generated from the API contract of the back end; regenerated, never edited by hand ([ADR-0010](../adr/0010-generate-dynamic-http-client-with-orval.md)) |
|              | Client Adapter       | The only hand-written element of the module: sends every generated call through the HTTP Client |

#### Constraints

- `entry` imports only the Feature Registry and `shared`; pages are reached only through the lazy loader of the registry, so each page is loaded only when it is opened.
- A feature folder imports `shared` and the `api` module. No feature makes requests directly: every request goes through the HTTP Client, so timeouts, `/api/v2` and the error format are the same everywhere.
- The Generated Client is regenerated from the API contract and is not edited; its only link to the rest of the code is the Client Adapter.
- `shared` holds no page. **Exception:** the layout and the breadcrumbs of UI, Forms & Feedback read the Feature Registry to build the menu and the breadcrumbs.
- A feature folder may import another feature folder only to reuse a part of a related page. The imports found in the code are:

| From (feature)              | To (feature)                | What is reused |
| :-------------------------- | :-------------------------- | :------------- |
| Kitchen configuration       | Assembly line configuration | API module, section and picker of the assembly line |
| Assembly line configuration | Kitchen configuration       | Configuration form and layout details |
| Kitchen configuration       | 3D Viewer                   | Kitchen scene, playback, versions of the plan, operational mode, walls and textures, used by `KitchenViewer` and the form |
| Kitchen configuration       | AI                          | Number and date formats |
| 3D Viewer                   | Kitchen configuration       | `KitchenViewer`, embedded by the visualization page, and the floor plan |
| 3D Viewer                   | Orders                      | Pending pizza feed, progress of a pizza and formats |
| 3D Viewer                   | AI                          | Details and metrics of a plan |
| AI                          | Orders                      | Pizzas of the queue, for the inputs of a plan |
| Orders                      | Catalogue, Products         | Pictures of the pizzas and product references |
| Home                        | Catalogue, Pizza quiz, Products, Stock, Users | Parts shown in the home page |
| Pizza quiz                  | Catalogue, Products         | Menu cards and product references |
| Predefined pizzas           | Products                    | Product references |
| Products                    | Product size configurations | Size configurations shown in the product page |
| Product size configurations | Products                    | Product references and error mapping |
| Catalogue                   | Products                    | Product references |

**Known limitation.** Three pairs of feature folders depend on each other in both directions (kitchen and assembly line configuration, kitchen configuration and 3D viewer, products and size configurations). The application builds and works, but these folders cannot be changed or removed independently. Moving the shared parts to `shared` or merging the pairs would remove the cycles.

### Level 3 Component and Connector View

This view shows the interfaces provided and required by the feature modules of the Back-End Application, with the other containers as their clients or providers. A circle joined by a solid line is an interface provided by that element; a dotted arrow means the source element requires that interface.

```mermaid
flowchart LR
    webApp["<b>Web Application</b><br/>[Container]"]

    IAuth@{ shape: sm-circ }
    IUser@{ shape: sm-circ }
    IProd@{ shape: sm-circ }
    IPizza@{ shape: sm-circ }
    IStock@{ shape: sm-circ }
    IKitchen@{ shape: sm-circ }
    IPlanning@{ shape: sm-circ }
    IShared@{ shape: sm-circ }

    subgraph backend["Back-End Application [Container]"]
        AuthMod["<b>Auth Module</b><br/>[Component]"]
        UsersMod["<b>Users & Customers Module</b><br/>[Component]"]
        ProdMod["<b>Products Module</b><br/>[Component]"]
        PizzaMod["<b>Pizza Config Module</b><br/>[Component]"]
        StockMod["<b>Stock Module</b><br/>[Component]"]
        KitchenMod["<b>Kitchen Configuration Module</b><br/>[Component]"]
        PlanningMod["<b>Planning Module</b><br/>[Component]"]
        SharedMod["<b>Shared Resources Module</b><br/>[Component]"]
    end

    IAi@{ shape: sm-circ }
    ai["<b>AI Scheduling Module</b><br/>[Container]"]

    webApp -.-> IAuth
    webApp -.-> IUser
    webApp -.-> IProd
    webApp -.-> IPizza
    webApp -.-> IStock
    webApp -.-> IKitchen
    webApp -.-> IPlanning
    webApp -.-> IShared
    IAuth ---|"Auth API"| AuthMod
    IUser ---|"Users & Customers API"| UsersMod
    IProd ---|"Products API"| ProdMod
    IPizza ---|"Pizza API"| PizzaMod
    IStock ---|"Stock API"| StockMod
    IKitchen ---|"Kitchen API"| KitchenMod
    IPlanning ---|"Planning API"| PlanningMod
    IShared ---|"Shared Resources API"| SharedMod
    PlanningMod -.-> IAi
    IAi ---|"AI Service API"| ai

    classDef container fill:#438dd5,stroke:#3c7fc0,color:#fff
    classDef component fill:#85bbf0,stroke:#5d9fd8,color:#000
    classDef iface fill:#ffffff,stroke:#444444,stroke-width:2px

    class webApp,ai container
    class AuthMod,UsersMod,ProdMod,PizzaMod,StockMod,KitchenMod,PlanningMod,SharedMod component
    class IAuth,IUser,IProd,IPizza,IStock,IKitchen,IPlanning,IShared,IAi iface
    style backend fill:none,stroke:#888,stroke-dasharray:5 5
```

#### Element Catalogue

| Element                      | Type      | Provides              | Requires |
| :--------------------------- | :-------- | :-------------------- | :------- |
| Auth Module                  | Component | Auth API              | |
| Users & Customers Module     | Component | Users & Customers API | |
| Products Module              | Component | Products API          | |
| Pizza Config Module          | Component | Pizza API             | |
| Stock Module                 | Component | Stock API             | |
| Kitchen Configuration Module | Component | Kitchen API           | |
| Planning Module              | Component | Planning API          | AI Service API |
| Shared Resources Module      | Component | Shared Resources API  | |
| AI Scheduling Module         | Container | AI Service API        | |
| Web Application              | Container |                       | Every API of the Back-End Application |

#### Interfaces

| Interface             | Provided by                  | Required by                               | Purpose |
| :-------------------- | :--------------------------- | :---------------------------------------- | :------ |
| Auth API              | Auth Module                  | Web Application                           | Local and external login, sessions, password recovery, account activation and the permissions of the session (`/auth`) |
| Users & Customers API | Users & Customers Module     | Web Application                           | Users, roles and activation invitations; customer profiles |
| Products API          | Products Module              | Web Application                           | Products and their aggregates, categories, allergens and the catalogue |
| Pizza API             | Pizza Config Module          | Web Application                           | Pizza sizes, component types, component size configurations and predefined pizzas |
| Stock API             | Stock Module                 | Web Application                           | Inventory quantities and adjustments |
| Kitchen API           | Kitchen Configuration Module | Web Application (including the 3D viewer) | Import, activation and consultation of kitchen and assembly line configurations, and the active kitchen layout |
| Planning API          | Planning Module              | Web Application                           | Forecasts, supplier scenarios, product export, BOM and requirements executions, the saved runs and the preparation plan proposal (`/forecasts`, `/supplier-scenarios`, `/ai-data`, `/planning`) |
| Shared Resources API  | Shared Resources Module      | Web Application                           | Upload, list, download and delete shared files |
| AI Service API        | AI Scheduling Module         | Planning Module                           | `POST /service/bom` and `POST /service/requirements` with the service key, contract in [AI Service Interface](../flows/ai-service-access/service-interface.md); `POST /service/schedule`, contract in [Scheduling Contract](../flows/ai-preparation-scheduling/schedule-contract.md) |

### Level 3 Process View

This view shows how the components of the containers interact in each use case. It is documented per aggregate as C4 dynamic diagrams in the `docs/flows` folder, where the README of each aggregate holds the notation key and the element catalogue.

#### Kitchen Configuration Flows

| Use Case | Interaction | Containers involved | ADRs |
| :------- | :---------- | :------------------ | :--- |
| [UC1 - Create / Import Kitchen Configuration](../flows/kitchen-configuration/create-import-kitchen-configuration.md) | The file is read in the browser and sent to the back end; the structure and the domain rules are validated; the configuration is stored inactive | Web Application, Back-End Application, Database | [ADR-0025](../adr/0025-strorage-model-of-kitchen-configurations.md), [ADR-0026](../adr/0026-asset-references-strategy.md), [ADR-0027](../adr/0027-content-validation-strategy.md), [ADR-0031](../adr/0031-import-approach.md) |
| [UC2 - Activate Kitchen Configuration](../flows/kitchen-configuration/activate-kitchen-configuration.md) | The previous configuration is deactivated and the new one activated, restoring the previous one if the second step fails; at most one configuration is active; the 3D viewer is reloaded | Web Application, Back-End Application, Database | [ADR-0028](../adr/0028-atomic-activation-strategy.md), [ADR-0032](../adr/0032-viewer-reload-mechanism-in-the-frontend.md) |
| [UC3 - Get Active Kitchen Configuration](../flows/kitchen-configuration/get-active-kitchen-configuration.md) | The viewer fetches the active layout and loads its assets by URL/URI; 404 when none is active, with no fallback | Web Application, Back-End Application, Database, Asset Host | [ADR-0026](../adr/0026-asset-references-strategy.md), [ADR-0030](../adr/0030-active-configuration-endpoint-and-no-fallback-policy.md) |

The context, container and component views of the feature are in the [Kitchen Configuration C4 Views](../flows/kitchen-configuration/c4-views.md).

#### Kitchen Layout Flows

| Use Case | Interaction | Containers involved | ADRs |
| :------- | :---------- | :------------------ | :--- |
| [VIS02 UC1 - View the Kitchen Layout](../flows/kitchen-layout/view-kitchen-layout.md) | The viewer reads the active configuration and draws the floor, the walls and each element at its position, rotation and size, with its furniture model; without an active configuration nothing is drawn | Web Application, Back-End Application, Database | [ADR-0030](../adr/0030-active-configuration-endpoint-and-no-fallback-policy.md), [ADR-0039](../adr/0039-adoption-of-r3f-for-3d-module-integration.md) |

The layout properties, the models of each element and the element catalogue are in the [Kitchen Layout README](../flows/kitchen-layout/README.md).

#### 3D Visualization Flows

These flows run in the browser, inside the Web Application: the 3D Kitchen Viewer and its components are the participants (C4 dynamic, Level 3), listed in the element catalogue of each README.

| Use Case | Interaction | Containers involved | ADRs |
| :------- | :---------- | :------------------ | :--- |
| [VIS03 UC1 - View the Automated Assembly Line](../flows/assembly-line/view-assembly-line.md) | The viewer reads the assembly line referenced by the active kitchen and places it at the position of the placement; a broken reference is reported, never replaced | Web Application, Back-End Application, Database | [ADR-0042](../adr/0042-assembly-line-referenced-by-kitchen.md) |
| [VIS04 UC1 - View Textured Models](../flows/textures-and-materials/view-textured-models.md) | Every element and the floor are drawn with the textures of their material, loaded from the Asset Host; a missing texture does not break the scene | Web Application, Asset Host | [ADR-0026](../adr/0026-asset-references-strategy.md) |
| [VIS05 UC1 - View Lit Kitchen Scene](../flows/scene-lighting/view-lit-kitchen-scene.md) | The scene is lit by five lights at fixed positions derived from the room, three of them casting shadows | Web Application | [ADR-0044](../adr/0044-scene-lighting-setup.md) |
| [VIS06 UC1-UC4 - Lighting Controls](../flows/scene-lighting/switch-light-on-off.md) | Switch lights on and off, change colour and intensity, adjust the spotlight angle and penumbra, and reset ([UC2](../flows/scene-lighting/change-light-colour-and-intensity.md), [UC3](../flows/scene-lighting/adjust-spotlight-angle-and-penumbra.md), [UC4](../flows/scene-lighting/reset-lighting.md)) | Web Application | [ADR-0045](../adr/0045-lighting-controls-with-lil-gui.md) |
| [VIS07 UC1-UC4 - Camera Interaction](../flows/camera-interaction/pan-camera.md) | Pan, orbit and dolly the perspective camera within limits derived from the kitchen, and reset the view ([UC2](../flows/camera-interaction/orbit-camera.md), [UC3](../flows/camera-interaction/dolly-camera.md), [UC4](../flows/camera-interaction/reset-view.md)) | Web Application | [ADR-0050](../adr/0050-perspective-camera-controls-with-limits-derived-from-the-kitchen.md) |

The rules, the lighting and camera parameters and the element catalogues are in the READMEs of [Assembly Line](../flows/assembly-line/README.md), [Textures and Materials](../flows/textures-and-materials/README.md), [Scene Lighting](../flows/scene-lighting/README.md) and [Camera Interaction](../flows/camera-interaction/README.md).

The page of the viewer joins the plan, the pending pizzas and the session:

| Use Case | Interaction | Containers involved | ADRs |
| :------- | :---------- | :------------------ | :--- |
| [WEB11 UC1-UC4 - Planning Data in the Viewer](../flows/planning-viewer-integration/README.md#from-the-queue-to-the-3d-kitchen) | The Manager generates a plan from the queue and plays it in the 3D kitchen, or plays a special pizza that is never stored | Web Application, Back-End Application, AI Scheduling Module | [ADR-0072](../adr/0072-replay-a-plan-in-its-own-versions.md) |
| [WEB10 UC1 - Open the Viewer with a Valid Session](../flows/planning-viewer-integration/README.md#lifecycle-of-the-viewer-web10) | The route guard checks the session and `kitchen:read`; leaving the page cancels the requests and releases the scene | Web Application, Back-End Application | [ADR-0054](../adr/0054-permission-driven-navigation-in-the-web-application.md) |
| [WEB10 UC2 - Follow the Pending Pizzas](../flows/planning-viewer-integration/README.md#pending-pizzas-in-the-viewer-web10) | The page reads the queue every 10 s with one shared request and keeps one row per pizza | Web Application, Back-End Application | [ADR-0071](../adr/0071-polling-for-the-pending-order-feed.md) |
| [WEB10 UC3 - Recover from a Connection or Session Failure](../flows/planning-viewer-integration/README.md#failure-and-recovery-web10) | The last pizzas stay with a warning, the recording is blocked and the read is repeated with a growing wait; an expired token is renewed and an ended session asks for a login | Web Application, Back-End Application | [ADR-0043](../adr/0043-secure-session-handling-in-the-api-and-the-spa.md), [ADR-0071](../adr/0071-polling-for-the-pending-order-feed.md) |
| [WEB10 UC4 - Handle an Incompatible Plan](../flows/planning-viewer-integration/README.md#incompatible-plans-and-replanning-web10) | The Active plan is compared with the active kitchen and its resource version; when they differ the execution stops, with the reason and a way to plan again | Web Application, Back-End Application | [ADR-0072](../adr/0072-replay-a-plan-in-its-own-versions.md) |
| [WEB10 UC5 - Restore the View after a Reload](../flows/planning-viewer-integration/README.md#restore-after-a-reload-web10) | The plan comes from the address and the camera position from the session storage; the plan, the kitchen and the queue are read again | Web Application, Back-End Application | - |
| [VIS09 UC1-UC3 - Choose a Special Pizza](../flows/special-pizza-selection/README.md) | The Manager chooses the size and the ingredients over the 3D kitchen; the page checks them with the menu and the timing rules of the active kitchen and creates a simulated request, which is not sent | Web Application, Back-End Application | [ADR-0075](../adr/0075-special-pizza-panel-as-html-over-the-canvas.md) |

#### AI Planning Flows

All the use cases below involve the Web Application, the Back-End Application and the Database; UC9 also involves the AI Scheduling Module.

| Use Case | Interaction | ADRs |
| :------- | :---------- | :--- |
| [UC1 - Create Forecast](../flows/ai-planning/create-forecast.md) | The form is checked in the browser; the back end validates the request and the forecast rules and assigns the next version of the name | [ADR-0046](../adr/0046-immutable-versioned-forecasts-and-supplier-scenarios.md) |
| [UC2 - List and Consult Forecasts](../flows/ai-planning/list-and-consult-forecasts.md) | Only active versions are listed, grouped by name; the detail comes from the list | [ADR-0046](../adr/0046-immutable-versioned-forecasts-and-supplier-scenarios.md) |
| [UC3 - Edit Forecast (new version)](../flows/ai-planning/edit-forecast.md) | Saving with the same name creates the next version; the edited version is never changed | [ADR-0046](../adr/0046-immutable-versioned-forecasts-and-supplier-scenarios.md), [ADR-0047](../adr/0047-recording-planning-runs-with-their-input-versions.md) |
| [UC4 - Delete (Deactivate) Forecast](../flows/ai-planning/deactivate-forecast.md) | After a confirmation, the forecast is deactivated and kept for the saved runs | [ADR-0046](../adr/0046-immutable-versioned-forecasts-and-supplier-scenarios.md) |
| [UC5 - Export Products](../flows/ai-planning/export-products.md) | The products that can be bought are exported as a file | [ADR-0048](../adr/0048-supplier-import-with-client-side-checks-and-server-dry-run.md) |
| [UC6 - Import Supplier Scenario](../flows/ai-planning/import-supplier-scenario.md) | Parse and structure checks in the browser, server dry-run, preview, then save on confirmation | [ADR-0046](../adr/0046-immutable-versioned-forecasts-and-supplier-scenarios.md), [ADR-0048](../adr/0048-supplier-import-with-client-side-checks-and-server-dry-run.md) |
| [UC7 - List and Consult Supplier Scenarios](../flows/ai-planning/list-and-consult-supplier-scenarios.md) | Only active versions are listed; offers are shown as simulated, products without offers as "No configured supplier" | [ADR-0046](../adr/0046-immutable-versioned-forecasts-and-supplier-scenarios.md) |
| [UC8 - Deactivate Supplier Scenario](../flows/ai-planning/deactivate-supplier-scenario.md) | After a confirmation, the scenario is deactivated and kept for the saved runs | [ADR-0046](../adr/0046-immutable-versioned-forecasts-and-supplier-scenarios.md) |
| [UC9 - Execute Forecast](../flows/ai-planning/execute-forecast.md) | The back end builds the snapshot, calls the AI Scheduling Module with the service key and saves the run; stock is never changed (see the [Level 2 Process View](#level-2-process-view)) | [ADR-0047](../adr/0047-recording-planning-runs-with-their-input-versions.md), [ADR-0049](../adr/0049-synchronous-ai-execution-with-duplicate-submission-guard.md) |
| [UC10 - Consult Planning Results](../flows/ai-planning/consult-planning-results.md) | Saved runs are listed with the versions of their inputs; one run is opened with its full plan | [ADR-0047](../adr/0047-recording-planning-runs-with-their-input-versions.md) |

The API summary, the business rules and the element catalogue of the feature are in the [AI Planning README](../flows/ai-planning/README.md).

#### AI Bill of Materials Flows

| Use Case | Interaction | Containers involved | ADRs |
| :------- | :---------- | :------------------ | :--- |
| [UC1 - Define Product Aggregates](../flows/ai-bill-of-materials/define-product-aggregates.md) | The aggregate is validated against the domain rules (one level, items active and not pizzas) and saved with the product; the planning caches are invalidated | Back-End Application, Database | [ADR-0040](../adr/0040-product-aggregates-and-stock-first-bom-expansion.md) |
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
| [UC1 - Provide Planning Snapshot](../flows/ai-knowledge-base/provide-planning-snapshot.md) | The back end builds the planning snapshot from the current data; the AI Scheduling Module fetches it with the Manager token (pull) or receives it from the back end (push) | AI Scheduling Module, Back-End Application, Database | [ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md) |
| [UC2 - Build Knowledge Base](../flows/ai-knowledge-base/build-knowledge-base.md) | The snapshot is validated as a whole and loaded as facts in one step, or rejected with 422 | AI Scheduling Module | [ADR-0021](../adr/0021-knowledge-base-loaded-per-calculation.md) |
| [UC3 - Refresh Data per Calculation](../flows/ai-knowledge-base/refresh-per-calculation.md) | Each calculation gets a new snapshot; calculations run one at a time and the knowledge base is cleared after use | Web Application, Back-End Application, Database, AI Scheduling Module | [ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md), [ADR-0021](../adr/0021-knowledge-base-loaded-per-calculation.md) |

The API summary, the snapshot format and the facts of the knowledge base are in the [AI Knowledge Base README](../flows/ai-knowledge-base/README.md).

#### AI Service Access Flows

| Use Case | Interaction | Containers involved | ADRs |
| :------- | :---------- | :------------------ | :--- |
| [AI05 UC1 - Calculate Bill of Materials](../flows/ai-service-access/calculate-bom.md) | The Manager executes the BOM in the Web Application; the back end checks `planning:execute`, builds the snapshot, calls `POST /service/bom` with the service key and saves the run | Web Application, Back-End Application, Database, AI Scheduling Module | [ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md), [ADR-0047](../adr/0047-recording-planning-runs-with-their-input-versions.md), [ADR-0049](../adr/0049-synchronous-ai-execution-with-duplicate-submission-guard.md) |
| [AI05 UC4 - Request a Calculation from the AI Service](../flows/ai-service-access/request-calculation.md) | The AI Scheduling Module accepts only the service key on `/service/*`, validates the request and the snapshot, and answers 200, 400, 401 or 422 | Back-End Application, AI Scheduling Module | [ADR-0021](../adr/0021-knowledge-base-loaded-per-calculation.md) |

The contract of the service routes is in [AI Service Interface](../flows/ai-service-access/service-interface.md); the outcomes seen by the Web Application and the element catalogue are in the [AI Service Access README](../flows/ai-service-access/README.md).

#### AI Preparation Scheduling Flows

| Use Case | Interaction | Containers involved | ADRs |
| :------- | :---------- | :------------------ | :--- |
| [AI07 UC1 - Propose a Preparation Plan](../flows/ai-preparation-scheduling/propose-schedule.md) | The Manager asks for a plan with `baseline`, `exhaustive` or one of the heuristics of AI12; the back end checks `planning:execute`, reads the pending orders and the active kitchen configuration, leaves out the orders it cannot plan, calls `POST /service/schedule` with the service key and returns the plan as a proposal; nothing is saved | Back-End Application, Database, AI Scheduling Module | [ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md), [ADR-0053](../adr/0053-permission-based-authorization-matrix.md) |
| [AI07 UC2 - Request a Schedule from the AI Service](../flows/ai-preparation-scheduling/request-schedule.md) | The AI Scheduling Module checks the key, turns the snapshot into an instance, runs the algorithm with the shared decoder, checks the schedule and answers 200, 400, 401 or 422 | Back-End Application, AI Scheduling Module | [ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md), [ADR-0018](../adr/0018-secrets-management-strategy.md) |

The planning model, the algorithms and the element catalogue are in the [AI Preparation Scheduling README](../flows/ai-preparation-scheduling/README.md); the contract is in [Scheduling Contract](../flows/ai-preparation-scheduling/schedule-contract.md) and the demonstration cases in [Scheduling Scenarios](../flows/ai-preparation-scheduling/schedule-scenarios.md).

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

| Attribute | Scenario and Expected Result | Architectural Response | Status |
| :-------- | :--------------------------- | :--------------------- | :----- |
| Security and access control | A request without valid credentials, or from roles without permission, reaches a protected operation: it is rejected (401 when unauthenticated, 403 when the roles are not allowed); passwords are never stored in clear text; only the personal data needed is stored | Passwords hashed before being stored; short-lived access tokens carrying the user id and roles, renewed with refresh tokens; permissions of each role checked by a middleware of the `api` module on every protected route; credentials kept separate from the customer profile; the first Manager is created by a seed script ([ADR-0003](../adr/0003-authentication-and-authorization.md), [ADR-0043](../adr/0043-secure-session-handling-in-the-api-and-the-spa.md), [ADR-0053](../adr/0053-permission-based-authorization-matrix.md)) | Sprint 1; extended in Sprint 2 (AA01-AA07) |
| Data integrity | A category, allergen, size or product referenced elsewhere is removed: the removal is refused or becomes a deactivation; the business invariants hold | Invariants in the domain; checks in the use cases; uniqueness enforced by the database ([ADR-0002](../adr/0002-persistence-and-seed-data-mechanism.md)) | Sprint 1 |
| Recoverability | Business data is accidentally deleted or corrupted: it can be restored | Products deactivated instead of deleted; reproducible schema and seed data ([ADR-0002](../adr/0002-persistence-and-seed-data-mechanism.md)); database backups | Partly Sprint 1; backups and recovery procedure planned (ASIST) |
| Stability and scalability | The number of clients or requests grows: the system keeps working; the System Specification gives no numeric targets | Separate containers over a versioned API; configuration in the environment; the access token carries the identity and roles ([ADR-0003](../adr/0003-authentication-and-authorization.md)); optional cache of frequent reads ([ADR-0016](../adr/0016-introduce-redis-for-caching.md)); replication and load balancing planned with ASIST | Considered; not assessed |
| Interoperability | A new client (Web Application, AI Scheduling Module) is integrated: it uses only the API contract | Contract-first, versioned API ([ADR-0004](../adr/0004-contract-first-rest-api.md), [ADR-0015](../adr/0015-api-uri-routing-versioning-strategy.md)); snapshot as the data contract with the AI Scheduling Module ([ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md)) | Sprint 1 |
| Maintainability and testability | A new Pizza Component Type is added, or a team member runs the tests without a database: no source code change; tests pass without external services | Layers with repositories injected into the use cases ([ADR-0001](../adr/0001-layered-domain-driven-design-%28ddd%29-architecture.md), [Level 3 Development View - Back-End](#level-3-development-view---back-end)); configurable data and seed data ([ADR-0002](../adr/0002-persistence-and-seed-data-mechanism.md)); mock-based unit tests ([ADR-0033](../adr/0033-mock-based-unit-testing.md)); CI | Sprint 1 |
| Consistency and availability of the active configuration | Two Managers activate different kitchen configurations at the same time, a Manager tries to delete the active configuration, or no configuration is active: there is never more than one active configuration, the active one cannot be deleted, and a missing active configuration is reported explicitly (404) instead of being hidden | At most one active configuration enforced by the database, with ordered updates that deactivate the previous configuration and activate the new one, restoring the previous one if the second step fails; a concurrent activation answers 409 ([ADR-0028](../adr/0028-atomic-activation-strategy.md)); deletion of the active configuration is rejected and edits are validated again ([ADR-0029](../adr/0029-rules-for-editing-and-deleting-the-active-configuration.md)); dedicated endpoint with a strict 404 and no fallback layout ([ADR-0030](../adr/0030-active-configuration-endpoint-and-no-fallback-policy.md)); the viewer is reloaded after an activation ([ADR-0032](../adr/0032-viewer-reload-mechanism-in-the-frontend.md)) | Sprint 2 (WEB06) |
| Validation of imported content | A Manager imports a file that is not valid, does not follow the expected structure or breaks a physical rule (for example duplicated equipment ids): it is rejected with the exact property paths and nothing is stored | File read and parsed in the browser ([ADR-0031](../adr/0031-import-approach.md)); schema validation of the structure, with path-based errors, plus domain rules for the business invariants ([ADR-0027](../adr/0027-content-validation-strategy.md)); configuration stored as one free-form document, so its structure is guaranteed by the domain validation, not by the persistence ([ADR-0025](../adr/0025-strorage-model-of-kitchen-configurations.md)) | Sprint 2 (WEB06) |
| Load time of the 3D viewer | The 3D viewer loads the active kitchen layout: it needs one request to the Back-End Application and fetches its assets directly | Self-contained configuration with URL/URI asset references, without secondary requests to the Back-End Application ([ADR-0026](../adr/0026-asset-references-strategy.md)); configuration read as a single document ([ADR-0025](../adr/0025-strorage-model-of-kitchen-configurations.md)) | Sprint 2 (WEB06); not measured |
| Currency and recovery of the viewer data | The API stops answering, the network fails or the session ends while the 3D page is open: old data is never shown as current, nothing is recorded with it, and the page shows the current state after the first successful read, without a repeated pizza and without a reload | Each read brings the complete queue, with one row per pizza id; the data is live for 30 s after a successful read; the wait after failures grows up to 60 s with a random part ([ADR-0071](../adr/0071-polling-for-the-pending-order-feed.md)); the token is renewed by the API Client ([ADR-0043](../adr/0043-secure-session-handling-in-the-api-and-the-spa.md)); the back end checks the plan again on every start and cooking | Sprint 3 (WEB10); covered by end-to-end tests with a simulated back end |

**Trade-offs and limitations**

- **Session length vs usability:** a short-lived access token (60 minutes by default) is renewed with a rotating refresh token kept in a cookie that scripts cannot read, and the session ends after 30 minutes without activity ([ADR-0012](../adr/0012-implement-refresh-tokens-for-secure-sessions.md), [ADR-0043](../adr/0043-secure-session-handling-in-the-api-and-the-spa.md)). A stolen access token is useful only for a short time, and an active user is not logged out; the cost is the refresh logic in the Web Application and the stored sessions.
- **Roles read on every request:** every protected request loads the user and the session, so a role change, a disabled account or an ended session takes effect on the next request (AA03, AA04); the cost is two database reads per protected request.
- **Roles in code:** the roles are fixed in the code, so adding a new role requires a code change.
- **No multi-document transactions:** the database runs as a single standalone server (in production, the DEI server shared with staging), so multi-document transactions are not available. The activation of a kitchen configuration and the AA06/AA07 operations use ordered conditional updates with compensation instead ([ADR-0028](../adr/0028-atomic-activation-strategy.md), [ADR-0051](../adr/0051-administrator-role-role-change-records-and-activation-invitations.md), [ADR-0052](../adr/0052-account-activation-method-session-and-oidc-transaction.md)). A failure between two updates is undone by the compensation, but a reader can briefly see the intermediate state (no configuration active).
- **Duplicated asset URLs:** self-contained URL/URIs keep the viewer fast and the back end simple, but the same URL is repeated in several configurations and a changed URL must be updated by hand ([ADR-0026](../adr/0026-asset-references-strategy.md)).
- **New 3D properties:** the configuration is stored as a free-form document and validated by the schema in the domain, so a property required by the viewer needs a schema update, not a database migration ([ADR-0025](../adr/0025-strorage-model-of-kitchen-configurations.md)).
- **Polling vs push:** the pending pizzas are read every 10 s, which needs no change in the back end or the proxy and recovers by itself; the cost is a delay of up to 10 s and requests without news ([ADR-0071](../adr/0071-polling-for-the-pending-order-feed.md)).
- **View state in the browser:** the camera position is kept in the session storage of the tab and the plan in the address, so no endpoint is needed; the cost is that neither follows the user to another browser.
- **Queue limit:** one answer has 500 pizzas at most. Above that the page says that the list may be incomplete.
- **Viewer reload:** reloading the viewer gives a clean 3D scene after an activation or an edit of the active configuration, at the cost of a brief loading flicker ([ADR-0032](../adr/0032-viewer-reload-mechanism-in-the-frontend.md)).