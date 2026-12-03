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
    - [Level 3 Logical View - AI Scheduling Module](#level-3-logical-view---ai-scheduling-module)
      - [Element Catalogue](#element-catalogue-5)
      - [Interfaces](#interfaces-3)
    - [Level 3 Development View](#level-3-development-view)
      - [Element Catalogue](#element-catalogue-6)
    - [High-Level Component and Connector View](#high-level-component-and-connector-view)
      - [Element Catalogue](#element-catalogue-7)
      - [Interfaces](#interfaces-4)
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
    manager(["<b>LaPrizza Manager</b><br/>[Person]<br/>Manages users, business rules, catalogue,<br/>and AI planning configurations."])

    laprizza["<b>LaPrizza Information System</b><br/>[System]<br/>Manages the restaurant operations, from online ordering<br/>and 3D configuration to stock and food preparation scheduling."]
    idp["<b>External Identity Provider</b><br/>[External System]<br/>Authenticates users via OAuth 2.0 / OIDC."]
    assets["<b>Asset Host</b><br/>[External System]<br/>Serves the 3D models and textures<br/>referenced by the kitchen configurations."]

    customer -->|"Uses<br/>[HTTPS]"| laprizza
    employee -->|"Uses<br/>[HTTPS]"| laprizza
    manager -->|"Manages<br/>[HTTPS]"| laprizza
    laprizza -->|"Authenticates users via<br/>[OIDC/HTTPS]"| idp
    laprizza -->|"Loads 3D models and textures from<br/>[HTTPS]"| assets

    classDef person fill:#08427b,stroke:#073b6f,color:#fff
    classDef system fill:#1168bd,stroke:#0b4884,color:#fff
    classDef external fill:#999999,stroke:#8a8a8a,color:#fff

    class customer,employee,manager person
    class laprizza system
    class idp,assets external
```

#### Element Catalogue

| Element                     | Type            | Description                                                                                                            |
| :-------------------------- | :-------------- | :--------------------------------------------------------------------------------------------------------------------- |
| Customer                    | Person          | Browses catalogue, places orders, and customizes pizzas.                                                               |
| LaPrizza Employee           | Person          | Consults catalogue, adjusts stock, and manages kitchen operations.                                                     |
| LaPrizza Manager            | Person          | Manages users, business rules, catalogue, and AI planning configurations.                                              |
| LaPrizza Information System | System          | Manages the restaurant operations, from online ordering and 3D configuration to stock and food preparation scheduling. |
| External Identity Provider  | External System | Authenticates users via OAuth 2.0 / OIDC (Google, Microsoft; [ADR-0056](../adr/0056-external-authentication-with-openid-connect.md)).                    |
| Asset Host                  | External System | Serves the 3D models and textures that a kitchen configuration references by URL/URI (ADR-0026). Its location is not constrained by the ADR.                 |


## Level 2

### Level 2 Logical View

```mermaid
flowchart TB
    user(["<b>System User</b><br/>[Person]<br/>Customer, Employee, or Manager."])

    subgraph laprizza["LaPrizza Information System [System]&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;"]
        webApp["<b>Web Application</b><br/>[Container: React, Vite]<br/>Provides the main SPA user interface."]
        viz3d["<b>3D Visualization</b><br/>[Container: Three.js, React Three Fiber]<br/>Renders the active kitchen layout<br/>and the assembly line in 3D."]
        backend["<b>Back-End Application</b><br/>[Container: Node.js, Express]<br/>REST APIs and business logic."]
        ai["<b>AI Scheduling Module</b><br/>[Container: SWI-Prolog]<br/>Calculates the Bill of Materials and<br/>the requirements planning."]
        db[("<b>Database</b><br/>[Container: MongoDB]<br/>Persists business data.")]
        cache[("<b>Cache</b><br/>[Container: Redis]<br/>Optional cache of frequent reads.")]
        mail["<b>Mail Server</b><br/>[Container: Mailpit]<br/>Receives the e-mails sent by the system."]
    end

    assets["<b>Asset Host</b><br/>[External System]<br/>Serves 3D models and textures."]
    idp["<b>External Identity Provider</b><br/>[External System]<br/>Google / Microsoft (OIDC)."]

    user -->|"Interacts with<br/>[HTTPS]"| webApp
    webApp -->|"Embeds<br/>[React component tree]"| viz3d
    webApp -->|"Makes API calls to<br/>[JSON/HTTPS]"| backend
    viz3d -->|"Fetches the active layout from<br/>[JSON/HTTPS]"| backend
    viz3d -->|"Loads 3D models<br/>and textures from<br/>[HTTPS]"| assets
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
    class webApp,viz3d,backend,ai,db,cache,mail container
    class assets,idp external
    style laprizza fill:none,stroke:#888,stroke-dasharray:5 5
```

#### Element Catalogue

| Element              | Type      | Responsibility                                                                                                                         | Technology                |
| :------------------- | :-------- | :------------------------------------------------------------------------------------------------------------------------------------- | :------------------------ |
| System User          | Person    | Customer, Employee, or Manager (LaPrizza Staff). Consults the catalogue, customizes pizzas, places orders and manages the business information. |                           |
| Web Application      | Container | Main user interface for customers and staff; menu and actions follow the permissions of the session ([ADR-0054](../adr/0054-permission-driven-navigation-in-the-web-application.md)); hosts the 3D Visualization | React, Vite, React Router |
| 3D Visualization     | Container | Renders the active kitchen layout, the assembly line, textures, lighting and camera controls (VIS02-VIS07). It is built into the SPA bundle as React Three Fiber components ([ADR-0039](../adr/0039-adoption-of-r3f-for-3d-module-integration.md)), so it runs in the same browser page, but it is shown apart because it has its own technology and responsibility (SGRAI) | Three.js, React Three Fiber |
| AI Scheduling Module | Container | Calculates the Bill of Materials and the requirements planning with supplier selection (AI01, AI02) from the snapshot sent by the back end; never writes data. Food-preparation scheduling is not implemented | SWI-Prolog                |
| Back-End Application | Container | Exposes the REST API, enforces business rules and invariants, handles authentication and authorization, builds the planning snapshot and persists the business data | Node.js, Express          |
| Database             | Container | Persistent store of the business data; accessed only by the Back-End Application                                                       | MongoDB                   |
| Cache                | Container | Cache of frequent reads (catalogue, predefined pizzas, planning data), invalidated by namespace on writes. Optional: without `REDIS_URL` the back end reads from the database ([ADR-0016](../adr/0016-introduce-redis-for-caching.md)) | Redis                     |
| Mail Server          | Container | Receives the activation and password-recovery e-mails; no e-mail leaves the environment ([ADR-0024](../adr/0024-e-mail-delivery-with-nodemailer-and-mailpit.md)) | Mailpit                   |
| Asset Host           | External System | Serves the 3D models and textures referenced by the kitchen configurations; used only by the 3D Visualization (ADR-0026)             | HTTPS                     |
| External Identity Provider | External System | Authenticates users who sign in with Google or Microsoft ([ADR-0056](../adr/0056-external-authentication-with-openid-connect.md)) | OIDC                      |

#### Interfaces

| Connector                                | Protocol            | Purpose                                                 |
| :--------------------------------------- | :------------------ | :------------------------------------------------------ |
| System User to Web Application           | HTTPS               | User Interaction                                        |
| Web Application to 3D Visualization      | React component tree | Renders the 3D viewer inside the pages of the SPA       |
| Web Application to Back-End Application  | JSON/HTTPS (REST)   | Reads and writes business data through `/api/v2` (`/api/v1` is a deprecated alias, [ADR-0015](../adr/0015-api-uri-routing-versioning-strategy.md)) |
| 3D Visualization to Back-End Application | JSON/HTTPS (REST)   | Reads the active kitchen configuration and the assembly line it references |
| 3D Visualization to Asset Host           | HTTPS               | Loads the models and textures referenced by the kitchen configuration |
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
        webApp["<b>Web Application</b><br/>[Container: React, Vite]<br/>Provides the main SPA user interface."]
        viz3d["<b>3D Visualization</b><br/>[Container: Three.js, React Three Fiber]<br/>Renders the kitchen layout in 3D."]
        backend["<b>Back-End Application</b><br/>[Container: Node.js, Express]<br/>REST APIs and business logic."]
        ai["<b>AI Scheduling Module</b><br/>[Container: SWI-Prolog]<br/>Calculates the BOM and<br/>the requirements planning."]
        db[("<b>Database</b><br/>[Container: MongoDB]<br/>Persists business data.")]
        cache[("<b>Cache</b><br/>[Container: Redis]<br/>Optional cache.")]
        mail["<b>Mail Server</b><br/>[Container: Mailpit]<br/>Receives e-mails."]
    end

    webApp -.->|"uses"| viz3d
    webApp -.->|"uses"| backend
    viz3d -.->|"uses"| backend
    backend -.->|"uses"| ai
    backend -.->|"uses"| db
    backend -.->|"uses"| cache
    backend -.->|"uses"| mail
    ai -.->|"uses (pull path only)"| backend

    classDef container fill:#438dd5,stroke:#3c7fc0,color:#fff
    class webApp,viz3d,backend,ai,db,cache,mail container
    style laprizza fill:none,stroke:#888,stroke-dasharray:5 5
```

#### Element Catalogue

| Element              | Type      | Responsibility                                                                                  | May Use                                  |
| :------------------- | :-------- | :---------------------------------------------------------------------------------------------- | :--------------------------------------- |
| Web Application      | Container | Provides the main SPA user interface and hosts the 3D Visualization                             | 3D Visualization, Back-End Application   |
| 3D Visualization     | Container | Interactive 3D kitchen and assembly line, drawn from the active kitchen configuration of the Back-End Application | Back-End Application                     |
| Back-End Application | Container | Exposes the REST API under `/api/v2` (`/api/v1` deprecated), enforces the business rules, builds the planning snapshot and persists the business data | AI Scheduling Module, Database, Cache, Mail Server |
| AI Scheduling Module | Container | Calculates the Bill of Materials (BOM) and the requirements planning with supplier selection   | Back-End Application, only on the pull path (`GET /ai-data/snapshot` with the Manager token, AI01); the back end path (AI05) needs nothing |
| Database             | Container | Persistent store of the business data                                                           | nothing                                  |
| Cache                | Container | Optional cache of frequent reads                                                                | nothing                                  |
| Mail Server          | Container | Receives the e-mails sent by the back end                                                       | nothing                                  |

#### Constraints

- A container may only use the containers listed in its "May Use" column.
- The Web Application and the 3D Visualization access the business data only through the REST API of the Back-End Application.
- The Database, the Cache and the Mail Server are accessed only by the Back-End Application.
- The AI Scheduling Module is called only by the Back-End Application (`/service/*`, with the service key) or, on the pull path, by a Manager through its own HTTP routes; it never accesses the Database ([ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md)).
- The 3D Visualization loads the assets referenced by a kitchen configuration directly from their URL/URIs, without going through the Back-End Application ([ADR-0026](../adr/0026-asset-references-strategy.md)).

### Level 2 Physical View

This view shows how the containers are deployed on the infrastructure nodes (Sprint 2).

```mermaid
flowchart TB
    subgraph client["<b>Client Device</b> [Desktop / Mobile]&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;"]
        subgraph browser["<b>Web Browser</b> [Chrome, Firefox, Safari]"]
            spa["<b>Web Application</b><br/>[Container: React, Vite]<br/>Runs the SPA user interface."]
            viz3d["<b>3D Visualization</b><br/>[Container: WebGL, Three.js]<br/>Renders the 3D kitchen layout."]
        end
    end

    subgraph web_server["<b>Frontend Hosting</b> [Linux / CDN]"]
        static["<b>Static Content Server</b><br/>[Container: Nginx]<br/>Serves compiled HTML/CSS/JS assets."]
    end

    subgraph app_server["<b>Application Server</b> [Linux]"]
        subgraph node["<b>Node.js Environment</b> [Node.js v20+]&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;"]
            backend["<b>Back-End Application</b><br/>[Container: Node.js, Express]<br/>Executes REST APIs and application logic."]
        end
    end

    subgraph ai_server["<b>AI Server</b> [Linux]"]
        subgraph prolog_env["<b>Prolog Runtime</b> [SWI-Prolog]&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;"]
            ai["<b>AI Scheduling Module</b><br/>[Container: SWI-Prolog]<br/>Executes BOM and Requirements Planning."]
        end
    end

    subgraph db_server["<b>Database Server</b> [Linux]"]
        subgraph mongoEnv["<b>MongoDB Instance</b> [MongoDB]&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;"]
            db[("<b>Database</b><br/>[Container: MongoDB]<br/>Stores all persistent operational data.")]
        end
    end

    spa -->|"Downloads assets<br/>[HTTPS]"| static
    spa -->|"Makes API calls<br/>[JSON/HTTPS]"| backend
    viz3d -->|"Fetches 3D layouts<br/>[JSON/HTTPS]"| backend
    backend -->|"Requests planning results<br/>[JSON/HTTPS]"| ai
    backend -->|"Reads/Writes<br/>[Mongoose/TCP]"| db

    classDef person fill:#08427b,stroke:#073b6f,color:#fff
    classDef container fill:#438dd5,stroke:#3c7fc0,color:#fff
    classDef component fill:#85bbf0,stroke:#5d9fd8,color:#000
    classDef iface fill:#fff,stroke:#5d9fd8,color:#000

    class spa,viz3d,static,backend,ai,db container
    style client fill:none,stroke:#888,stroke-dasharray:5 5
    style browser fill:none,stroke:#888,stroke-dasharray:5 5
    style web_server fill:none,stroke:#888,stroke-dasharray:5 5
    style app_server fill:none,stroke:#888,stroke-dasharray:5 5
    style node fill:none,stroke:#888,stroke-dasharray:5 5
    style ai_server fill:none,stroke:#888,stroke-dasharray:5 5
    style prolog_env fill:none,stroke:#888,stroke-dasharray:5 5
    style db_server fill:none,stroke:#888,stroke-dasharray:5 5
    style mongoEnv fill:none,stroke:#888,stroke-dasharray:5 5
```

#### Element Catalogue

| Element                | Type                  | Responsibility                                          | Technology                |
| :--------------------- | :-------------------- | :------------------------------------------------------ | :------------------------ |
| Client Device          | Deployment node       | End-user device that runs the browser                   | Desktop / Mobile          |
| Web Browser            | Execution environment | Runs the SPA and the 3D module                          | Chrome, Firefox, Safari   |
| Web Application        | Container             | Runs the SPA user interface                             | React, Vite               |
| 3D Visualization       | Container             | Renders the 3D kitchen layout                           | WebGL, Three.js           |
| Frontend Hosting       | Deployment node       | Hosts the compiled front-end                            | Linux / CDN               |
| Static Content Server  | Container             | Serves compiled HTML/CSS/JS assets                      | Nginx                     |
| Application Server     | Deployment node       | Hosts the Back-End Application                          | Linux                     |
| Node.js Environment    | Execution environment | Runtime of the Back-End Application                     | Node.js v20+              |
| Back-End Application   | Container             | Executes REST APIs and application logic                | Node.js, Express          |
| AI Server              | Deployment node       | Hosts the AI Scheduling Module                          | Linux                     |
| Prolog Runtime         | Execution environment | Runtime of the AI Scheduling Module                     | SWI-Prolog                |
| AI Scheduling Module   | Container             | Executes BOM and Requirements Planning                  | SWI-Prolog                |
| Database Server        | Deployment node       | Hosts the database                                      | Linux                     |
| MongoDB Instance       | Execution environment | Runs the database as a replica set (single-node in local environments), required by the transaction that activates a kitchen configuration ([ADR-0028](../adr/0028-atomic-activation-strategy.md)) | MongoDB (replica set)     |
| Database               | Container             | Stores all persistent operational data                  | MongoDB                   |

#### Interfaces

| Connector                                     | Protocol          | Purpose                                      |
| :-------------------------------------------- | :---------------- | :------------------------------------------- |
| Web Application to Static Content Server      | HTTPS             | Downloads the compiled assets                |
| Web Application to Back-End Application       | JSON/HTTPS (REST) | Reads and writes business data               |
| 3D Visualization to Back-End Application      | JSON/HTTPS (REST) | Fetches the 3D layouts                       |
| Back-End Application to AI Scheduling Module  | JSON/HTTPS        | Requests the planning results                |
| Back-End Application to Database              | Mongoose / TCP    | Reads and writes                             |


## Level 3

### Level 3 Logical View

This view shows the components of the Back-End Application and how they relate to the other containers.

```mermaid
%%{init: {'flowchart': {'nodeSpacing': 20, 'rankSpacing': 35, 'padding': 8}}}%%
flowchart TB
    webApp["<b>Web Application</b><br/>[Container: React]<br/>Consumes REST APIs."]
    viz3d["<b>3D Visualization</b><br/>[Container: Three.js, React Three Fiber]<br/>Fetches the active kitchen layout."]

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

        domain["<b>Domain Layer</b><br/>[Component: Entities & Value Objects]<br/>Encapsulates pure business rules,<br/>domain validations and permissions."]
        infra["<b>Infrastructure</b><br/>[Component: Mongoose, clients / mocks in tests]<br/>Repositories, AI service client, cache,<br/>e-mail sender and OIDC client."]
    end

    db[("<b>Database</b><br/>[Container: MongoDB]<br/>Persists data.")]
    ai["<b>AI Scheduling Module</b><br/>[Container: SWI-Prolog]<br/>Provides planning capabilities."]
    cache[("<b>Cache</b><br/>[Container: Redis]<br/>Optional cache.")]
    mail["<b>Mail Server</b><br/>[Container: Mailpit]<br/>Receives e-mails."]
    idp["<b>External Identity Provider</b><br/>[External System]<br/>Google / Microsoft."]

    webApp -->|"Calls<br/>[JSON/HTTPS]"| api
    viz3d -->|"Fetches the active layout<br/>[JSON/HTTPS]"| api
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

    class webApp,viz3d,db,ai,cache,mail container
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
| Domain Layer                 | Component | Encapsulates pure business rules, domain validations and the permission matrix | Entities & Value Objects |
| Infrastructure               | Component | Repositories (persistence mapping), AI service client, cache, e-mail sender and OIDC client | Mongoose, `fetch`, ioredis, Nodemailer / mocks |
| Web Application              | Container | External to this view; consumes the REST APIs                             | React, Vite           |
| 3D Visualization             | Container | External to this view; fetches the active kitchen layout                  | Three.js, React Three Fiber |
| AI Scheduling Module         | Container | External to this view; provides planning capabilities (detailed in the next view) | SWI-Prolog            |
| Database                     | Container | External to this view; persists the business data                         | MongoDB               |
| Cache                        | Container | External to this view; optional cache of frequent reads                   | Redis                 |
| Mail Server                  | Container | External to this view; receives the e-mails                               | Mailpit               |
| External Identity Provider   | External System | External to this view; authenticates external logins                | OIDC                  |

The eight feature modules are grouped in the diagram because they all relate to the other components in the same way. The components inside the Kitchen Configuration Module are detailed in the [Kitchen Configuration C4 Views](../flows/kitchen-configuration/c4-views.md#level-3-components-of-the-back-end-module); the components used by each use case are listed in the element catalogue of each flow README ([Level 3 Process View](#level-3-process-view)).

#### Interfaces

| Connector                                                    | Protocol          | Purpose                                                          |
| :----------------------------------------------------------- | :---------------- | :--------------------------------------------------------------- |
| Web Application to API Router & Middleware                   | JSON/HTTPS (REST) | Calls the `/api/v2` endpoints                                    |
| 3D Visualization to API Router & Middleware                  | JSON/HTTPS (REST) | Calls the `/api/v2` endpoints to fetch the active kitchen configuration and its assembly line |
| API Router & Middleware to each feature module               | In-process        | Routes the validated, authorized request to the module           |
| Each feature module to Domain Layer                          | In-process        | Applies the business rules and domain validations                |
| Each feature module to Infrastructure                        | In-process        | Reads and writes persisted data and calls the external services  |
| Infrastructure to Database                                   | TCP               | Reads and writes; multi-document transactions for the activation of a kitchen configuration |
| Infrastructure to AI Scheduling Module                       | JSON/HTTP, `X-Api-Key` | `POST /service/bom` and `POST /service/requirements` with the request and the snapshot; timeout of 15 s |
| Infrastructure to Cache                                      | RESP / TCP        | Reads, writes and invalidates cached entries by namespace        |
| Infrastructure to Mail Server                                | SMTP              | Sends activation and password-recovery e-mails                   |
| Infrastructure to External Identity Provider                 | OIDC / HTTPS      | Authorization code flow with PKCE and ID token validation        |

### Level 3 Logical View - AI Scheduling Module

This view shows the components of the AI Scheduling Module (`ai-scheduling/`) and how they relate to the Back-End Application. Each component has one responsibility: communication (HTTP Server), data representation and validation (Knowledge Base) and domain logic (BOM and Requirements).

```mermaid
flowchart TB
    backend["<b>Back-End Application</b><br/>[Container: Node.js, Express]<br/>Builds the snapshot and<br/>requests the calculations."]
    manager(["<b>LaPrizza Manager</b><br/>[Person]<br/>Pull path only (AI01 demo)."])

    subgraph ai["AI Scheduling Module [Container: SWI-Prolog]"]
        server["<b>HTTP Server</b><br/>[Component: server.pl]<br/>Routes, service key, request<br/>validation and JSON errors."]
        kb["<b>Knowledge Base</b><br/>[Component: kb.pl]<br/>Validates the snapshot, loads it<br/>as facts and clears them after use."]
        bom["<b>BOM</b><br/>[Component: bom.pl]<br/>Expands the orders through the BOM<br/>and compares with the stock."]
        req["<b>Requirements</b><br/>[Component: requirements.pl]<br/>Daily net needs of the forecast<br/>and purchase plan by supplier."]
    end

    backend -->|"POST /service/bom, /service/requirements<br/>[JSON/HTTP, X-Api-Key]"| server
    manager -->|"POST /bom, /requirements<br/>[JSON/HTTP, Bearer token]"| server
    server -->|"GET /ai-data/snapshot (pull path)<br/>[JSON/HTTP, Bearer token]"| backend
    server -->|"with_snapshot/2"| kb
    kb -->|"bom_calculate/2"| bom
    kb -->|"requirements_calculate/2"| req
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
| HTTP Server          | Component | Listens only on `127.0.0.1`; checks the service key (`/service/*`) or forwards the Manager token (pull path); validates `scenarioId` and `stockMode`; maps errors to the back end's JSON format (400, 401, 404, 405, 422, 503, 504) | SWI-Prolog HTTP (`server.pl`) |
| Knowledge Base       | Component | Validates the whole snapshot and loads it as facts in one step, runs the calculation and clears the facts; a mutex serializes the calculations ([ADR-0021](../adr/0021-knowledge-base-loaded-per-calculation.md)) | SWI-Prolog module (`kb.pl`)  |
| BOM                  | Component | Expands the order lines through the BOM, uses the aggregate stock first and expands only what is missing of a produced aggregate ([ADR-0040](../adr/0040-product-aggregates-and-stock-first-bom-expansion.md)); returns items, shortages, production and warnings, or `invalid_data` | SWI-Prolog module (`bom.pl`) |
| Requirements         | Component | Derives the daily net needs of the forecast through the BOM and the stock, and allocates them to the cheapest on-time offer, then the earliest late one ([ADR-0058](../adr/0058-requirements-planning-with-chronological-net-needs-and-on-time-cheapest-supplier.md)) | SWI-Prolog module (`requirements.pl`) |
| Back-End Application | Container | External to this view; builds the snapshot and calls the service routes                                                | Node.js, Express             |
| LaPrizza Manager     | Person    | External to this view; calls the pull routes directly with a token (AI01 demonstration)                                | -                            |

#### Interfaces

| Interface                                   | Provided by | Required by          | Purpose                                                          |
| :------------------------------------------ | :---------- | :------------------- | :--------------------------------------------------------------- |
| `POST /service/bom`, `POST /service/requirements` | HTTP Server | Back-End Application | Calculation with the snapshot in the body (push, AI05); contract in [AI Service Interface](../flows/ai-service-access/service-interface.md) |
| `POST /bom`, `POST /requirements`           | HTTP Server | LaPrizza Manager     | Calculation that fetches the snapshot from the back end (pull, AI01) |
| `GET /health`                               | HTTP Server | Operations           | Liveness check; never calls the back end                         |
| `GET /ai-data/snapshot`                     | Back-End Application | HTTP Server | Snapshot of the scenario (pull path only), [ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md) |
| `with_snapshot/2`                           | Knowledge Base | HTTP Server       | Loads the snapshot, runs a calculation and clears the facts      |
| `bom_calculate/2`, `requirements_calculate/2` | BOM, Requirements | Knowledge Base | The calculations                                                 |


### Level 3 Development View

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
            DTOs["<b>DTOs</b><br/>[Element: application]<br/>Carry data between the api<br/>and the use cases."]
        end
        subgraph dom["<b>domain</b> [Module]"]
            Entities["<b>Entities</b><br/>[Element: domain]<br/>Objects with identity that enforce<br/>their own business rules."]
            ValueObjects["<b>Value Objects</b><br/>[Element: domain]<br/>Immutable objects defined by<br/>their value."]
            DomainServices["<b>Domain Services</b><br/>[Element: domain]<br/>Business rules that do not belong<br/>to a single entity or value object."]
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

    class Routes,Controllers,AuthMiddleware,UseCases,DTOs,Entities,ValueObjects,DomainServices,RepoImpl,PasswordHasher,TokenService,Mongo,Migrations,Config,AiClient,Cache,Email,Oidc component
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
|                    | DTOs                       | Carry data between the api and the use cases, so that the domain objects are not exposed to clients |
|     **domain**     |                            | Business knowledge, independent of frameworks and persistence                                       |
|                    | Entities                   | Objects with identity that enforce their own business rules and invariants                          |
|                    | Value Objects              | Immutable objects defined by their value, validated when created                                    |
|                    | Domain Services            | Business rules that do not belong to a single entity or value object                                |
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



### High-Level Component and Connector View

This view shows the interfaces provided and required by the main components of the system.

A circle is an interface provided by the component it is attached to; a dotted arrow means the source component requires that interface.

```mermaid
flowchart LR
    webApp["<b>Web Application</b><br/>[Container: React, Vite]<br/>Consumes the provided interfaces."]
    viz3d["<b>3D Visualization</b><br/>[Container: Three.js, React Three Fiber]<br/>Renders the active kitchen layout."]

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
    viz3d -.-> IKitchen
    PlanningMod -.-> IAi

    classDef person fill:#08427b,stroke:#073b6f,color:#fff
    classDef container fill:#438dd5,stroke:#3c7fc0,color:#fff
    classDef component fill:#85bbf0,stroke:#5d9fd8,color:#000
    classDef iface fill:#fff,stroke:#5d9fd8,color:#000

    class webApp,viz3d,ai container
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
| 3D Visualization             | Container |                                                   | Kitchen API                                                      |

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
| Kitchen API          | Kitchen Configuration Module | Web Application, 3D Visualization | Import, activation and consultation of kitchen and assembly line configurations, and the active kitchen layout |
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
| [UC2 - Activate Kitchen Configuration](../flows/kitchen-configuration/activate-kitchen-configuration.md) | The active configuration is switched atomically in a transaction; the 3D viewer is remounted with a new React key | Web Application, 3D Visualization, Back-End Application, Database | [ADR-0028](../adr/0028-atomic-activation-strategy.md), [ADR-0032](../adr/0032-viewer-reload-mechanism-in-the-frontend.md) |
| [UC3 - Get Active Kitchen Configuration](../flows/kitchen-configuration/get-active-kitchen-configuration.md) | The viewer fetches the active layout and loads its assets by URL/URI; 404 when none is active, with no fallback | Web Application, 3D Visualization, Back-End Application, Database, Asset Host | [ADR-0026](../adr/0026-asset-references-strategy.md), [ADR-0030](../adr/0030-active-configuration-endpoint-and-no-fallback-policy.md) |

The context, container and component views of the feature, for the Back-End Application module and for the Web Application page, are in the [Kitchen Configuration C4 Views](../flows/kitchen-configuration/c4-views.md).

#### Kitchen Layout Flows

| Use Case | Interaction | Containers involved | ADRs |
| :------- | :---------- | :------------------ | :--- |
| [VIS02 UC1 - View the Kitchen Layout](../flows/kitchen-layout/view-kitchen-layout.md) | The viewer reads the active configuration and draws the floor, the walls and each element at its position, rotation and size, with the furniture model of the element; without an active configuration nothing is drawn | Web Application, 3D Visualization, Back-End Application, Database | [ADR-0030](../adr/0030-active-configuration-endpoint-and-no-fallback-policy.md), [ADR-0039](../adr/0039-adoption-of-r3f-for-3d-module-integration.md) |

The layout properties, the models of each element and the element catalogue are in the [Kitchen Layout README](../flows/kitchen-layout/README.md).

#### 3D Visualization Flows

These flows run in the browser: the 3D Visualization is one participant (C4 dynamic, Level 2), and its modules are listed in the element catalogue of each README.

| Use Case | Interaction | Containers involved | ADRs |
| :------- | :---------- | :------------------ | :--- |
| [VIS03 UC1 - View the Automated Assembly Line](../flows/assembly-line/view-assembly-line.md) | The viewer reads the assembly line referenced by the active kitchen and places it at the position of the placement; a broken reference is reported, never replaced | Web Application, 3D Visualization, Back-End Application, Database | [ADR-0042](../adr/0042-assembly-line-referenced-by-kitchen.md) |
| [VIS04 UC1 - View Textured Models](../flows/textures-and-materials/view-textured-models.md) | Every element and the floor are drawn with the textures of their material, loaded from the Asset Host; a missing texture does not break the scene | Web Application, 3D Visualization, Asset Host | [ADR-0026](../adr/0026-asset-references-strategy.md) |
| [VIS05 UC1 - View Lit Kitchen Scene](../flows/scene-lighting/view-lit-kitchen-scene.md) | The scene is lit by five lights at fixed positions derived from the room, three of them casting shadows | Web Application, 3D Visualization | [ADR-0044](../adr/0044-scene-lighting-setup.md) |
| [VIS06 UC1-UC4 - Lighting Controls](../flows/scene-lighting/switch-light-on-off.md) | Switch lights on and off, change colour and intensity, adjust the spotlight angle and penumbra, and reset ([UC2](../flows/scene-lighting/change-light-colour-and-intensity.md), [UC3](../flows/scene-lighting/adjust-spotlight-angle-and-penumbra.md), [UC4](../flows/scene-lighting/reset-lighting.md)) | Web Application, 3D Visualization | [ADR-0045](../adr/0045-lighting-controls-with-lil-gui.md) |
| [VIS07 UC1-UC4 - Camera Interaction](../flows/camera-interaction/pan-camera.md) | Pan, orbit and dolly the perspective camera within limits derived from the kitchen, and reset the view ([UC2](../flows/camera-interaction/orbit-camera.md), [UC3](../flows/camera-interaction/dolly-camera.md), [UC4](../flows/camera-interaction/reset-view.md)) | Web Application, 3D Visualization | [ADR-0050](../adr/0050-perspective-camera-controls-with-limits-derived-from-the-kitchen.md) |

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
| Interoperability                | A new client (Web Application, 3D Visualization, AI) is integrated: it uses only the OpenAPI contract                                                                                                                                                                  | Contract-first REST API under `/api/v1` ([ADR-0004](../adr/0004-contract-first-rest-api.md)); Level 2 Logical View (3.4)                                                                                                                                                                                                                                                                                                                                                                                                                             | Sprint 1                                                        |
| Maintainability and testability | A new Pizza Component Type is added, or a team member runs the tests without a database: no source code change; tests pass without external services                                                                                                                   | Layers and repository interfaces in `domain` ([ADR-0001](../adr/0001-layered-domain-driven-design-%28ddd%29-architecture.md)); configurable data and seed data ([ADR-0002](../adr/0002-persistence-and-seed-data-mechanism.md)); native `node:test` mocks ([ADR-0033](../adr/0033-mock-based-unit-testing.md)); CI                                                                                                                                                                                                                                                                                                                                                      | Sprint 1                                                        |
| Consistency and availability of the active configuration | Two Managers activate different kitchen configurations at the same time, a Manager tries to delete the active configuration, or no configuration is active: there is never more than one active configuration, the active one cannot be deleted, and a missing active configuration is reported explicitly (404) instead of being hidden | Boolean flag with a partial unique index and a transaction that swaps the active configuration atomically, on a MongoDB replica set ([ADR-0028](../adr/0028-atomic-activation-strategy.md)); deletion of the active configuration is rejected and edits are validated again ([ADR-0029](../adr/0029-rules-for-editing-and-deleting-the-active-configuration.md)); dedicated endpoint with a strict 404 and no fallback layout ([ADR-0030](../adr/0030-active-configuration-endpoint-and-no-fallback-policy.md)); the viewer is remounted with a React key reset ([ADR-0032](../adr/0032-viewer-reload-mechanism-in-the-frontend.md)) | Sprint 2 (WEB06) |
| Validation of imported content | A Manager imports a file that is not valid JSON, does not follow the expected structure or breaks a physical rule (for example duplicated equipment ids): it is rejected with the exact property paths and nothing is stored | File read and parsed in the browser ([ADR-0031](../adr/0031-import-approach.md)); JSON Schema for the structure, with path-based errors, plus domain rules for the business invariants ([ADR-0027](../adr/0027-content-validation-strategy.md)); nested BSON object stored as a free-form document, so the structure is guaranteed by the validation in the domain, not by the persistence layer ([ADR-0025](../adr/0025-strorage-model-of-kitchen-configurations.md)) | Sprint 2 (WEB06) |
| Load time of the 3D viewer | The 3D viewer loads the active kitchen layout: it needs one request to the Back-End Application and fetches its assets directly | Self-contained configuration payload with URL/URI asset references, without joins or secondary requests to the Back-End Application ([ADR-0026](../adr/0026-asset-references-strategy.md)); configuration read as a single document ([ADR-0025](../adr/0025-strorage-model-of-kitchen-configurations.md)) | Sprint 2 (WEB06); not measured |

**Trade-offs and limitations**

- **Session length vs usability:** the 35-minute expiration limits the time a stolen token is useful, but users are logged out frequently. A refresh token strategy is the planned remedy if this affects usability (ADR-0003).
- **Roles in the token:** keeping the roles in the token avoids a database lookup per request, but a role change or a deactivated user only takes effect when the token expires.
- **Roles in code:** the roles are fixed in the code, so adding a new role requires a code change.
- **Replica set requirement:** the atomic activation of a kitchen configuration needs MongoDB multi-document transactions, which require a replica set, so local environments must run a single-node replica set ([ADR-0028](../adr/0028-atomic-activation-strategy.md)).
- **Duplicated asset URLs:** self-contained URL/URIs keep the viewer fast and the backend simple, but the same URL is repeated in several configurations and a changed URL must be updated by hand ([ADR-0026](../adr/0026-asset-references-strategy.md)).
- **New 3D properties:** the content is stored as a free-form nested object and validated by the JSON Schema in the domain, so a property required by the viewer needs an update of `kitchen-configuration.schema.json`, not a database migration ([ADR-0025](../adr/0025-strorage-model-of-kitchen-configurations.md)).
- **Viewer remount:** the React key reset gives a clean Three.js scene after an activation or an edit of the active configuration, at the cost of a brief loading flicker ([ADR-0032](../adr/0032-viewer-reload-mechanism-in-the-frontend.md)).
