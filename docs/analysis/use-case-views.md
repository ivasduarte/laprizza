# Use Case Views

This document shows who uses the LaPrizza information system and which business capabilities are available to each actor in Sprint 1, plus the Kitchen Configuration, AI Planning, AI Bill of Materials, AI Service Access, AI Knowledge Base, AI Preparation Scheduling, Scene Lighting, Light Controls, Perspective Camera Interaction, AI-Directed Pizza Assembly-Line Animation, Local Authentication, Account Activation and Privacy Policy user stories (WEB01, WEB02, WEB03, WEB04, WEB06, WEB07, WEB08, AA01 to AA07, VIS01 to VIS08, AI01, AI02, AI05, AI06, AI07, AI10, GDP04). The system is treated as a black box: only actors and use cases are represented, with no internal components.

- [Use Case Views](#use-case-views)
  - [Actors](#actors)
  - [Use Cases Diagram](#use-cases-diagram)
  - [User Stories](#user-stories)
    - [BCK01: User and Authentication Management](#bck01-user-and-authentication-management)
      - [Flow Mapping](#flow-mapping)
    - [BCK02: Customer Management](#bck02-customer-management)
      - [Flow Mapping](#flow-mapping-1)
    - [BCK03: Product Category Management](#bck03-product-category-management)
      - [Flow Mapping](#flow-mapping-2)
    - [BCK04: Allergen Management](#bck04-allergen-management)
      - [Flow Mapping](#flow-mapping-3)
    - [BCK05: Product Management](#bck05-product-management)
      - [Flow Mapping](#flow-mapping-4)
    - [BCK06: Pizza Size Management](#bck06-pizza-size-management)
      - [Flow Mapping](#flow-mapping-5)
    - [BCK07: Pizza Component Type Management](#bck07-pizza-component-type-management)
      - [Flow Mapping](#flow-mapping-6)
    - [BCK08: Pizza Component Configuration](#bck08-pizza-component-configuration)
      - [Flow Mapping](#flow-mapping-7)
    - [BCK09: Stock Information Management](#bck09-stock-information-management)
      - [Flow Mapping](#flow-mapping-8)
    - [BCK10: Predefined Pizza Management](#bck10-predefined-pizza-management)
      - [Flow Mapping](#flow-mapping-9)
    - [BCK11: Product Catalogue and Product Information](#bck11-product-catalogue-and-product-information)
      - [Flow Mapping](#flow-mapping-10)
    - [BCK12: Customer Orders and Pizza Preparation Queue](#bck12-customer-orders-and-pizza-preparation-queue)
      - [Flow Mapping](#flow-mapping-11)
    - [BCK15: Plan Amendments and Missing Work](#bck15-plan-amendments-and-missing-work)
      - [Flow Mapping](#flow-mapping-12)
    - [BCK16: Pizza Preparation Start](#bck16-pizza-preparation-start)
      - [Flow Mapping](#flow-mapping-13)
    - [BCK17: Pizza Preparation Progress](#bck17-pizza-preparation-progress)
    - [BCK18: Execution History and Completion](#bck18-execution-history-and-completion)
      - [Flow Mapping](#flow-mapping-15)
    - [WEB01: SPA Setup and Integration](#web01-spa-setup-and-integration)
      - [Use Case Descriptions](#use-case-descriptions)
      - [Flow Mapping](#flow-mapping-16)
    - [WEB02: Consistent Layout and Navigation](#web02-consistent-layout-and-navigation)
      - [Use Case Descriptions](#use-case-descriptions-1)
      - [Flow Mapping](#flow-mapping-17)
    - [WEB03: Role-Based Navigation](#web03-role-based-navigation)
      - [Use Case Descriptions](#use-case-descriptions-2)
      - [Flow Mapping](#flow-mapping-18)
    - [WEB04: User Feedback and Validation](#web04-user-feedback-and-validation)
      - [Use Case Descriptions](#use-case-descriptions-3)
      - [Flow Mapping](#flow-mapping-19)
    - [WEB06: Kitchen Configuration and 3D Integration](#web06-kitchen-configuration-and-3d-integration)
      - [Use Case Descriptions](#use-case-descriptions-4)
      - [Flow Mapping](#flow-mapping-20)
    - [WEB07: Artificial Intelligence Configuration and Execution](#web07-artificial-intelligence-configuration-and-execution)
      - [Use Case Descriptions](#use-case-descriptions-5)
      - [Flow Mapping](#flow-mapping-21)
    - [WEB08: Order and Execution Workspace](#web08-order-and-execution-workspace)
      - [Use Case Descriptions](#use-case-descriptions-6)
      - [Flow Mapping](#flow-mapping-22)
    - [AA01: Local Authentication](#aa01-local-authentication)
      - [Use Case Descriptions](#use-case-descriptions-7)
      - [Flow Mapping](#flow-mapping-23)
    - [AA02: External Identity Provider Integration](#aa02-external-identity-provider-integration)
      - [Use Case Descriptions](#use-case-descriptions-8)
      - [Flow Mapping](#flow-mapping-24)
    - [AA03: Internal Role Resolution](#aa03-internal-role-resolution)
      - [Use Case Descriptions](#use-case-descriptions-9)
      - [Flow Mapping](#flow-mapping-25)
    - [AA04: Secure Session Handling](#aa04-secure-session-handling)
      - [Use Case Descriptions](#use-case-descriptions-10)
      - [Flow Mapping](#flow-mapping-26)
    - [AA05: Authorization Enforcement](#aa05-authorization-enforcement)
      - [Use Case Descriptions](#use-case-descriptions-11)
      - [Flow Mapping](#flow-mapping-27)
    - [AA06: Role Assignment and Activation Invitation](#aa06-role-assignment-and-activation-invitation)
      - [Use Case Descriptions](#use-case-descriptions-12)
      - [Flow Mapping](#flow-mapping-28)
    - [AA07: Secure Account Activation](#aa07-secure-account-activation)
      - [Use Case Descriptions](#use-case-descriptions-13)
      - [Flow Mapping](#flow-mapping-29)
    - [WEB10: Viewer Integration and Session Recovery](#web10-viewer-integration-and-session-recovery)
      - [Use Case Descriptions](#use-case-descriptions-14)
      - [Flow Mapping](#flow-mapping-30)
    - [WEB11: Planning Data and Viewer Timeline Integration](#web11-planning-data-and-viewer-timeline-integration)
      - [Use Case Descriptions](#use-case-descriptions-15)
      - [Flow Mapping](#flow-mapping-31)
    - [VIS01: 3D Module Integration](#vis01-3d-module-integration)
      - [Use Case Descriptions](#use-case-descriptions-16)
      - [Flow Mapping](#flow-mapping-32)
    - [VIS02: Kitchen Layout and Equipment](#vis02-kitchen-layout-and-equipment)
      - [Use Case Descriptions](#use-case-descriptions-17)
      - [Flow Mapping](#flow-mapping-33)
    - [VIS03: Automated Pizza Assembly Line Representation](#vis03-automated-pizza-assembly-line-representation)
      - [Use Case Descriptions](#use-case-descriptions-18)
      - [Flow Mapping](#flow-mapping-34)
    - [VIS04: Textures and Materials](#vis04-textures-and-materials)
      - [Use Case Descriptions](#use-case-descriptions-19)
      - [Flow Mapping](#flow-mapping-35)
    - [VIS05: Scene Lighting](#vis05-scene-lighting)
      - [Use Case Descriptions](#use-case-descriptions-20)
      - [Flow Mapping](#flow-mapping-36)
    - [VIS06: Interactive Light Controls](#vis06-interactive-light-controls)
      - [Use Case Descriptions](#use-case-descriptions-21)
      - [Flow Mapping](#flow-mapping-37)
    - [VIS07: Perspective Camera Interaction](#vis07-perspective-camera-interaction)
      - [Use Case Descriptions](#use-case-descriptions-22)
      - [Flow Mapping](#flow-mapping-38)
    - [VIS08: AI-Directed Pizza Assembly-Line Animation](#vis08-ai-directed-pizza-assembly-line-animation)
      - [Use Case Descriptions](#use-case-descriptions-23)
      - [Flow Mapping](#flow-mapping-39)
    - [VIS09: Special Pizza Ingredient Selection](#vis09-special-pizza-ingredient-selection)
      - [Use Case Descriptions](#use-case-descriptions-24)
      - [Flow Mapping](#flow-mapping-40)
    - [AI01: Prolog Bill of Materials and Stock Requirements](#ai01-prolog-bill-of-materials-and-stock-requirements)
      - [Use Case Descriptions](#use-case-descriptions-25)
      - [Flow Mapping](#flow-mapping-41)
    - [AI02: Prolog Requirements Planning and Supplier Selection](#ai02-prolog-requirements-planning-and-supplier-selection)
      - [Use Case Descriptions](#use-case-descriptions-26)
      - [Flow Mapping](#flow-mapping-42)
    - [AI05: Artificial Intelligence Service Access](#ai05-artificial-intelligence-service-access)
      - [Use Case Descriptions](#use-case-descriptions-27)
      - [Flow Mapping](#flow-mapping-43)
    - [AI06: Back-End Data and Prolog Knowledge Base](#ai06-back-end-data-and-prolog-knowledge-base)
      - [Use Case Descriptions](#use-case-descriptions-28)
      - [Flow Mapping](#flow-mapping-44)
    - [AI07: Prolog Scheduling of Pizza Assembly and Cooking](#ai07-prolog-scheduling-of-pizza-assembly-and-cooking)
      - [Use Case Descriptions](#use-case-descriptions-29)
      - [Flow Mapping](#flow-mapping-45)
    - [AI10: Complexity of Exhaustive Oven Sequencing](#ai10-complexity-of-exhaustive-oven-sequencing)
      - [Use Case Descriptions](#use-case-descriptions-30)
      - [Flow Mapping](#flow-mapping-46)
    - [AI12: Comparison of the Scheduling Heuristics](#ai12-comparison-of-the-scheduling-heuristics)
      - [Use Case Descriptions](#use-case-descriptions-31)
      - [Flow Mapping](#flow-mapping-47)
    - [GDP04: Privacy Policy Presentation](#gdp04-privacy-policy-presentation)
      - [Use Case Descriptions](#use-case-descriptions-32)
      - [Flow Mapping](#flow-mapping-48)

## Actors

| Actor                          | Description                                                                                                                                                                                                                                                                                           |
| :----------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **System User**                | Any registered entity capable of authenticating into the system. Acts as the base role.                                                                                                                                                                                                               |
| **Administrator**              | Website role that manages user accounts, their roles and their activation invitations (AA06). Grants no restaurant management: a person who also manages the restaurant needs the Manager role too.                                                                                                   |
| **LaPrizza Manager**           | Back-office user who manages customers, products, categories, allergens, pizza configurations, stock, kitchen configurations, forecasts, supplier scenarios and planning, and publishes the Privacy Policy (GDP04). User administration is not part of this role (AA06).                                                                        |
| **Employee**                   | Restaurant staff member. Consults the catalogue, products and pizza configurations, the stock of active products (AA05), the orders and the pizza queue (BCK12), starts the preparation of a pizza (BCK16), records its progress (BCK17) and completes it (BCK18).                                                                                                                                                 |
| **Customer**                   | External client interacting with the system to consult the catalog and their own customer data.                                                                                                                                                                                                       |
| **Guest**                      | Person without a session. Has only the Guest permissions: browse the public catalogue (with the allergens of each product), use the authentication entry points (AA05) and read the Privacy Policy (GDP04).                                                                                                                            |
| **3D Visualization Module**    | Secondary (system) actor. The embedded 3D viewer that consumes the active kitchen configuration to render the kitchen, and renders its lighting.                                                                                                                                                      |
| **AI Scheduling Module**       | Secondary (system) actor. The SWI-Prolog service that calculates the Bill of Materials and the requirements planning (AI05) and schedules the assembly and cooking of the pending pizzas (AI07). The Web Application reaches it only through the Back-End Application, which calls it with a service key; direct calls with a Manager token are used for tests and demos. |
| **Invited User**               | Person with an inactive account and an activation invitation (AA06), not yet authenticated. Completes the activation (AA07).                                                                                                                                                                          |
| **E-mail Server**              | Secondary (system) actor. SMTP server that delivers the e-mails sent by the back end: password recovery links (AA01) and activation invitations (AA06). Mailpit in every environment ([ADR-0024](../adr/0024-e-mail-delivery-with-nodemailer-and-mailpit.md)).                                        |
| **External Identity Provider** | Secondary (external) actor. OpenID Connect provider (Google, Microsoft) that authenticates external users (AA02) and confirms the identity of an invited external user (AA07).                                                                                                                        |

## Use Cases Diagram

![Global Use Case View](./diagrams/use-case-views/global-use-case-view.svg)

## User Stories

### BCK01: User and Authentication Management

![BCK01 Use Case View](./diagrams/use-case-views/bck01-use-cases-view.svg)

#### Flow Mapping

| User Story | Use Case               | Primary Actor    | Flow Document (SAD)                                       |
| :--------- | :--------------------- | :--------------- | :-------------------------------------------------------- |
| **BCK01**  | UC1: Authenticate User | System User      | [Login](../flows/authentication/login.md)                 |
| **BCK01**  | UC2: Register User     | LaPrizza Manager | [Register User](../flows/authentication/register-user.md) |
| **BCK01**  | UC3: List Users        | LaPrizza Manager | [List Users](../flows/user/list-users.md)                 |
| **BCK01**  | UC4: Get User          | LaPrizza Manager | [Get User](../flows/user/get-user.md)                     |
| **BCK01**  | UC5: Update User       | LaPrizza Manager | [Update User](../flows/user/update-user.md)               |

### BCK02: Customer Management

![BCK02 Use Case View](./diagrams/use-case-views/bck02-use-cases-view.svg)

#### Flow Mapping

| User Story | Use Case               | Primary Actor    | Flow Document (SAD)                                         |
| :--------- | :--------------------- | :--------------- | :---------------------------------------------------------- |
| **BCK02**  | UC1: Register Customer | LaPrizza Manager | [Register Customer](../flows/customer/register-customer.md) |
| **BCK02**  | UC2: List Customers    | LaPrizza Manager | [List Customers](../flows/customer/list-search-customer.md) |
| **BCK02**  | UC3: Update Customer   | LaPrizza Manager | [Update Customer](../flows/customer/update-customer.md)     |

### BCK03: Product Category Management

![BCK03 Use Case View](./diagrams/use-case-views/bck03-use-case-view.svg)

#### Flow Mapping

| User Story | Use Case                     | Primary Actor    | Flow Document (SAD)                                                                  |
| :--------- | :--------------------------- | :--------------- | :----------------------------------------------------------------------------------- |
| **BCK03**  | UC1: Create Product Category | LaPrizza Manager | [Create Product Category](../flows/product-category/create-product-category.md)      |
| **BCK03**  | UC2: List Product Categories | LaPrizza Manager | [List Product Categories](../flows/product-category/list-search-product-category.md) |
| **BCK03**  | UC3: Update Product Category | LaPrizza Manager | [Update Product Category](../flows/product-category/update-product-category.md)      |
| **BCK03**  | UC4: Remove Product Category | LaPrizza Manager | [Remove Product Category](../flows/product-category/remove-product-category.md)      |

### BCK04: Allergen Management

![BCK04 Use Case View](./diagrams/use-case-views/bck04-use-case-view.svg)

#### Flow Mapping

| User Story | Use Case                      | Primary Actor               | Flow Document (SAD)                                                       |
| :--------- | :---------------------------- | :-------------------------- | :------------------------------------------------------------------------ |
| **BCK04**  | UC1: Create Allergen          | LaPrizza Manager            | [Create Allergen](../flows/allergen/create-allergen.md)                   |
| **BCK04**  | UC2: List Allergens           | LaPrizza Manager / Employee | [List Allergens](../flows/allergen/list-search-allergens.md)              |
| **BCK04**  | UC3: Consult Allergen by Id   | LaPrizza Manager / Employee | [Consult Allergen by Id](../flows/allergen/consult-allergen-by-id.md)     |
| **BCK04**  | UC4: Consult Allergen by Name | LaPrizza Manager / Employee | [Consult Allergen by Name](../flows/allergen/consult-allergen-by-name.md) |
| **BCK04**  | UC5: Deactivate Allergen      | LaPrizza Manager            | [Deactivate Allergen](../flows/allergen/deactivate-allergen.md)           |

### BCK05: Product Management

![BCK05 Use Case View](./diagrams/use-case-views/bck05-use-case-view.svg)

#### Flow Mapping

| User Story | Use Case            | Primary Actor               | Flow Document (SAD)                                      |
| :--------- | :------------------ | :-------------------------- | :------------------------------------------------------- |
| **BCK05**  | UC1: Create Product | LaPrizza Manager            | [Create Product](../flows/product/create-product.md)     |
| **BCK05**  | UC2: List Products  | LaPrizza Manager / Employee | [List Products](../flows/product/list-search-product.md) |
| **BCK05**  | UC3: Get Product    | LaPrizza Manager / Employee | [Get Product](../flows/product/get-product.md)           |
| **BCK05**  | UC4: Update Product | LaPrizza Manager            | [Update Product](../flows/product/update-product.md)     |

### BCK06: Pizza Size Management

![BCK06 Use Case View](./diagrams/use-case-views/bck06-use-case-view.svg)

#### Flow Mapping

| User Story | Use Case               | Primary Actor    | Flow Document (SAD)                                               |
| :--------- | :--------------------- | :--------------- | :---------------------------------------------------------------- |
| **BCK06**  | UC1: Create Pizza Size | LaPrizza Manager | [Create Pizza Size](../flows/pizza-size/create-pizza-size.md)     |
| **BCK06**  | UC2: List Pizza Sizes  | LaPrizza Manager | [List Pizza Sizes](../flows/pizza-size/list-search-pizza-size.md) |
| **BCK06**  | UC3: Get Pizza Size    | LaPrizza Manager | [Get Pizza Sizes](../flows/pizza-size/get-pizza-size.md)          |
| **BCK06**  | UC4: Update Pizza Size | LaPrizza Manager | [Update Pizza Size](../flows/pizza-size/update-pizza-size.md)     |

### BCK07: Pizza Component Type Management

![BCK07 Use Case View](./diagrams/use-case-views/bck07-use-case-view.svg)

#### Flow Mapping

| User Story | Use Case                         | Primary Actor    | Flow Document (SAD)                                                                             |
| :--------- | :------------------------------- | :--------------- | :---------------------------------------------------------------------------------------------- |
| **BCK07**  | UC1: Create Pizza Component Type | LaPrizza Manager | [Create Pizza Component Type](../flows/pizza-component-type/create-pizza-component-type.md)     |
| **BCK07**  | UC2: List Pizza Component Types  | LaPrizza Manager | [List Pizza Component Types](../flows/pizza-component-type/list-search-pizza-component-type.md) |
| **BCK07**  | UC3: Update Pizza Component Type | LaPrizza Manager | [Update Pizza Component Type](../flows/pizza-component-type/update-pizza-component-type.md)     |
| **BCK07**  | UC4: Remove Pizza Component Type | LaPrizza Manager | [Remove Pizza Component Type](../flows/pizza-component-type/remove-pizza-component-type.md)     |

### BCK08: Pizza Component Configuration

![BCK08 Use Case View](./diagrams/use-case-views/bck08-use-case-view.svg)

#### Flow Mapping

| User Story | Use Case                                  | Primary Actor    | Flow Document (SAD)                                                                                                       |
| :--------- | :---------------------------------------- | :--------------- | :------------------------------------------------------------------------------------------------------------------------ |
| **BCK08**  | UC1: Create Pizza Component Configuration | LaPrizza Manager | [Create Pizza Component Configuration](../flows/pizza-component-configuration/create-component-size-configuration.md)     |
| **BCK08**  | UC2: List Pizza Component Configurations  | LaPrizza Manager | [List Pizza Component Configurations](../flows/pizza-component-configuration/list-search-component-size-configuration.md) |
| **BCK08**  | UC3: Update Pizza Component Configuration | LaPrizza Manager | [Update Pizza Component Configuration](../flows/pizza-component-configuration/update-component-size-configuration.md)     |
| **BCK08**  | UC4: Remove Pizza Component Configuration | LaPrizza Manager | [Remove Pizza Component Configuration](../flows/pizza-component-configuration/remove-component-size-configuration.md)     |

### BCK09: Stock Information Management

![BCK09 Use Case View](./diagrams/use-case-views/bck09-use-case-view.svg)

#### Flow Mapping

| User Story | Use Case                  | Primary Actor    | Flow Document (SAD)                                       |
| :--------- | :------------------------ | :--------------- | :-------------------------------------------------------- |
| **BCK09**  | UC1: List Product Stock   | LaPrizza Manager | [List Product Stock](../flows/stock/list-search-stock.md) |
| **BCK09**  | UC2: Get Product Stock    | LaPrizza Manager | [Get Product Stock](../flows/stock/get-stock.md)          |
| **BCK09**  | UC3: Adjust Product Stock | LaPrizza Manager | [Adjust Product Stock](../flows/stock/adjust-stock.md)    |

### BCK10: Predefined Pizza Management

![BCK10 Use Case View](./diagrams/use-case-views/bck10-use-case-view.svg)

#### Flow Mapping

| User Story | Use Case                              | Primary Actor    | Flow Document (SAD)                                                                               |
| :--------- | :------------------------------------ | :--------------- | :------------------------------------------------------------------------------------------------ |
| **BCK10**  | UC1: Define Predefined Pizza          | LaPrizza Manager | [Define Predefined Pizza](../flows/predefined-pizza/define-predefined-pizza.md)                   |
| **BCK10**  | UC2: List Predefined Pizzas           | LaPrizza Manager | [List Predefined Pizzas](../flows/predefined-pizza/list-search-predefined-pizzas.md)              |
| **BCK10**  | UC3: Consult Predefined Pizza by Id   | LaPrizza Manager | [Consult Predefined Pizza by Id](../flows/predefined-pizza/consult-predefined-pizza-by-id.md)     |
| **BCK10**  | UC4: Consult Predefined Pizza by Name | LaPrizza Manager | [Consult Predefined Pizza by Name](../flows/predefined-pizza/consult-predefined-pizza-by-name.md) |
| **BCK10**  | UC5: Update Predefined Pizza          | LaPrizza Manager | [Update Predefined Pizza](../flows/predefined-pizza/update-predefined-pizza.md)                   |
| **BCK10**  | UC6: Deactivate Predefined Pizza      | LaPrizza Manager | [Deactivate Predefined Pizza](../flows/predefined-pizza/deactivate-predefined-pizza.md)           |

### BCK11: Product Catalogue and Product Information

![BCK11 Use Case View](./diagrams/use-case-views/bck11-use-case-view.svg)

#### Flow Mapping

| User Story | Use Case                    | Primary Actor    | Flow Document (SAD)                                                           |
| :--------- | :-------------------------- | :--------------- | :---------------------------------------------------------------------------- |
| **BCK11**  | UC1: List Product Catalogue | LaPrizza Manager | [List Product Catalogue](../flows/product-catalogue/list-search-catalogue.md) |
| **BCK11**  | UC2: Get Catalogue Item     | LaPrizza Manager | [Get Catalogue Item](../flows/product-catalogue/get-catalogue-item.md)        |

### BCK12: Customer Orders and Pizza Preparation Queue

Guests and Customers quote and submit their own pizza orders (predefined or personalized pizzas only); the accepted client submission is the confirmation. Each order keeps an order-time snapshot (recipe, size, components with stock units and prices, price and allergens), reserves its table delivery marker (M01..M99) atomically and puts each pizza in the preparation queue with a monotonic acceptance sequence. The Restaurant Staff and the Manager consult the orders and the pizza preparation feed. Stock is not changed by this story.

```mermaid
flowchart LR
    Guest([Guest])
    Customer([Customer])
    Staff([Restaurant Staff / Manager])

    subgraph BCK12 [BCK12: Customer Orders and Pizza Preparation Queue]
        direction TB
        UC1([UC1: Quote Order])
        UC2([UC2: Submit - Confirm Order])
        UC3([UC3: Consult Order])
        UC4([UC4: List Own Orders])
        UC5([UC5: List Orders - internal])
        UC6([UC6: Consult Pizza Preparation Feed])
    end

    Guest --> UC1
    Guest --> UC2
    Guest --> UC3
    Customer --> UC1
    Customer --> UC2
    Customer --> UC3
    Customer --> UC4
    Staff --> UC3
    Staff --> UC5
    Staff --> UC6

    UC2 -.->|<< include >>| UC1
```

#### Flow Mapping

| User Story | Use Case                            | Primary Actor              | Flow Document (SAD)                                                                  |
| :--------- | :---------------------------------- | :------------------------- | :----------------------------------------------------------------------------------- |
| **BCK12**  | UC1: Quote Order                    | Guest / Customer           | [Quote Order](../flows/customer-orders/quote-order.md)                               |
| **BCK12**  | UC2: Submit (Confirm) Order         | Guest / Customer           | [Submit Order](../flows/customer-orders/submit-order.md)                             |
| **BCK12**  | UC3: Consult Order                  | Guest / Customer / Staff   | [Consult Order](../flows/customer-orders/consult-orders.md#uc3---consult-order)      |
| **BCK12**  | UC4: List Own Orders                | Customer                   | [List Own Orders](../flows/customer-orders/consult-orders.md#uc4---list-own-orders)  |
| **BCK12**  | UC5: List Orders (internal)         | Restaurant Staff / Manager | [List Orders](../flows/customer-orders/consult-orders.md#uc5---list-orders-internal) |
| **BCK12**  | UC6: Consult Pizza Preparation Feed | Restaurant Staff / Manager | [Pizza Preparation Feed](../flows/customer-orders/pizza-preparation-feed.md)         |

### BCK15: Plan Amendments and Missing Work

The Restaurant Staff and the Manager see the pending pizzas that the Active plan does not allocate, with the reason and whether a new plan can include them. The Manager asks for a revised plan, with or without availability changes: the AI Scheduling Module calculates it, and the back end shows the old and new allocations, tables, objectives and resource states, the plans it would supersede and the warnings. Only the explicit confirmation records the changes and activates the revision. It is refused when the Active plan, the kitchen or the waiting pizzas changed since the preview. The changes act on unstarted activities only: completed work is not rewritten and work in progress is not moved nor restarted.

```mermaid
flowchart LR
    Staff([Restaurant Staff])
    Manager([LaPrizza Manager])
    AI([AI Scheduling Module])

    subgraph BCK15 [BCK15: Plan Amendments and Missing Work]
        direction TB
        UC1([UC1: Identify Missing Work])
        UC2([UC2: Preview a Plan Amendment])
        UC3([UC3: Confirm a Plan Amendment])
        UC4([UC4: Consult Plan Amendments])
    end

    Staff --> UC1
    Staff --> UC4
    Manager --> UC1
    Manager --> UC2
    Manager --> UC3
    Manager --> UC4
    UC2 -->|<< calculates >>| AI
```

#### Flow Mapping

| User Story | Use Case | Primary Actor | Flow Document (SAD) |
| :--------- | :------- | :------------ | :------------------ |
| **BCK15** | UC1: Identify Missing Work | Restaurant Staff / Manager | [Identify Missing Work](../flows/plan-amendments/identify-missing-work.md) |
| **BCK15** | UC2: Preview a Plan Amendment | LaPrizza Manager | [Amend a Preparation Plan](../flows/plan-amendments/amend-plan.md#preview) |
| **BCK15** | UC3: Confirm a Plan Amendment | LaPrizza Manager | [Amend a Preparation Plan](../flows/plan-amendments/amend-plan.md#confirmation) |
| **BCK15** | UC4: Consult Plan Amendments | Restaurant Staff / Manager | [Amend a Preparation Plan](../flows/plan-amendments/amend-plan.md#consultation) |

### BCK16: Pizza Preparation Start

The Restaurant Staff or the Manager records that a kitchen employee has started a waiting pizza of the Active plan. The start keeps the plan version, the time, the responsible user and the actual employee, deducts the stock of the pizza once and puts it `IN_PROGRESS`. A start that departs from the plan (another employee, another order of work or a time outside the tolerance) needs a reason. Consulting the queue or a plan, or playing the 3D viewer, never starts a pizza. An employee with an open assembly cannot start another pizza (BCK17). The progress (BCK17) and the completion (BCK18) are not part of this story.

```mermaid
flowchart LR
    Staff([Restaurant Staff / Manager])

    subgraph BCK16 [BCK16: Pizza Preparation Start]
        direction TB
        UC1([UC1: Start a Pizza Preparation])
    end

    Staff --> UC1
```

#### Flow Mapping

| User Story | Use Case | Primary Actor | Flow Document (SAD) |
| :--------- | :------- | :------------ | :------------------ |
| **BCK16** | UC1: Start a Pizza Preparation | Restaurant Staff / Manager | [Start a Pizza Preparation](../flows/customer-orders/start-preparation.md) (UC7 of the customer orders flows) |

### BCK17: Pizza Preparation Progress

The Restaurant Staff or the Manager records the end of the assembly and the start and end of the cooking of a started pizza, with the employee, oven and slot really used. Each event keeps its user and the time of the server, and shows its delay and differences from the plan, which never changes. One oven slot holds one pizza at a time and one employee has one open assembly at a time. The events are recorded from the pizza queue or from the operational mode of the 3D viewer, always with a confirmation: the demonstration mode and the animation record nothing. The pizza stays `IN_PROGRESS`: completion, order readiness, marker release, history and corrections belong to [BCK18](#bck18-execution-history-and-completion).

```mermaid
flowchart LR
    Staff([Restaurant Staff / Manager])
    Viz3D([3D Visualization Module])

    subgraph BCK17 [BCK17: Pizza Preparation Progress]
        direction TB
        UC1([UC1: Record the Progress of a Pizza])
        UC2([UC2: Consult the Progress of a Pizza])
    end

    Staff --> UC1
    Staff --> UC2
    Viz3D -->|<< plays the Active plan >>| UC1
```

#### Flow Mapping

| User Story | Use Case | Primary Actor | Flow Document (SAD) |
| :--------- | :------- | :------------ | :------------------ |
| **BCK17** | UC1: Record the Progress of a Pizza | Restaurant Staff / Manager | [Record the Progress of a Pizza](../flows/customer-orders/record-progress.md) (UC8 of the customer orders flows) |
| **BCK17** | UC2: Consult the Progress of a Pizza | Restaurant Staff / Manager | [Record the Progress of a Pizza](../flows/customer-orders/record-progress.md#web-application) (`GET /pizza-queue/{workItemId}/execution`) |

### BCK18: Execution History and Completion

The Restaurant Staff or the Manager completes a pizza after its assembly and its cooking have ended. A completed pizza is ready; its order is ready only when every pizza is completed, and only then its delivery marker is released. The assignment stays in the history of the order. Serving is outside the model. The Manager searches the history by period, order, resource and state, with the waiting time, the durations and the differences from the plan, and corrects a completed execution with a reason: the old and new values are kept. Completing one pizza, changing a plan or finishing a simulation never releases a marker.

```mermaid
flowchart LR
    Staff([Restaurant Staff / Manager])
    Manager([LaPrizza Manager])

    subgraph BCK18 [BCK18: Execution History and Completion]
        direction TB
        UC1([UC1: Complete a Pizza])
        UC2([UC2: Consult the Preparation History])
        UC3([UC3: Correct a Completed Execution])
    end

    Staff --> UC1
    Manager --> UC2
    Manager --> UC3
```

#### Flow Mapping

| User Story | Use Case | Primary Actor | Flow Document (SAD) |
| :--------- | :------- | :------------ | :------------------ |
| **BCK18** | UC1: Complete a Pizza | Restaurant Staff / Manager | [Complete a Pizza](../flows/customer-orders/complete-preparation.md) (UC10 of the customer orders flows) |
| **BCK18** | UC2: Consult the Preparation History | LaPrizza Manager | [Consult the History](../flows/customer-orders/execution-history.md#uc11---consult-the-history) (UC11) |
| **BCK18** | UC3: Correct a Completed Execution | LaPrizza Manager | [Correct a Completed Execution](../flows/customer-orders/execution-history.md#uc12---correct-a-completed-execution) (UC12) |

### WEB01: SPA Setup and Integration

One single-page application gives every role access to the LaPrizza services. It is a React application built with Vite, organized as a registry of features that are developed and loaded independently but share one layout, one session, one route guard and one HTTP client. All business data is read and changed through the REST API of the back end, with the identifiers the back end returns; part of the client is generated from the OpenAPI document. The 3D viewer and the AI pages are features like any other, so they keep the common navigation, authentication and visual identity. The application is installed, configured and run from the common repository, and the configuration of each environment is documented; no credential is placed in the public files of the application.

```mermaid
flowchart LR
    User([Guest / System User])
    Dev([Developer / System Administrator])
    BE([Back-End Application])

    subgraph WEB01 [WEB01: SPA Setup and Integration]
        direction TB
        UC1([UC1: Open a Page of the Web Application])
        UC2([UC2: Install, Configure and Run the Web Application])
    end

    User --> UC1
    Dev --> UC2
    UC1 -->|<< REST, JSON >>| BE
```

#### Use Case Descriptions

| Use Case                                                | Primary Actor                   | Description                                                                                                   | Main Rules                                                                                                                                                                                                                                                                                                                                                                                                    | ADRs                                                                                                                                                                                                                              |
| :------------------------------------------------------ | :------------------------------ | :------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **UC1: Open a Page of the Web Application**             | Guest, System User              | Opens a URL of the application (menu, link or typed) and works with the page and its data.                    | Every path returns the SPA; the page is rendered inside the common layout after the route guard allows it (WEB03), and only then its code and data are loaded. Data comes only from the REST API (`/api/v2`) through the shared client (access token in memory, one refresh retry on `401`, timeouts, translated errors). The 3D viewer and the AI pages use the same layout, guard and client.               | [ADR-0007](../adr/0007-web-application-%28spa%29-technology-and-structure.md), [ADR-0010](../adr/0010-generate-dynamic-http-client-with-orval.md), [ADR-0054](../adr/0054-permission-driven-navigation-in-the-web-application.md) |
| **UC2: Install, Configure and Run the Web Application** | Developer, System Administrator | Installs the dependencies, configures the environment and runs or builds the application from the repository. | `npm ci` with the lock file; `.env` from `.env.example` (not committed); `VITE_API_BASE_URL` is the only setting that changes between environments (`http://localhost:3000/api/v2` in development, `/api/v2` behind nginx in staging and production). `VITE_*` values are public, so they never hold secrets. Staging and production builds are made by the deployment pipeline after lint and tests (SYS01). | [ADR-0007](../adr/0007-web-application-%28spa%29-technology-and-structure.md), [ADR-0018](../adr/0018-secrets-management-strategy.md)                                                                                             |

#### Flow Mapping

| User Story | Use Case                                            | Primary Actor                   | Flow Document (SAD)                                                                                                                                                      |
| :--------- | :-------------------------------------------------- | :------------------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **WEB01**  | UC1: Open a Page of the Web Application             | Guest, System User              | [Open a Page of the Web Application](../flows/web-application/open-web-application.md)                                                                                   |
| **WEB01**  | UC2: Install, Configure and Run the Web Application | Developer, System Administrator | [Web Application - Installation and configuration](../flows/web-application/README.md#installation-and-configuration-web01), [frontend README](../../frontend/README.md) |

The structure of the application, the element catalogue and the acceptance criteria are in the [Web Application README](../flows/web-application/README.md).

### WEB02: Consistent Layout and Navigation

Every page shares one layout: a header with the LaPrizza logo, the ☰ primary navigation, the language switcher, the theme and the account menu; breadcrumbs; the main content; and a footer. The header stays at the top while scrolling, so the restaurant identification and the navigation remain visible. Menus, forms, buttons and messages use shared components, so they look and behave the same everywhere. The interface is in English and Portuguese, and the chosen language is kept on every page and after a reload. The layout is designed for desktop and adapts to smaller screens without hiding sections or actions, and it can be used with the keyboard.

```mermaid
flowchart LR
    User([Guest / System User])

    subgraph WEB02 [WEB02: Consistent Layout and Navigation]
        direction TB
        UC1([UC1: Navigate with the Common Layout])
        UC2([UC2: Identify the Current Section and Go Back])
        UC3([UC3: Change the Language])
        UC4([UC4: Use the Application with the Keyboard])
        UC5([UC5: Use the Application on Different Screen Sizes])
    end

    User --> UC1
    User --> UC2
    User --> UC3
    User --> UC4
    User --> UC5
```

#### Use Case Descriptions

| Use Case                                               | Primary Actor      | Description                                                              | Main Rules                                                                                                                                                                                                                                                                                      | ADRs                                                                                                                                                                     |
| :----------------------------------------------------- | :----------------- | :----------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **UC1: Navigate with the Common Layout**               | Guest, System User | Opens the ☰ menu and chooses a section.                                 | Same header on every page (logo, ☰ menu, language, theme, account), sticky and with a fixed height. Menu grouped in sections (Kitchen, Menu, Customers, Administration) and filtered by permission (WEB03); empty sections are not shown. Shared buttons, forms, messages and dialogs (WEB04). | [ADR-0054](../adr/0054-permission-driven-navigation-in-the-web-application.md), [ADR-0055](../adr/0055-ui-consistency-and-input-validation-after-the-sprint-2-review.md) |
| **UC2: Identify the Current Section and Go Back**      | Guest, System User | Sees where they are and returns to a previous level or to the home page. | The active menu link is marked (`aria-current="page"`); breadcrumbs Home › Section › Page › Detail › Edit link back to every level; the logo leads to Home, as do the access-denied and not-found pages.                                                                                        | [ADR-0055](../adr/0055-ui-consistency-and-input-validation-after-the-sprint-2-review.md)                                                                                 |
| **UC3: Change the Language**                           | Guest, System User | Switches between English and Portuguese.                                 | Every text exists in both languages (checked by tests). The choice is saved in the browser and kept on every page and after a reload; the first visit follows the browser language, otherwise English; `<html lang>` follows the choice.                                                        | [ADR-0019](../adr/0019-internationalization-of-the-web-application-%28english-and-portuguese%29.md)                                                                      |
| **UC4: Use the Application with the Keyboard**         | Guest, System User | Moves through the menu, the pages and the forms with the keyboard.       | Skip link to the main content; native links, buttons and radio buttons; the menu button announces its state and closes with Escape, returning the focus; labelled navigation, breadcrumbs and fields, with the error text bound to its field.                                                   | [ADR-0055](../adr/0055-ui-consistency-and-input-validation-after-the-sprint-2-review.md)                                                                                 |
| **UC5: Use the Application on Different Screen Sizes** | Guest, System User | Uses the application on a desktop, a tablet or a phone.                  | Desktop first; below 48rem and 30rem the header and the pages are compacted, and the menu is behind ☰ at every width, so nothing essential is hidden. On short landscape screens the header scrolls with the page.                                                                             | [ADR-0055](../adr/0055-ui-consistency-and-input-validation-after-the-sprint-2-review.md)                                                                                 |

#### Flow Mapping

| User Story | Use Case | Primary Actor      | Flow Document (SAD)                                                                                                                  |
| :--------- | :------- | :----------------- | :----------------------------------------------------------------------------------------------------------------------------------- |
| **WEB02**  | UC1-UC5  | Guest, System User | Client-side behaviour, no flow of its own: [Web Application - Common layout](../flows/web-application/README.md#common-layout-web02) |

Evidence: `navigation.test.js` (menu sections and breadcrumbs), `registry.test.js`, `i18n.test.js`, `used-keys.test.js`, `theme-store.test.js` (front end); `web03-role-navigation.spec.js`, `web04-feedback.spec.js` (end-to-end).

### WEB03: Role-Based Navigation

The Web Application shows each user only the sections and actions they may use. The menu, the protection of each page and the buttons of each action are decided with the permissions returned by the back end for the session (or, without a session, the Guest permissions), never with role names, so they always follow Table 1 and give users with several roles the union of their access. Typing the URL of an unauthorized section shows a generic "access denied" page (or the login, for a Guest) and never loads its data. Role and account changes made by an Administrator reach an open tab when the user returns to it or when the API refuses a request. Hiding is only a convenience: the back end checks every request (AA05).

```mermaid
flowchart LR
    Guest([Guest])
    SystemUser([System User])

    subgraph WEB03 [WEB03: Role-Based Navigation]
        direction TB
        UC1([UC1: Navigate with the Permitted Menu])
        UC2([UC2: Open a Page by URL])
        UC3([UC3: Show Access Denied])
        UC4([UC4: Use Permitted Actions])
        UC5([UC5: Reflect Role and Status Changes])
    end

    Guest --> UC1
    Guest --> UC2
    SystemUser --> UC1
    SystemUser --> UC2
    SystemUser --> UC4
    SystemUser --> UC5

    UC3 -.->|<< extend >>| UC2
    UC5 -.->|<< extend >>| UC4
```

#### Use Case Descriptions

| Use Case                                  | Primary Actor      | Description                                                                                               | Main Rules                                                                                                                                                                                                                                                                                                                                                                                        | ADRs                                                                                                                                                      |
| :---------------------------------------- | :----------------- | :-------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **UC1: Navigate with the Permitted Menu** | Guest, System User | Opens the Web Application and sees a menu with only the sections they may use.                            | The session is restored and the Guest permissions are loaded before the first page. The menu uses the permissions of the session, or the Guest ones without a session, and shows each page whose permission is granted. A user with several roles sees the union of their sections; a user without roles sees only what a Guest sees. The Web Application keeps no copy of the permission matrix. | [ADR-0053](../adr/0053-permission-based-authorization-matrix.md), [ADR-0054](../adr/0054-permission-driven-navigation-in-the-web-application.md)          |
| **UC2: Open a Page by URL**               | Guest, System User | Opens a section from the menu or by typing its URL.                                                       | The same guard protects both paths, using the access rule of the page in the registry. While the session is being restored nothing is decided. A Guest goes to the login and returns to the requested page afterwards. Only an allowed page is loaded, so a refused page never requests its data. Unknown URLs show "page not found".                                                             | [ADR-0054](../adr/0054-permission-driven-navigation-in-the-web-application.md)                                                                            |
| **UC3: Show Access Denied**               | - (extends UC2)    | A user with a session opens a section they may not use.                                                   | Shown at the requested URL, inside the normal layout, with a link to the home page. The message is generic: it never names the permission, the role or anything of the page.                                                                                                                                                                                                                      | [ADR-0054](../adr/0054-permission-driven-navigation-in-the-web-application.md)                                                                            |
| **UC4: Use Permitted Actions**            | System User        | Uses the buttons and forms of a page (for example adjusting stock).                                       | Each action is offered only with the permission of its API route; read-only pages say so. The back end checks the request anyway: a refused request shows the error and triggers UC5.                                                                                                                                                                                                             | [ADR-0053](../adr/0053-permission-based-authorization-matrix.md), [ADR-0054](../adr/0054-permission-driven-navigation-in-the-web-application.md)          |
| **UC5: Reflect Role and Status Changes**  | System User        | After an Administrator changes the roles or the status of the account, the open tab shows the new access. | The user is reloaded from the back end when the tab becomes visible again and after any `403`. The menu, the guards and the buttons update at once; an open page that is no longer allowed becomes "access denied". A disabled account or an ended session (`401`) ends the session in the Web Application and leads to the login.                                                                | [ADR-0043](../adr/0043-secure-session-handling-in-the-api-and-the-spa.md), [ADR-0054](../adr/0054-permission-driven-navigation-in-the-web-application.md) |

#### Flow Mapping

| User Story | Use Case                              | Primary Actor      | Flow Document (SAD)                                                                                  |
| :--------- | :------------------------------------ | :----------------- | :--------------------------------------------------------------------------------------------------- |
| **WEB03**  | UC1: Navigate with the Permitted Menu | Guest, System User | [Navigate with the Permitted Menu](../flows/role-based-navigation/navigate-with-permitted-menu.md)   |
| **WEB03**  | UC2: Open a Page by URL               | Guest, System User | [Open a Page by URL](../flows/role-based-navigation/open-page-by-url.md)                             |
| **WEB03**  | UC3: Show Access Denied               | -                  | Shown in [Open a Page by URL](../flows/role-based-navigation/open-page-by-url.md)                    |
| **WEB03**  | UC4: Use Permitted Actions            | System User        | [Use Permitted Actions](../flows/role-based-navigation/use-permitted-actions.md)                     |
| **WEB03**  | UC5: Reflect Role and Status Changes  | System User        | [Reflect Role and Status Changes](../flows/role-based-navigation/reflect-role-and-status-changes.md) |

The page registry, the business rules and the element catalogue of the feature are in the [Role-Based Navigation README](../flows/role-based-navigation/README.md).

### WEB04: User Feedback and Validation

Every page of the Web Application gives the same kind of feedback: it says when something is loading, confirms what was saved, explains what is wrong in a form and how to fix it, asks before actions with significant consequences, and lets the user retry a failed request. These behaviours are shared components of the SPA, so every feature uses them in the same way; the back end remains the authority for every rule and answers with structured, translatable errors that never carry internal details.

```mermaid
flowchart LR
    User([System User])

    subgraph WEB04 [WEB04: User Feedback and Validation]
        direction TB
        UC1([UC1: Submit a Form])
        UC2([UC2: Confirm a Significant Action])
        UC3([UC3: Wait for Information])
        UC4([UC4: Recover from a Failure])
    end

    User --> UC1
    User --> UC2
    User --> UC3
    User --> UC4
    UC1 -.->|<< include >>| UC4
```

#### Use Case Descriptions

| Use Case                              | Primary Actor | Description                                                        | Main Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                        | ADRs                                                                                                                                                                                        |
| :------------------------------------ | :------------ | :----------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **UC1: Submit a Form**                | System User   | Fills a form and saves it.                                         | Rules are checked in the browser first (`validators.js`) and again by the API (Joi and domain). Each violation is shown on its field and in a summary with links to the fields; the text explains how to correct it (e.g. the password policy, the name rule, the stock limits). A second submission is ignored while one is running (`useSubmit`, submit guard). On failure the inputs keep their values; success is confirmed by a toast that closes after 3 s. | [ADR-0019](<../adr/0019-internationalization-of-the-web-application-(english-and-portuguese).md>), [ADR-0055](../adr/0055-ui-consistency-and-input-validation-after-the-sprint-2-review.md) |
| **UC2: Confirm a Significant Action** | System User   | Deactivates, deletes, removes stock or enters an unusual quantity. | A confirmation dialog (`useConfirm`) states what will happen before the request is sent; stock movements of 1000 units or more show the change (from → to).                                                                                                                                                                                                                                                                                                       | [ADR-0055](../adr/0055-ui-consistency-and-input-validation-after-the-sprint-2-review.md)                                                                                                    |
| **UC3: Wait for Information**         | System User   | Opens a page or a list.                                            | A global progress bar follows the pending requests; pages and lists show a placeholder that keeps the room of the content, so the layout does not move when the data arrives.                                                                                                                                                                                                                                                                                     | [ADR-0055](../adr/0055-ui-consistency-and-input-validation-after-the-sprint-2-review.md)                                                                                                    |
| **UC4: Recover from a Failure**       | System User   | A request fails (network, timeout, server error).                  | Errors are normalized by kind and translated by code (`error-normalizer.js`, `error-text.js`); messages never show server text, stack traces or session data; 5xx answers carry no details. Lists offer "Retry"; a failed operation is never shown as completed.                                                                                                                                                                                                  | [ADR-0055](../adr/0055-ui-consistency-and-input-validation-after-the-sprint-2-review.md)                                                                                                    |

#### Flow Mapping

| User Story | Use Case                          | Primary Actor | Flow Document (SAD)                                                                  |
| :--------- | :-------------------------------- | :------------ | :----------------------------------------------------------------------------------- |
| **WEB04**  | UC1: Submit a Form                | System User   | [Submit a Form](../flows/user-feedback/submit-form.md)                               |
| **WEB04**  | UC2: Confirm a Significant Action | System User   | [Confirm a Significant Action](../flows/user-feedback/confirm-significant-action.md) |
| **WEB04**  | UC3: Wait for Information         | System User   | [Wait for Information](../flows/user-feedback/wait-for-information.md)               |
| **WEB04**  | UC4: Recover from a Failure       | System User   | [Recover from a Failure](../flows/user-feedback/recover-from-failure.md)             |

The error contract, the shared components and the element catalogue are in the [User Feedback and Validation README](../flows/user-feedback/README.md). Domain-specific examples are in the feature flows: [Adjust Stock](../flows/stock/adjust-stock.md), [Kitchen Configuration JSON Format](../flows/kitchen-configuration/kitchen-configuration-json-format.md#errors-in-the-editor-web04), [Customer](../flows/customer/README.md).

Evidence: `submit-guard.test.js`, `validators.test.js`, `name-rules.test.js`, `feedback-store.test.js`, `confirm-store.test.js`, `error-normalizer.test.js`, `error-text.test.js`, `http-client-feedback.test.js`, `stock-rules.test.js`, `json-locations.test.js` (front end); `error-handler.test.js` (back end).

### WEB06: Kitchen Configuration and 3D Integration

The Kitchen Configuration and 3D Integration page lets a Manager import kitchen configurations (dimensions, equipment positions and visual properties), choose the one that is active and keep them up to date. The 3D Visualization Module renders the active configuration, which Managers and Employees can also see on the page. Employees have a read-only view: they can list and consult the configurations and see the viewer, but the page offers no create, edit, activate or delete controls and the API refuses those operations. The accepted JSON format is in [Kitchen Configuration JSON Format](../flows/kitchen-configuration/kitchen-configuration-json-format.md).

```mermaid
flowchart LR
    Manager([LaPrizza Manager])
    Employee([LaPrizza Employee])
    Viz3D([3D Visualization Module])

    subgraph WEB06 [WEB06: Kitchen Configuration and 3D Integration]
        direction TB
        UC1([UC1: Create/Import Configuration])
        UC2([UC2: Activate Configuration])
        UC3([UC3: Get Active Configuration])
        UC4([UC4: List and Consult Configurations])
        UC5([UC5: Edit Configuration])
        UC6([UC6: Delete Configuration])
    end

    Manager --> UC1
    Manager --> UC2
    Manager --> UC3
    Manager --> UC4
    Manager --> UC5
    Manager --> UC6

    Employee --> UC3
    Employee -.->|<< read-only >>| UC4

    Viz3D -->|<< consumes >>| UC3
```

#### Use Case Descriptions

| Use Case                                 | Primary Actor                                         | Description                                                                                                                                                                                                                                                                                                              | Main Rules                                                                                                                                                                                                                                                                                                                                                                                                               | ADRs                                                                                                                                                                                                                          |
| :--------------------------------------- | :---------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **UC1: Create/Import Configuration**     | LaPrizza Manager                                      | Creates a kitchen configuration from a JSON document. On the page, an imported file is read in the browser and loaded into the editor for review; saving sends it as `application/json` to the same endpoint used to create a configuration through the API. A dry-run endpoint validates a document without storing it. | The domain validates the structure with a JSON Schema (valid dimensions, scale limits) and enforces the business invariants (unique equipment ids, asset references that are absolute http(s) URLs or root-relative paths). All violations are returned together, each with its property path. The configuration is stored as a nested BSON object, keeps its assets as self-contained URL/URIs and is created inactive. | [ADR-0025](../adr/0025-strorage-model-of-kitchen-configurations.md), [ADR-0026](../adr/0026-asset-references-strategy.md), [ADR-0027](../adr/0027-content-validation-strategy.md), [ADR-0031](../adr/0031-import-approach.md) |
| **UC2: Activate Configuration**          | LaPrizza Manager                                      | Makes a stored configuration the one in use. The previously active configuration is deactivated.                                                                                                                                                                                                                         | Exactly one configuration is active at a time. The switch is atomic (partial unique index on the active flag and a transaction); concurrent activations answer 409 and activating the already active configuration is a no-op. After the switch, the page reloads the 3D viewer without a full page refresh.                                                                                                             | [ADR-0028](../adr/0028-atomic-activation-strategy.md), [ADR-0032](../adr/0032-viewer-reload-mechanism-in-the-frontend.md)                                                                                                     |
| **UC3: Get Active Configuration**        | LaPrizza Manager / Employee / 3D Visualization Module | Returns the active configuration so that the 3D viewer can render the kitchen.                                                                                                                                                                                                                                           | A dedicated endpoint serves it to the staff roles, and the viewer requests it every time it is mounted. When no configuration is active the answer is 404, the viewer shows an empty state and no hardcoded fallback layout is returned. The payload is self-sufficient, so assets are loaded directly from their URL/URIs.                                                                                              | [ADR-0026](../adr/0026-asset-references-strategy.md), [ADR-0030](../adr/0030-active-configuration-endpoint-and-no-fallback-policy.md)                                                                                         |
| **UC4: List and Consult Configurations** | LaPrizza Manager / Employee                           | Lists the stored configurations, showing which one is active, and consults one of them (name and JSON content).                                                                                                                                                                                                          | Read-only for the Employee: the page hides the Create, Edit, Activate and Delete controls.                                                                                                                                                                                                                                                                                                                               | [ADR-0030](../adr/0030-active-configuration-endpoint-and-no-fallback-policy.md)                                                                                                                                               |
| **UC5: Edit Configuration**              | LaPrizza Manager                                      | Changes the content of a stored configuration, including the active one.                                                                                                                                                                                                                                                 | An edit is validated again with the same rules as the creation. Editing the active configuration is allowed if the new content passes all validations, and the page then remounts the viewer so that it fetches the updated layout.                                                                                                                                                                                      | [ADR-0027](../adr/0027-content-validation-strategy.md), [ADR-0029](../adr/0029-rules-for-editing-and-deleting-the-active-configuration.md), [ADR-0032](../adr/0032-viewer-reload-mechanism-in-the-frontend.md)                |
| **UC6: Delete Configuration**            | LaPrizza Manager                                      | Removes a stored configuration.                                                                                                                                                                                                                                                                                          | The active configuration cannot be deleted (409), and the page does not offer the Delete button for it, so that the viewer never ends up without a configuration.                                                                                                                                                                                                                                                        | [ADR-0029](../adr/0029-rules-for-editing-and-deleting-the-active-configuration.md)                                                                                                                                            |

#### Flow Mapping

| User Story | Use Case                             | Primary Actor                                         | Flow Document (SAD)                                                                                            |
| :--------- | :----------------------------------- | :---------------------------------------------------- | :------------------------------------------------------------------------------------------------------------- | --- |
| **WEB06**  | UC1: Create/Import Configuration     | LaPrizza Manager                                      | [Create / Import Kitchen Configuration](../flows/kitchen-configuration/create-import-kitchen-configuration.md) |
| **WEB06**  | UC2: Activate Configuration          | LaPrizza Manager                                      | [Activate Kitchen Configuration](../flows/kitchen-configuration/activate-kitchen-configuration.md)             |
| **WEB06**  | UC3: Get Active Configuration        | LaPrizza Manager / Employee / 3D Visualization Module | [Get Active Kitchen Configuration](../flows/kitchen-configuration/get-active-kitchen-configuration.md)         |
| **WEB06**  | UC4: List and Consult Configurations | LaPrizza Manager / Employee                           | [List and Consult Configurations](../flows/kitchen-configuration/list-and-consult-configurations.md)           |     |
| **WEB06**  | UC5: Edit Configuration              | LaPrizza Manager                                      | [Edit Configuration](../flows/kitchen-configuration/edit-configuration.md)                                     |
| **WEB06**  | UC6: Delete Configuration            | LaPrizza Manager                                      | [Delete Configuration](../flows/kitchen-configuration/delete-configuration.md)                                 |

The C4 context, container and component views of the feature are in [Kitchen Configuration C4 Views](../flows/kitchen-configuration/c4-views.md).

### WEB07: Artificial Intelligence Configuration and Execution

The AI configuration and execution page lets a Manager prepare the inputs of the requirements planning and run it through the AI Scheduling Module. The Manager creates, consults, edits and deactivates daily product-consumption forecasts, exports the products as JSON, imports a supplier scenario prepared by hand or with an LLM after inspecting it, executes a saved forecast version with a chosen supplier scenario, and consults every saved result together with the versions of the inputs it used. Forecasts and supplier scenarios are immutable and versioned: an edit saves the next version and a delete is a deactivation, so earlier results keep their meaning. Every calculation is a simulation: it never changes the stored stock nor creates purchase orders. The page and all its endpoints are restricted to the Manager: the back end checks a permission on every request (403 otherwise), the route `/ai` requires `planning:execute` and the navigation hides the page from other users. The accepted supplier JSON format is in [Supplier Scenario JSON Format](../flows/ai-planning/supplier-json-format.md).

```mermaid
flowchart LR
    Manager([LaPrizza Manager])
    AI([AI Scheduling Module])

    subgraph WEB07 [WEB07: Artificial Intelligence Configuration and Execution]
        direction TB
        UC1([UC1: Create Forecast])
        UC2([UC2: List and Consult Forecasts])
        UC3([UC3: Edit Forecast - new version])
        UC4([UC4: Delete - Deactivate Forecast])
        UC5([UC5: Export Products])
        UC6([UC6: Import Supplier Scenario])
        UC7([UC7: List and Consult Supplier Scenarios])
        UC8([UC8: Deactivate Supplier Scenario])
        UC9([UC9: Execute Forecast])
        UC10([UC10: Consult Planning Results])
    end

    Manager --> UC1
    Manager --> UC2
    Manager --> UC3
    Manager --> UC4
    Manager --> UC5
    Manager --> UC6
    Manager --> UC7
    Manager --> UC8
    Manager --> UC9
    Manager --> UC10

    UC3 -.->|<< extend >>| UC1
    UC9 -->|<< executes >>| AI
```

#### Use Case Descriptions

| Use Case                                     | Primary Actor    | Description                                                                                                                                                                                                                                                                                | Main Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | ADRs                                                                                                                                                                   |
| :------------------------------------------- | :--------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **UC1: Create Forecast**                     | LaPrizza Manager | Creates a forecast: name, period (start and end dates) and daily entries (date, sellable product, size when the product is a pizza, quantity). The page checks the form with the same rules as the back end before sending it.                                                             | Quantities are non-negative integers and omitted entries mean zero consumption. Every rule is checked and all problems are returned together: real dates, end not before start, at least one entry, dates inside the period, known and sellable product, size required for a predefined pizza and only one of its sizes, no size for other products, no duplicate date/product/size. The back end assigns the version (1, or the next one of the same name, ignoring case); a `version` sent by the client is ignored. | [ADR-0046](../adr/0046-immutable-versioned-forecasts-and-supplier-scenarios.md), [ADR-0004](../adr/0004-contract-first-rest-api.md)                                    |
| **UC2: List and Consult Forecasts**          | LaPrizza Manager | Lists the active forecasts, grouped by name with every active version (newest first, tagged "Latest"), and shows one version with its entries, totals and the "omitted entries mean zero" note.                                                                                            | Only active versions are listed or returned; a deactivated or unknown id answers 404. The page builds the detail from the list; `GET /forecasts/{id}` is available through the API.                                                                                                                                                                                                                                                                                                                                    | [ADR-0046](../adr/0046-immutable-versioned-forecasts-and-supplier-scenarios.md)                                                                                        |
| **UC3: Edit Forecast (new version)**         | LaPrizza Manager | Opens the editor prefilled with an existing version and saves the changes as the next version of the same name.                                                                                                                                                                            | The name is read-only in the editor. Saving is a `POST` with the same name and the same rules as UC1; the edited version is never changed, so the results calculated with it stay linked to it.                                                                                                                                                                                                                                                                                                                        | [ADR-0046](../adr/0046-immutable-versioned-forecasts-and-supplier-scenarios.md), [ADR-0047](../adr/0047-recording-planning-runs-with-their-input-versions.md)          |
| **UC4: Delete (Deactivate) Forecast**        | LaPrizza Manager | Removes a forecast version from the list after a confirmation dialog.                                                                                                                                                                                                                      | Soft delete: only `{ "isActive": false }` is accepted. The document stays in the database, the saved results keep its reference, its version number is never reused, and it can no longer be chosen for a new execution.                                                                                                                                                                                                                                                                                               | [ADR-0046](../adr/0046-immutable-versioned-forecasts-and-supplier-scenarios.md)                                                                                        |
| **UC5: Export Products**                     | LaPrizza Manager | Downloads the products that can be bought as a JSON file, the input to prepare the supplier file manually or with an LLM.                                                                                                                                                                  | Includes raw materials, purchased aggregates and stock-controlled products sold directly; excludes produced aggregates and products without stock control (pizzas). Each product has its id, name, kind and the abstract stock unit; the selling price is optional and never excludes a product. Always a fresh export.                                                                                                                                                                                                | [ADR-0048](../adr/0048-supplier-import-with-client-side-checks-and-server-dry-run.md)                                                                                  |
| **UC6: Import Supplier Scenario**            | LaPrizza Manager | Pastes or loads a supplier JSON file, inspects it (parse, local checks and a server dry-run that stores nothing), reviews the preview and confirms to save it.                                                                                                                             | Suppliers with unique ids (name optional); products that exist, each listed once, with offers from listed suppliers, at most one per supplier; offer price in EUR ≥ 0, positive integer stock units, lead time in days ≥ 0, optional supply limit. Missing fields and invalid values are rejected with their path. A rejected file saves nothing, so the previous scenario stays in use. Saved offers are always marked simulated. Versioned like the forecasts.                                                       | [ADR-0046](../adr/0046-immutable-versioned-forecasts-and-supplier-scenarios.md), [ADR-0048](../adr/0048-supplier-import-with-client-side-checks-and-server-dry-run.md) |
| **UC7: List and Consult Supplier Scenarios** | LaPrizza Manager | Lists the active supplier scenarios and shows the offers of one.                                                                                                                                                                                                                           | Products without offers, or exported products missing from the scenario, are shown as "No configured supplier"; every offer is tagged "Simulated".                                                                                                                                                                                                                                                                                                                                                                     | [ADR-0046](../adr/0046-immutable-versioned-forecasts-and-supplier-scenarios.md)                                                                                        |
| **UC8: Deactivate Supplier Scenario**        | LaPrizza Manager | Removes a supplier scenario version from the list after a confirmation dialog.                                                                                                                                                                                                             | Same soft delete as UC4. Saved results keep their reference; the scenario is no longer the default for new executions.                                                                                                                                                                                                                                                                                                                                                                                                 | [ADR-0046](../adr/0046-immutable-versioned-forecasts-and-supplier-scenarios.md)                                                                                        |
| **UC9: Execute Forecast**                    | LaPrizza Manager | Runs the requirements planning of a chosen forecast version with a chosen supplier scenario (by default the latest active ones) and shows daily needs, production, replenishment by product, the daily purchase plan with suppliers and expected delivery dates, unmet needs and warnings. | The back end builds the input snapshot (catalogue and BOM, stock, AI scenario, forecast, supplier scenario) and calls the AI Scheduling Module with a service key. The calculation is synchronous and read-only: stock and the scenario stock are never changed. The page shows progress, sends one request per click and maps each failure to invalid input, missing information or service unavailable. Only a successful calculation is saved as a run.                                                             | [ADR-0047](../adr/0047-recording-planning-runs-with-their-input-versions.md), [ADR-0049](../adr/0049-synchronous-ai-execution-with-duplicate-submission-guard.md)      |
| **UC10: Consult Planning Results**           | LaPrizza Manager | Lists the saved results, optionally for one forecast version, and opens the full plan of one of them.                                                                                                                                                                                      | Each run records the request, the forecast and supplier scenario versions, the snapshot id, the BOM version, the stock source and the full result, taken from the snapshot built by the back end. The list (100 most recent) has no full result; the detail has it.                                                                                                                                                                                                                                                    | [ADR-0047](../adr/0047-recording-planning-runs-with-their-input-versions.md)                                                                                           |

#### Flow Mapping

| User Story | Use Case                                 | Primary Actor    | Flow Document (SAD)                                                                                |
| :--------- | :--------------------------------------- | :--------------- | :------------------------------------------------------------------------------------------------- |
| **WEB07**  | UC1: Create Forecast                     | LaPrizza Manager | [Create Forecast](../flows/ai-planning/create-forecast.md)                                         |
| **WEB07**  | UC2: List and Consult Forecasts          | LaPrizza Manager | [List and Consult Forecasts](../flows/ai-planning/list-and-consult-forecasts.md)                   |
| **WEB07**  | UC3: Edit Forecast (new version)         | LaPrizza Manager | [Edit Forecast](../flows/ai-planning/edit-forecast.md)                                             |
| **WEB07**  | UC4: Delete (Deactivate) Forecast        | LaPrizza Manager | [Deactivate Forecast](../flows/ai-planning/deactivate-forecast.md)                                 |
| **WEB07**  | UC5: Export Products                     | LaPrizza Manager | [Export Products](../flows/ai-planning/export-products.md)                                         |
| **WEB07**  | UC6: Import Supplier Scenario            | LaPrizza Manager | [Import Supplier Scenario](../flows/ai-planning/import-supplier-scenario.md)                       |
| **WEB07**  | UC7: List and Consult Supplier Scenarios | LaPrizza Manager | [List and Consult Supplier Scenarios](../flows/ai-planning/list-and-consult-supplier-scenarios.md) |
| **WEB07**  | UC8: Deactivate Supplier Scenario        | LaPrizza Manager | [Deactivate Supplier Scenario](../flows/ai-planning/deactivate-supplier-scenario.md)               |
| **WEB07**  | UC9: Execute Forecast                    | LaPrizza Manager | [Execute Forecast](../flows/ai-planning/execute-forecast.md)                                       |
| **WEB07**  | UC10: Consult Planning Results           | LaPrizza Manager | [Consult Planning Results](../flows/ai-planning/consult-planning-results.md)                       |

The REST API summary, the business rules and the element catalogue of the feature are in the [AI Planning README](../flows/ai-planning/README.md); the container interactions of the execution are in the Level 2 Process View of [Views](../design/views.md).

### WEB08: Order and Execution Workspace

The Web Application follows an order from its submission by the client to the readiness of its pizzas. Guests and Customers create, quote and submit their own orders, with the delivery marker checked as in BCK12; a refused submission keeps the draft. The Restaurant Staff and the Manager see the orders and the pizza queue, and open a pizza to see its plan, its recorded execution and its place in the 3D viewer. Operational pages are marked, and the link to the viewer only replays the plan: the operational mode is always chosen by the user. Customer contacts and dietary profiles are never shown there.

```mermaid
flowchart LR
    Client([Guest / Customer])
    Staff([Restaurant Staff / Manager])
    Viz3D([3D Visualization Module])

    subgraph WEB08 [WEB08: Order and Execution Workspace]
        direction TB
        UC1([UC1: Create, Quote and Submit an Order])
        UC2([UC2: Follow Own Orders])
        UC3([UC3: Follow the Orders and the Pizza Queue])
        UC4([UC4: Consult the Plan and Execution of a Pizza])
    end

    Client --> UC1
    Client --> UC2
    Staff --> UC3
    Staff --> UC4
    UC4 -.->|<< extend >>| UC3
    UC4 -->|<< highlights the pizza >>| Viz3D
```

#### Use Case Descriptions

| Use Case | Primary Actor | Description | Main Rules | ADRs |
| :--- | :--- | :--- | :--- | :--- |
| **UC1: Create, Quote and Submit an Order** | Guest / Customer | Builds the order from the menu, sees the price calculated by the back end and submits it. | The quote must be of the current pizzas. The marker is `M01` to `M99`. A refusal keeps the draft; a retry does not create a second order. There is no staff confirmation. | [ADR-0061](../adr/0061-guest-order-access-token.md) |
| **UC2: Follow Own Orders** | Guest / Customer | Shows the state of the own orders and of their pizzas. | A Guest sees the orders submitted in the same browser tab. The marker never gives access to an order. | [ADR-0061](../adr/0061-guest-order-access-token.md) |
| **UC3: Follow the Orders and the Pizza Queue** | Restaurant Staff / Manager | Lists the orders and one row per pizza, by arrival. | Refreshed every 10 seconds. Without contacts or dietary data. Actions without permission are not shown. | [ADR-0070](../adr/0070-selected-pizza-in-the-address.md) |
| **UC4: Consult the Plan and Execution of a Pizza** | Restaurant Staff / Manager | Shows the planned and actual times of the assembly and cooking, and links to the 3D viewer. | Read-only. The link appears only when the Active plan has the pizza, and opens the demonstration mode. | [ADR-0070](../adr/0070-selected-pizza-in-the-address.md) |

#### Flow Mapping

| User Story | Use Case | Primary Actor | Flow Document (SAD) |
| :--------- | :------- | :------------ | :------------------ |
| **WEB08** | UC1: Create, Quote and Submit an Order | Guest / Customer | [Order Draft](../flows/customer-orders/order-workspace.md#order-draft) |
| **WEB08** | UC2: Follow Own Orders | Guest / Customer | [Pages](../flows/customer-orders/order-workspace.md#pages) |
| **WEB08** | UC3: Follow the Orders and the Pizza Queue | Restaurant Staff / Manager | [From the Submission to the Viewer](../flows/customer-orders/order-workspace.md#from-the-submission-to-the-viewer) |
| **WEB08** | UC4: Consult the Plan and Execution of a Pizza | Restaurant Staff / Manager | [Pizza of an Order](../flows/customer-orders/order-workspace.md#pizza-of-an-order) |

### AA01: Local Authentication

A System User signs in with a local account: the e-mail of the account and its password, without an external identity provider. The login page is opened from the **Login** button of the header; once signed in, the header shows the account menu, with **Change password** and **Logout**, and the Change password page also offers **Logout on all devices**. A user who forgot the password asks for a recovery link, receives it by e-mail and sets a new password with it. Local accounts follow the same activation, role, logout and access-control rules as external accounts (AA02): both end in the same session, and roles are always read from the database (AA03). All paths are under `/api/v2`.

The password rules are the same everywhere a password is chosen (AA01, AA07): 8 to 64 characters, with at least one uppercase letter and one of `! @ # $ % ^ & * . , - _ ?`. They are shown on every page where a password is chosen and checked by the back end.

```mermaid
flowchart LR
    User([System User])
    Mail([E-mail Server])

    subgraph AA01 [AA01: Local Authentication]
        direction TB
        UC1([UC1: Log In with a Local Account])
        UC2([UC2: End Sessions])
        UC3([UC3: Request Password Recovery])
        UC4([UC4: Reset Password])
        UC5([UC5: Change Password])
    end

    User --> UC1
    User --> UC2
    User --> UC3
    User --> UC4
    User --> UC5

    UC3 -->|<< sends link via >>| Mail
    UC4 -.->|<< uses link of >>| UC3
    UC2 -.->|<< requires >>| UC1
    UC5 -.->|<< requires >>| UC1
```

#### Use Case Descriptions

| Use Case                             | Primary Actor | Description                                                                                                                                                                                                                  | Main Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | ADRs                                                                                                                                                                                                                                                                                                                                                                          |
| :----------------------------------- | :------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **UC1: Log In with a Local Account** | System User   | Opens the login page from the **Login** button of the header and signs in with the e-mail and the password of the account. On success the user returns to the page that was requested and the header shows the account menu. | The e-mail is normalized (trim, lowercase). An unknown account and a wrong password answer the same `401 INVALID_CREDENTIALS`, and a fictitious Argon2 verification runs for unknown accounts so the time is the same. From the 3rd consecutive failure the account waits 1, 5 and then 30 minutes (`429 TOO_MANY_ATTEMPTS` with `Retry-After`), also for unknown e-mails, which are counted by their hash. Failed attempts are also limited per IP. Only with the correct password does an inactive or disabled account get `403 ACCOUNT_INACTIVE` (the user is told to use the activation invitation) or `403 ACCOUNT_DISABLED`. A successful login reads the roles from the database, creates a session and returns a 60-minute access token kept only in memory, plus a 7-day refresh token in an `HttpOnly`, `Secure`, `SameSite=Strict` cookie. Passwords are stored with Argon2id and never returned. | [ADR-0003](../adr/0003-authentication-and-authorization.md), [ADR-0009](../adr/0009-implement-rate-limiting-policies.md), [ADR-0012](../adr/0012-implement-refresh-tokens-for-secure-sessions.md), [ADR-0043](../adr/0043-secure-session-handling-in-the-api-and-the-spa.md), [ADR-0022](../adr/0022-local-login-without-account-enumeration-and-with-progressive-lockout.md) |
| **UC2: End Sessions**                | System User   | Chooses **Logout** in the account menu of the header (this session), or **Logout on all devices** on the Change password page, after a confirmation.                                                                         | Logout revokes the session identified by the access token and clears the refresh cookie (`204`). Logout on all devices also increments `tokenVersion` and revokes every session of the user. An ended session is refused on the next request (`401 SESSION_REVOKED`) and its refresh token can no longer be used, even before the access token expires.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | [ADR-0012](../adr/0012-implement-refresh-tokens-for-secure-sessions.md), [ADR-0043](../adr/0043-secure-session-handling-in-the-api-and-the-spa.md)                                                                                                                                                                                                                            |
| **UC3: Request Password Recovery**   | System User   | From the login page, opens "Forgot your password?" and types the e-mail of the account.                                                                                                                                      | Always the same answer (`202`) and the same message, whether the account exists or not; the work is done after the answer. Only active accounts receive the e-mail, with a link to `/reset-password#token=...` valid for 30 minutes. The token is 256 random bits and only its SHA-256 is stored; a new request invalidates the previous links. Passwords are never sent by e-mail. Limited to 3 requests per hour per IP.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | [ADR-0009](../adr/0009-implement-rate-limiting-policies.md), [ADR-0023](../adr/0023-password-recovery-with-single-use-hashed-tokens.md), [ADR-0024](../adr/0024-e-mail-delivery-with-nodemailer-and-mailpit.md)                                                                                                                                                               |
| **UC4: Reset Password**              | System User   | Opens the link of the e-mail and chooses a new password with its confirmation.                                                                                                                                               | The page reads the token from the fragment and removes it from the address bar. The password policy is checked before the link is used, so a weak password does not spend it. The link is used atomically (single use) and expires after 30 minutes; every refusal answers `400 RESET_TOKEN_INVALID`. A reset ends every session of the user and clears the login wait. No session is opened: the user logs in afterwards (UC1).                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | [ADR-0023](../adr/0023-password-recovery-with-single-use-hashed-tokens.md)                                                                                                                                                                                                                                                                                                    |
| **UC5: Change Password**             | System User   | Opens **Change password** in the account menu of the header and types the current password, the new one and its confirmation.                                                                                                | Requires a session and the current password (`400 CURRENT_PASSWORD_INCORRECT` otherwise, without ending the session). Same password policy as UC4. The current session is kept and every other session of the user is revoked. Failed attempts count in the per-IP login limit.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | [ADR-0043](../adr/0043-secure-session-handling-in-the-api-and-the-spa.md), [ADR-0023](../adr/0023-password-recovery-with-single-use-hashed-tokens.md)                                                                                                                                                                                                                         |

#### Flow Mapping

| User Story | Use Case                         | Primary Actor | Flow Document (SAD)                                                               |
| :--------- | :------------------------------- | :------------ | :-------------------------------------------------------------------------------- |
| **AA01**   | UC1: Log In with a Local Account | System User   | [Local Login](../flows/authentication/local-login.md)                             |
| **AA01**   | UC2: End Sessions                | System User   | [End Sessions](../flows/authentication/end-sessions.md)                           |
| **AA01**   | UC3: Request Password Recovery   | System User   | [Request Password Recovery](../flows/authentication/request-password-recovery.md) |
| **AA01**   | UC4: Reset Password              | System User   | [Reset Password](../flows/authentication/reset-password.md)                       |
| **AA01**   | UC5: Change Password             | System User   | [Change Password](../flows/authentication/change-password.md)                     |

The REST API summary, the business rules and the element catalogue of the feature are in the [Authentication README](../flows/authentication/README.md). The session renewal, the restore after a reload and the route guard of the SPA are in [Session Handling (AA04)](../flows/authentication/session-handling.md).

### AA02: External Identity Provider Integration

A user can sign in with Google or Microsoft (OpenID Connect, Authorization Code with PKCE) besides the local login. The first external login of a verified e-mail creates an active account with the `CUSTOMER` role and opens the session; a returning identity signs in to its account. The provider password never reaches LaPrizza, and an e-mail that already belongs to another account is never linked automatically. The phone number is not asked at login: a customer gives it in My data, with the customer data.

```mermaid
flowchart LR
    User([System User])
    IdP([External Identity Provider])

    subgraph AA02 [AA02: External Identity Provider Integration]
        direction TB
        UC1([UC1: Sign In with an External Provider])
    end

    User --> UC1
    UC1 -->|<< authenticates at >>| IdP
```

#### Use Case Descriptions

| Use Case                                   | Primary Actor | Description                                                                                                 | Main Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | ADRs                                                                                                                                                                                                                                 |
| :----------------------------------------- | :------------ | :---------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **UC1: Sign In with an External Provider** | System User   | Presses "Continue with <provider>", authenticates at the provider and returns to the application signed in. | Only enabled providers are shown. `state`, `nonce` and PKCE in a signed transaction cookie; the ID token is validated by the library; the identity is `(issuer, sub)`. New identity: a verified, unused e-mail creates an active `CUSTOMER` account (if the identity link fails, the account is removed); an e-mail of another account is refused (`ACCOUNT_LINK_REQUIRED`). A never-activated linked account is activated by the login; disabled accounts are refused. Cancelled or failed logins show a translated code and grant nothing. The session is the same as the local one (AA04). | [ADR-0056](../adr/0056-external-authentication-with-openid-connect.md), [ADR-0057](../adr/0057-external-identity-model-and-account-resolution.md), [ADR-0052](../adr/0052-account-activation-method-session-and-oidc-transaction.md) |

#### Flow Mapping

| User Story | Use Case                               | Primary Actor | Flow Document (SAD)                                                                    |
| :--------- | :------------------------------------- | :------------ | :------------------------------------------------------------------------------------- |
| **AA02**   | UC1: Sign In with an External Provider | System User   | [External Authentication](../flows/authentication/external-authentication.md#diagrams) |

### AA03: Internal Role Resolution

Roles are internal to LaPrizza: they are stored with the account and always read by the back end, never taken from the request, the access token, the identity provider or the browser. Every new account receives the role Customer automatically, without an Administrator and without activating the account. After a local or an external login, and on every refresh and protected request, the back end reads the current roles again, so a role change applies without a new login. An account without an active role, or an inactive or disabled one, gets a clear access-denied message and no session; when the roles cannot be read, the request fails closed.

```mermaid
flowchart LR
    BE([Back-End Application])
    SystemUser([System User])

    subgraph AA03 [AA03: Internal Role Resolution]
        direction TB
        UC1([UC1: Assign the Initial Customer Role])
        UC2([UC2: Resolve Roles When Signing In])
        UC3([UC3: Resolve Roles on Every Request])
    end

    BE --> UC1
    SystemUser --> UC2
    SystemUser --> UC3
```

#### Use Case Descriptions

| Use Case                                  | Primary Actor                    | Description                                                                                                                                              | Main Rules                                                                                                                                                                                                                                                                                                                                                                                                                                  | ADRs                                                                                                                                                      |
| :---------------------------------------- | :------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **UC1: Assign the Initial Customer Role** | Back-End Application (automatic) | Every new account gets `CUSTOMER`: an account created by an Administrator (AA06), the first external login (AA02) and the initial account of the seeder. | One rule for every creation path (`withInitialCustomerRole`). `CUSTOMER` does not change the account status nor grant staff, Manager or Administrator permissions: an account created by an Administrator stays inactive until activated (AA07). Roles sent by the identity provider or the client are ignored. The assignment is recorded as the system process `initial-customer-role` (AA06).                                            | [ADR-0003](../adr/0003-authentication-and-authorization.md), [ADR-0051](../adr/0051-administrator-role-role-change-records-and-activation-invitations.md) |
| **UC2: Resolve Roles When Signing In**    | System User                      | Signs in with a local account or an external provider and gets the session with the current roles and permissions.                                       | Local and external logins end in the same `establishSession`: the status is checked first (`ACCOUNT_INACTIVE`, `ACCOUNT_DISABLED`), then the stored roles are read and only the known roles kept. No active role: `403 NO_ACTIVE_ROLE` and no session. Roles that cannot be read: `503 ROLES_UNAVAILABLE`. A returning user is never created again, keeps the stored roles (a removed `CUSTOMER` is not added back) and the account status. | [ADR-0003](../adr/0003-authentication-and-authorization.md), [ADR-0043](../adr/0043-secure-session-handling-in-the-api-and-the-spa.md)                    |
| **UC3: Resolve Roles on Every Request**   | System User                      | Uses the application: every refresh, protected request and `GET /auth/me` works with the roles stored at that moment.                                    | Permissions come from the current roles (AA05), never from the token. Without an active role the session ends on the next refresh. Roles that cannot be read: `503 ROLES_UNAVAILABLE`, nothing granted (fail closed). The Web Application updates its menu from `GET /auth/me`.                                                                                                                                                             | [ADR-0053](../adr/0053-permission-based-authorization-matrix.md)                                                                                          |

#### Flow Mapping

| User Story | Use Case                              | Primary Actor        | Flow Document (SAD)                                                                                                           |
| :--------- | :------------------------------------ | :------------------- | :---------------------------------------------------------------------------------------------------------------------------- |
| **AA03**   | UC1: Assign the Initial Customer Role | Back-End Application | [Role Resolution - New accounts](../flows/authentication/role-resolution.md#new-accounts)                                     |
| **AA03**   | UC2: Resolve Roles When Signing In    | System User          | [Role Resolution - Opening a session](../flows/authentication/role-resolution.md#opening-a-session)                           |
| **AA03**   | UC3: Resolve Roles on Every Request   | System User          | [Role Resolution - Refresh and protected requests](../flows/authentication/role-resolution.md#refresh-and-protected-requests) |

### AA04: Secure Session Handling

A signed-in user keeps working while the session is valid: the session survives a reload or a new tab of the same browser, expires after 7 days or 30 minutes without use, is checked on every protected request and ends everywhere it is shared when the user logs out. Local and external logins create the same kind of session.

```mermaid
flowchart LR
    User([System User])

    subgraph AA04 [AA04: Secure Session Handling]
        direction TB
        UC1([UC1: Keep the Session])
        UC2([UC2: Log Out])
        UC3([UC3: Log Out Everywhere])
    end

    User --> UC1
    User --> UC2
    User --> UC3
```

#### Use Case Descriptions

| Use Case                    | Primary Actor | Description                                                    | Main Rules                                                                                                                                                                                                                                                                                                                | ADRs                                                                                                                                               |
| :-------------------------- | :------------ | :------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------- |
| **UC1: Keep the Session**   | System User   | Works in the application, reloads the page or opens a new tab. | Access token (60 min) only in memory; rotating refresh token in an `HttpOnly`, `Secure`, `SameSite=Strict` cookie restores it after a reload. Every request re-checks the user, the token version and the session (absolute and idle expiry). Refreshes are serialized across tabs (Web Lock). HTTPS outside `localhost`. | [ADR-0012](../adr/0012-implement-refresh-tokens-for-secure-sessions.md), [ADR-0043](../adr/0043-secure-session-handling-in-the-api-and-the-spa.md) |
| **UC2: Log Out**            | System User   | Logs out in one tab.                                           | The session is revoked and the cookie cleared; the other tabs of the same browser end too (`BroadcastChannel`, and the server refuses their token); other browsers keep their own sessions. Cached data is cleared and pages restored from the back/forward cache are reloaded.                                           | [ADR-0043](../adr/0043-secure-session-handling-in-the-api-and-the-spa.md)                                                                          |
| **UC3: Log Out Everywhere** | System User   | Ends every session of the account.                             | `tokenVersion` incremented and all sessions revoked.                                                                                                                                                                                                                                                                      | [ADR-0043](../adr/0043-secure-session-handling-in-the-api-and-the-spa.md)                                                                          |

#### Flow Mapping

| User Story | Use Case                | Primary Actor | Flow Document (SAD)                                                                                                                            |
| :--------- | :---------------------- | :------------ | :--------------------------------------------------------------------------------------------------------------------------------------------- |
| **AA04**   | UC1: Keep the Session   | System User   | [Session Handling - Protected request and renewal, Restoring the session after a reload](../flows/authentication/session-handling.md#diagrams) |
| **AA04**   | UC2: Log Out            | System User   | [Session Handling - Logout and other tabs](../flows/authentication/session-handling.md#logout-and-other-tabs)                                  |
| **AA04**   | UC3: Log Out Everywhere | System User   | [Session Handling - Session invalidation rules](../flows/authentication/session-handling.md#session-invalidation-rules)                        |

### AA05: Authorization Enforcement

The back end checks the permissions of the requester whenever protected information or functionality is requested. Permissions come from a single role → permission matrix (Table 1, least privilege): a user with several roles gets the union of their permissions, and a request without a session is a Guest with only the Guest permissions (the public catalogue and the authentication entry points). An authentication failure answers `401` and a lack of permission answers `403`, and every refused attempt is recorded without passwords or session secrets. The Web Application reads the same permissions from the back end and shows only the sections and actions the user may use (WEB03), but the API still checks every request. A customer reads only their own personal data, through an endpoint that takes the customer from the session.

```mermaid
flowchart LR
    Guest([Guest])
    SystemUser([System User])
    Customer([Customer])

    subgraph AA05 [AA05: Authorization Enforcement]
        direction TB
        UC3([UC3: Consult Guest Permissions])
        UC1([UC1: Access Protected Functionality])
        UC2([UC2: Consult Session Permissions])
        UC4([UC4: Consult Own Customer Data])
        UC5([UC5: Record Unauthorized Attempt])
    end

    Guest --> UC3
    Guest --> UC1
    SystemUser --> UC1
    SystemUser --> UC2
    Customer --> UC4

    UC4 -.->|<< include >>| UC1
    UC5 -.->|<< extend >>| UC1
```

#### Use Case Descriptions

| Use Case                                | Primary Actor      | Description                                                                                                                                | Main Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                             | ADRs                                                                                                                                        |
| :-------------------------------------- | :----------------- | :----------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------ |
| **UC1: Access Protected Functionality** | Guest, System User | Requests a protected page, list, record or action. The back end checks the permission of the route before any business logic runs.         | Routes check permissions, never role names. Roles are read from the database on every request and turned into permissions (union of the roles plus the Guest set), so role changes apply without a new login. No session or an invalid, expired or revoked one answers `401`; a valid session without the permission answers `403 FORBIDDEN`, without naming the permission. Every route is either guarded or a listed public entry point, checked by automated tests. | [ADR-0053](../adr/0053-permission-based-authorization-matrix.md)                                                                            |
| **UC2: Consult Session Permissions**    | System User        | The Web Application asks for the current user, roles and permissions after the session is restored and when the tab becomes visible again. | Any authenticated user, whatever the roles. Read from the database, never from the token. No secrets in the answer, never cached, not rate limited.                                                                                                                                                                                                                                                                                                                    | [ADR-0043](../adr/0043-secure-session-handling-in-the-api-and-the-spa.md), [ADR-0053](../adr/0053-permission-based-authorization-matrix.md) |
| **UC3: Consult Guest Permissions**      | Guest              | The Web Application asks what a user without a session may use, to build the public menu.                                                  | Public, the same for everyone, no user data. The Web Application keeps no copy of the matrix.                                                                                                                                                                                                                                                                                                                                                                          | [ADR-0053](../adr/0053-permission-based-authorization-matrix.md)                                                                            |
| **UC4: Consult Own Customer Data**      | Customer           | Reads their own customer record.                                                                                                           | The customer comes from the session, never from a parameter. The generic `/customers/{id}` needs `customers:read` (Manager), so changing the id answers `403`. An account without a linked customer gets `404`.                                                                                                                                                                                                                                                        | [ADR-0053](../adr/0053-permission-based-authorization-matrix.md)                                                                            |
| **UC5: Record Unauthorized Attempt**    | - (extends UC1)    | Every `401` and `403` is written to the security log.                                                                                      | User and roles (when known), IP, method, path, route, user agent, required permission and reason. Fields named like a secret are dropped and values that look like a token or a password hash are redacted.                                                                                                                                                                                                                                                            | [ADR-0053](../adr/0053-permission-based-authorization-matrix.md)                                                                            |

#### Flow Mapping

| User Story | Use Case                            | Primary Actor      | Flow Document (SAD)                                                                                 |
| :--------- | :---------------------------------- | :----------------- | :-------------------------------------------------------------------------------------------------- |
| **AA05**   | UC1: Access Protected Functionality | Guest, System User | [Access Protected Functionality](../flows/authorization/access-protected-functionality.md)          |
| **AA05**   | UC2: Consult Session Permissions    | System User        | [Consult Session Permissions](../flows/authorization/consult-session-permissions.md)                |
| **AA05**   | UC3: Consult Guest Permissions      | Guest              | [Consult Guest Permissions](../flows/authorization/consult-guest-permissions.md)                    |
| **AA05**   | UC4: Consult Own Customer Data      | Customer           | [Consult Own Customer Data](../flows/authorization/consult-own-customer-data.md)                    |
| **AA05**   | UC5: Record Unauthorized Attempt    | -                  | Shown in [Access Protected Functionality](../flows/authorization/access-protected-functionality.md) |

The permission matrix, the permission of each resource, the business rules and the element catalogue of the feature are in the [Authorization README](../flows/authorization/README.md).

### AA06: Role Assignment and Activation Invitation

The Administrator manages the website accounts: creates them, assigns and removes the roles of Table 1, enables and disables them, consults the history of role changes and issues activation invitations. Administrator is a website role of its own and grants no restaurant management. Except for the automatic Customer of AA03, only an Administrator changes roles, and every assignment and removal is recorded with the responsible user or system process and the time. A new account is inactive and receives a unique, expiring, single-use invitation at its e-mail; adding a role to an active account never requires a new activation. Guest is not assigned: it applies to every request without a session. Website roles are independent of the administration of the infrastructure.

```mermaid
flowchart LR
    Admin([Administrator])
    Mail([E-mail Server])

    subgraph AA06 [AA06: Role Assignment and Activation Invitation]
        direction TB
        UC1([UC1: Create Account and Send Invitation])
        UC2([UC2: Assign or Remove a Role])
        UC3([UC3: Consult Role History])
        UC4([UC4: Issue a Replacement Invitation])
        UC5([UC5: Enable or Disable an Account])
    end

    Admin --> UC1
    Admin --> UC2
    Admin --> UC3
    Admin --> UC4
    Admin --> UC5
    UC1 -->|<< sends >>| Mail
    UC4 -->|<< sends >>| Mail
```

#### Use Case Descriptions

| Use Case                                    | Primary Actor | Description                                                                                                  | Main Rules                                                                                                                                                                                                                                                                                                                                                                                                                     | ADRs                                                                                                                                                                    |
| :------------------------------------------ | :------------ | :----------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **UC1: Create Account and Send Invitation** | Administrator | Creates an account with an e-mail and roles in the Users page; the back end sends the activation invitation. | `users:create` and `roles:assign:<role>` for each role. The account is `inactive`, with `CUSTOMER` plus the chosen roles and no password (set in AA07). Invitation: 256 random bits, only the SHA-256 stored, valid 72 h, link with the token in the URL fragment, never a password in the e-mail. If the record of the initial roles fails, the account is removed (503). If the e-mail fails, the answer says `sent: false`. | [ADR-0051](../adr/0051-administrator-role-role-change-records-and-activation-invitations.md), [ADR-0024](../adr/0024-e-mail-delivery-with-nodemailer-and-mailpit.md)    |
| **UC2: Assign or Remove a Role**            | Administrator | Adds or removes Administrator, Manager, Employee or Customer of an account.                                  | Only an Administrator, and never on their own account (`403 SELF_ROLE_CHANGE`), so the system always keeps an active Administrator. Atomic change; recorded in `Role Changes` with the actor and time. An assignment that cannot be recorded is undone (503); a removal is never undone. A removed role stops working on the next request (AA03). An active account keeps its status.                                          | [ADR-0051](../adr/0051-administrator-role-role-change-records-and-activation-invitations.md), [ADR-0053](../adr/0053-permission-based-authorization-matrix.md)          |
| **UC3: Consult Role History**               | Administrator | Opens the history of role changes of an account.                                                             | Append-only records: role, action, actor (`USER` with the Administrator, or `SYSTEM` with the process: `initial-customer-role`, `external-first-login`, `initial-account-seed`, `migration-aa06`) and time.                                                                                                                                                                                                                    | [ADR-0051](../adr/0051-administrator-role-role-change-records-and-activation-invitations.md)                                                                            |
| **UC4: Issue a Replacement Invitation**     | Administrator | Sends a new invitation to an account that was never activated.                                               | `users:invite`. The previous pending invitation is revoked. Refused for an activated account (`409 ACCOUNT_ALREADY_ACTIVATED`), a disabled one (`409 ACCOUNT_DISABLED`) or one without e-mail (`409 EMAIL_MISSING`).                                                                                                                                                                                                           | [ADR-0051](../adr/0051-administrator-role-role-change-records-and-activation-invitations.md)                                                                            |
| **UC5: Enable or Disable an Account**       | Administrator | Disables an account, or enables it again.                                                                    | `users:manage`, never on their own account. Disabling increments `tokenVersion` and revokes the sessions and the pending invitations. An account never activated cannot be enabled (`409 ACTIVATION_REQUIRED`): only its invitation activates it.                                                                                                                                                                              | [ADR-0051](../adr/0051-administrator-role-role-change-records-and-activation-invitations.md), [ADR-0043](../adr/0043-secure-session-handling-in-the-api-and-the-spa.md) |

#### Flow Mapping

| User Story | Use Case                                | Primary Actor | Flow Document (SAD)                                                                                                                                                                           |
| :--------- | :-------------------------------------- | :------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **AA06**   | UC1: Create Account and Send Invitation | Administrator | [Role Assignment and Activation Invitation - Create an account and send the invitation](../flows/authentication/role-assignment-and-invitations.md#create-an-account-and-send-the-invitation) |
| **AA06**   | UC2: Assign or Remove a Role            | Administrator | [Role Assignment and Activation Invitation - Assign or remove a role](../flows/authentication/role-assignment-and-invitations.md#assign-or-remove-a-role)                                     |
| **AA06**   | UC3: Consult Role History               | Administrator | [Role Assignment and Activation Invitation - Role changes](../flows/authentication/role-assignment-and-invitations.md#role-changes)                                                           |
| **AA06**   | UC4: Issue a Replacement Invitation     | Administrator | [Role Assignment and Activation Invitation - Invitations](../flows/authentication/role-assignment-and-invitations.md#invitations)                                                             |
| **AA06**   | UC5: Enable or Disable an Account       | Administrator | [Role Assignment and Activation Invitation - Account states](../flows/authentication/role-assignment-and-invitations.md#account-states)                                                       |

The endpoints, permissions, error codes and acceptance criteria are in [Role Assignment and Activation Invitation (AA06)](../flows/authentication/role-assignment-and-invitations.md).

### AA07: Secure Account Activation

The activation page lets an invited user complete the activation of an inactive account with the single-use invitation sent by AA06 (`{APP_BASE_URL}/activate#token=...`). The page first checks the link and then shows one of two steps. An account created by an Administrator is a local account: the user chooses its password. An external account is validated by signing in at the identity provider linked to it: since 2026-11-21 the first external login (AA02) creates it active, so this step only concerns older external accounts still waiting for activation, which are activated only if the authenticated identity is the linked one. Activation never opens a session, never changes the roles assigned by AA06 and never grants an optional consent: the user signs in afterwards with the normal login (AA01 or AA02). The page and its endpoints are public, because the account is not active yet; the token of the link is what protects them.

```mermaid
flowchart LR
    User([Invited User])
    IdP([External Identity Provider])

    subgraph AA07 [AA07: Secure Account Activation]
        direction TB
        UC1([UC1: Check Activation Link])
        UC2([UC2: Activate Local Account])
        UC3([UC3: Activate External Account])
    end

    User --> UC1
    User --> UC2
    User --> UC3

    UC2 -.->|<< include >>| UC1
    UC3 -.->|<< include >>| UC1
    UC3 -->|<< authenticates at >>| IdP
```

#### Use Case Descriptions

| Use Case                           | Primary Actor | Description                                                                                                                                                                                                                      | Main Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | ADRs                                                                                                                                                                            |
| :--------------------------------- | :------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **UC1: Check Activation Link**     | Invited User  | Opens the link of the invitation e-mail. The page reads the token from the fragment, removes it from the address bar and asks the back end which step to show, with the masked e-mail of the account and the expiry of the link. | Nothing is used or changed. Unknown, used, replaced or expired links, and accounts that are not waiting for their first activation (active, disabled or activated before), all answer the same `INVITATION_INVALID`, so the answer never tells whether an account exists. Only the hash of the token is looked up. Failed attempts are rate limited per IP.                                                                                                                   | [ADR-0051](../adr/0051-administrator-role-role-change-records-and-activation-invitations.md), [ADR-0052](../adr/0052-account-activation-method-session-and-oidc-transaction.md) |
| **UC2: Activate Local Account**    | Invited User  | Chooses and confirms the password of an account created by an Administrator and activates it.                                                                                                                                    | Same password policy as AA01, checked before the link is used, so a weak password does not spend it. The invitation is used atomically (single use) and the account is activated with a conditional update (only if it is still inactive and was never activated). Only status, activation date, login counters and the password hash change: roles stay as assigned. No session and no cookie: 204, then the normal login. An external account cannot be activated this way. | [ADR-0051](../adr/0051-administrator-role-role-change-records-and-activation-invitations.md), [ADR-0052](../adr/0052-account-activation-method-session-and-oidc-transaction.md) |
| **UC3: Activate External Account** | Invited User  | Presses "Continue with <provider>", signs in at the provider linked to the account and comes back with the account activated.                                                                                                    | The token goes in a form POST, never in a URL. The OIDC transaction cookie keeps the hash of the token and is marked as an activation, so the callback can neither create an account nor open a session. The authenticated identity must have the same issuer and subject as the identity linked to the account; another identity answers `INVITATION_MISMATCH`, leaves the link unused and the account inactive.                                                             | [ADR-0052](../adr/0052-account-activation-method-session-and-oidc-transaction.md)                                                                                               |

#### Flow Mapping

| User Story | Use Case                       | Primary Actor | Flow Document (SAD)                                                                   |
| :--------- | :----------------------------- | :------------ | :------------------------------------------------------------------------------------ |
| **AA07**   | UC1: Check Activation Link     | Invited User  | [Check Activation Link](../flows/account-activation/inspect-activation-link.md)       |
| **AA07**   | UC2: Activate Local Account    | Invited User  | [Activate Local Account](../flows/account-activation/activate-local-account.md)       |
| **AA07**   | UC3: Activate External Account | Invited User  | [Activate External Account](../flows/account-activation/activate-external-account.md) |

The REST API summary, the business rules and the element catalogue of the feature are in the [Account Activation README](../flows/account-activation/README.md).

### WEB10: Viewer Integration and Session Recovery

The 3D Visualization page shows the kitchen of the plan and the pizzas still to start, and keeps telling the user whether what is on screen is current. When the connection, the session or the plan fails, the page says why, blocks the recording of progress and recovers without repeating a pizza. Reading never changes orders, executions or stock.

```plantuml
@startuml
title WEB10 - Use Case View
left to right direction

actor "Guest" as Guest
actor "Employee" as Employee
actor "LaPrizza Manager" as Manager
actor "3D Visualization Module" as Viz3D <<system>>

Manager --|> Employee

rectangle "WEB10: Viewer Integration and Session Recovery" {
    usecase "UC1: Open the Viewer with a Valid Session" as UC1
    usecase "UC2: Follow the Pending Pizzas" as UC2
    usecase "UC3: Recover from a Connection\nor Session Failure" as UC3
    usecase "UC4: Handle an Incompatible Plan" as UC4
    usecase "UC5: Restore the View after a Reload" as UC5
}
rectangle "WEB11: Planning Data and Viewer Timeline Integration" {
    usecase "UC1: Generate a Plan\nfrom the Current Queue" as Generate
}

Guest -- UC1
Employee -- UC1
Employee -- UC2
Employee -- UC4
Employee -- UC5
Manager -- Generate
UC1 -- Viz3D
UC5 -- Viz3D
UC3 ..> UC2 : <<extend>>
UC5 ..> UC1 : <<extend>>
Generate ..> UC4 : <<extend>>
@enduml
```

The Manager can do everything the Employee can in this story. Only the Manager can generate the new plan of UC4.

#### Use Case Descriptions

| Use Case | Primary Actor | Description | Main Rules | ADRs |
| :--- | :--- | :--- | :--- | :--- |
| **UC1: Open the Viewer with a Valid Session** | LaPrizza Manager / Employee / Guest | Opens `/visualization3d`, with or without a plan and a pizza in the address. | A Guest logs in first and returns to the same address. Without `kitchen:read` the page is denied and asks for no data. Leaving the page cancels the pending requests and releases the 3D scene. When the browser takes the 3D view away, the playback is paused and continues at the same instant. | [ADR-0039](../adr/0039-adoption-of-r3f-for-3d-module-integration.md), [ADR-0054](../adr/0054-permission-driven-navigation-in-the-web-application.md) |
| **UC2: Follow the Pending Pizzas** | LaPrizza Manager / Employee | Lists the pizzas still to start, by arrival, with the state of the connection and the time of the last successful read. | Needs `orders:queue:read`. Read every 10 seconds, and not while the tab is hidden. One row per pizza, however many times it is received. | [ADR-0071](../adr/0071-polling-for-the-pending-order-feed.md) |
| **UC3: Recover from a Connection or Session Failure** | LaPrizza Manager / Employee | Keeps the last pizzas with a warning, tries again by itself and shows the current state after the first successful read. | The wait grows from 2 to 60 seconds, and "Resync" reads at once. With old data no progress can be recorded. An expired token is renewed unnoticed; an ended session asks for a login; a lost permission hides the pizzas. | [ADR-0043](../adr/0043-secure-session-handling-in-the-api-and-the-spa.md), [ADR-0071](../adr/0071-polling-for-the-pending-order-feed.md) |
| **UC4: Handle an Incompatible Plan** | LaPrizza Manager / Employee | Shows why the Active plan can no longer be executed, or why a chosen plan cannot be shown, and offers a new plan. | The Active plan is executed only in the active kitchen, with the resource version it was calculated with; the back end makes the same check. An older plan is shown only in its own versions. Who cannot generate plans is told to ask a Manager. | [ADR-0072](../adr/0072-replay-a-plan-in-its-own-versions.md) |
| **UC5: Restore the View after a Reload** | LaPrizza Manager / Employee | Shows the same plan from the same camera position after the page is reloaded. | The plan is in the address and the camera position in the session storage of the tab, with the id of the kitchen and its layout version. All the data is read again. The playback starts from the beginning, in the demonstration mode. Nothing personal and no token is stored. | - |

#### Flow Mapping

| User Story | Use Case | Primary Actor | Flow Document (SAD) |
| :--- | :--- | :--- | :--- |
| **WEB10** | UC1: Open the Viewer with a Valid Session | LaPrizza Manager / Employee / Guest | [Role-Based Navigation](../flows/role-based-navigation/README.md), [Lifecycle of the Viewer](../flows/planning-viewer-integration/README.md#lifecycle-of-the-viewer-web10) |
| **WEB10** | UC2: Follow the Pending Pizzas | LaPrizza Manager / Employee | [Pending Pizzas in the Viewer](../flows/planning-viewer-integration/README.md#pending-pizzas-in-the-viewer-web10) |
| **WEB10** | UC3: Recover from a Connection or Session Failure | LaPrizza Manager / Employee | [Failure and Recovery](../flows/planning-viewer-integration/README.md#failure-and-recovery-web10), [Missing and Old Data](../flows/planning-viewer-integration/README.md#missing-and-old-data-in-the-viewer-web10) |
| **WEB10** | UC4: Handle an Incompatible Plan | LaPrizza Manager / Employee | [Incompatible Plans and Replanning](../flows/planning-viewer-integration/README.md#incompatible-plans-and-replanning-web10) |
| **WEB10** | UC5: Restore the View after a Reload | LaPrizza Manager / Employee | [Restore after a Reload](../flows/planning-viewer-integration/README.md#restore-after-a-reload-web10) |

### WEB11: Planning Data and Viewer Timeline Integration

A Manager generates a preparation plan from the current queue and kitchen, reads its metrics and plays it in the 3D kitchen. The AI service calculates every time and assignment and the back end validates and stores the plan; the Web Application shows the values unchanged and never writes orders, executions or stock.

```mermaid
flowchart LR
    Manager([LaPrizza Manager])
    Employee([Employee])
    AI([AI Scheduling Module])
    Viz3D([3D Visualization Module])

    subgraph WEB11 [WEB11: Planning Data and Viewer Timeline Integration]
        direction TB
        UC1([UC1: Generate a Plan from the Current Queue])
        UC2([UC2: Read the Details and Metrics of a Plan])
        UC3([UC3: Play a Plan in the 3D Kitchen])
        UC4([UC4: Simulate a Special Pizza])
    end

    Manager --> UC1
    Manager --> UC2
    Manager --> UC3
    Manager --> UC4
    Employee --> UC2
    Employee --> UC3

    AI -->|<< calculates >>| UC1
    AI -->|<< calculates >>| UC4
    Viz3D -->|<< animates >>| UC3
    Viz3D -->|<< animates >>| UC4
```

#### Use Case Descriptions

| Use Case | Primary Actor | Description | Main Rules |
| :--- | :--- | :--- | :--- |
| **UC1: Generate a Plan from the Current Queue** | LaPrizza Manager | Shows the waiting orders and the active kitchen, and generates a plan with the chosen method (AI12), its budget and horizon. | The back end reads the data again when it calculates. The plan is only PROPOSED. A repeated request never creates two plans. Orders left out are listed with their reason. |
| **UC2: Read the Details and Metrics of a Plan** | LaPrizza Manager / Employee | Identifiers, versions, method, calculation time, time origin, objective, tables, activities and diagnostics. | Values of the AI result, unchanged. Totals in the priority order of the objective. Offsets become clock times only through the plan origin. |
| **UC3: Play a Plan in the 3D Kitchen** | LaPrizza Manager / Employee | Chooses a plan and plays it in the kitchen it was calculated with. | Shown with the resources, the layout and the assembly line of its own versions; not shown when one of them does not exist, and blocked when the plan is invalid. A warning when the resources, the layout, the rules, the availability or its state changed. Checked every 15 seconds. The Active plan is not executed when the active kitchen or its resources are not the ones it was calculated with: the reason and a way to plan again are shown. Never replaced by the standalone simulation. |
| **UC4: Simulate a Special Pizza** | LaPrizza Manager | Adds one synthetic pizza to the current work and plays the resulting plan. | Always marked as a simulation. Nothing is stored: no order, plan, execution or stock change. |

#### Flow Mapping

| User Story | Use Case | Primary Actor | Flow Document (SAD) |
| :--- | :--- | :--- | :--- |
| **WEB11** | UC1, UC2, UC3 | LaPrizza Manager / Employee | [Planning Data and Viewer Timeline Integration](../flows/planning-viewer-integration/README.md) |
| **WEB11** | UC3, UC4 | LaPrizza Manager / Employee | [Play the Selected AI Plan](../flows/assembly-line-animation/play-ai-plan.md) |

The demonstration is described in the [Demonstration Scenarios](../flows/planning-viewer-integration/demo-scenarios.md).

### VIS01: 3D Module Integration

The 3D viewer is a React Three Fiber component (Three.js) of the SPA, in `frontend/src/features/visualization3d`. It is a lazy-loaded feature of the registry, rendered inside the common layout (header, menu, breadcrumbs) and protected by the same session and permissions as the other pages: `kitchen:read` (Manager and Employee). It is shown on the 3D Visualization page and on the Kitchen Configuration page.

```mermaid
flowchart LR
    Staff([LaPrizza Manager / Employee])
    Viz3D([3D Visualization Module])

    subgraph VIS01 [VIS01: 3D Module Integration]
        direction TB
        UC1([UC1: Open the 3D Viewer])
    end

    Staff --> UC1
    UC1 -->|<< uses >>| Viz3D
```

#### Use Case Descriptions

| Use Case                    | Primary Actor               | Description                                                                                      | Main Rules                                                                                                                                                                                                                                        | ADRs                                                                                                                                                                                                                  |
| :-------------------------- | :-------------------------- | :----------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **UC1: Open the 3D Viewer** | LaPrizza Manager / Employee | Opens the 3D Visualization page (or the Kitchen Configuration page) and sees the active kitchen. | Same navigation, layout, language and session as the rest of the SPA; the route guard and the API both require `kitchen:read`. The viewer fetches the active configuration every time it is mounted and shows an empty state when none is active. | [ADR-0007](<../adr/0007-web-application-(spa)-technology-and-structure.md>), [ADR-0039](../adr/0039-adoption-of-r3f-for-3d-module-integration.md), [ADR-0032](../adr/0032-viewer-reload-mechanism-in-the-frontend.md) |

#### Flow Mapping

| User Story | Use Case                | Primary Actor               | Flow Document (SAD)                                                                                    |
| :--------- | :---------------------- | :-------------------------- | :----------------------------------------------------------------------------------------------------- |
| **VIS01**  | UC1: Open the 3D Viewer | LaPrizza Manager / Employee | [Get Active Kitchen Configuration](../flows/kitchen-configuration/get-active-kitchen-configuration.md) |

### VIS02: Kitchen Layout and Equipment

The viewer draws the kitchen of the active configuration: the floor with its dimensions and texture, every element at its position, rotation (degrees) and scale, and the assembly line at its placement (VIS03). Everything comes from the back end as JSON; no layout is embedded in the SPA.

```mermaid
flowchart LR
    Staff([LaPrizza Manager / Employee])
    Viz3D([3D Visualization Module])

    subgraph VIS02 [VIS02: Kitchen Layout and Equipment]
        direction TB
        UC1([UC1: View the Kitchen Layout])
    end

    Staff --> UC1
    Viz3D -->|<< renders >>| UC1
```

#### Use Case Descriptions

| Use Case                         | Primary Actor               | Description                                         | Main Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | ADRs                                                                                                                                                                                                       |
| :------------------------------- | :-------------------------- | :-------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **UC1: View the Kitchen Layout** | LaPrizza Manager / Employee | Sees the kitchen of the active configuration in 3D. | Dimensions, positions, orientations, scales, materials and model references come from `GET /kitchen-configurations/active`. Elements are drawn procedurally inside the kitchen bounds checked by the back end: the furniture of the optional `model` (work table, fridge, shelves, cabinet, ingredient bins, dough trays) built at its real size, the stone/dome wood-fired oven for `equipment`, and a box for the other elements. Floor and four walls come from the dimensions. | [ADR-0025](../adr/0025-strorage-model-of-kitchen-configurations.md), [ADR-0026](../adr/0026-asset-references-strategy.md), [ADR-0030](../adr/0030-active-configuration-endpoint-and-no-fallback-policy.md) |

Known gaps: `modelReference` is validated and stored but the viewer does not load imported models yet (the `Model` component of `kitchen-scene.jsx` is not used); deep fryer, griddle, grill, dishwasher, exhaust hood and cooking tools have no procedural model of their own and are drawn as boxes of their size and material.

#### Flow Mapping

| User Story | Use Case                     | Primary Actor               | Flow Document (SAD)                                                                                                                                                                                                                                                                                      |
| :--------- | :--------------------------- | :-------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **VIS02**  | UC1: View the Kitchen Layout | LaPrizza Manager / Employee | [View the Kitchen Layout](../flows/kitchen-layout/view-kitchen-layout.md) (configuration read with [Get Active Kitchen Configuration](../flows/kitchen-configuration/get-active-kitchen-configuration.md), format in [JSON Format](../flows/kitchen-configuration/kitchen-configuration-json-format.md)) |

The layout properties, the models of each element and the element catalogue are in the [Kitchen Layout README](../flows/kitchen-layout/README.md).

### VIS03: Automated Pizza Assembly Line Representation

The viewer draws the automated pizza assembly line on one wall of the kitchen: a large counter, a rectangular receiving platform on the left fed by an overhead crust dispenser, a conveyor belt that connects it to the wood-fired oven on the right, and several articulated robotic arms along the line. The line is an assembly line configuration of its own, read from the back end as JSON and placed in the kitchen by the kitchen configuration (`content.assemblyLine`). Its components are procedural models chosen by type; each one is a 3D group named after its element id, with the parts of the dispenser, the belt and the arms that will be animated in Sprint 3 as named groups pivoting at their joints.

```mermaid
flowchart LR
    Staff([LaPrizza Manager / Employee])
    Viz3D([3D Visualization Module])

    subgraph VIS03 [VIS03: Automated Pizza Assembly Line Representation]
        direction TB
        UC1([UC1: View the Automated Assembly Line])
    end

    Staff --> UC1
    Viz3D -->|<< renders >>| UC1
```

#### Use Case Descriptions

| Use Case                                  | Primary Actor               | Description                                                                                           | Main Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | ADRs                                                                                                                                                                                       |
| :---------------------------------------- | :-------------------------- | :---------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **UC1: View the Automated Assembly Line** | LaPrizza Manager / Employee | Sees the assembly line of the active kitchen on its wall and inspects its arrangement from any angle. | The kitchen stores only the line id and its placement; the viewer reads the line with `GET /assembly-line-configurations/{id}` (`kitchen:read`). Arrangement, types, positions (line frame, x left to right, z from the wall), materials and optional model URLs come from the back end. A line that cannot be loaded is reported and never replaced; a line referenced by a kitchen cannot be deleted (409). Components: counter, receiving platform, crust dispenser, conveyor belt, robotic arms, wood-fired oven, ready for the Sprint 3 animations. | [ADR-0042](../adr/0042-assembly-line-referenced-by-kitchen.md), [ADR-0026](../adr/0026-asset-references-strategy.md), [ADR-0039](../adr/0039-adoption-of-r3f-for-3d-module-integration.md) |

Known gap: `modelReference` is validated and stored, but imported models are not drawn yet; every component is procedural, which VIS03 allows.

#### Flow Mapping

| User Story | Use Case                              | Primary Actor               | Flow Document (SAD)                                                              |
| :--------- | :------------------------------------ | :-------------------------- | :------------------------------------------------------------------------------- |
| **VIS03**  | UC1: View the Automated Assembly Line | LaPrizza Manager / Employee | [View the Automated Assembly Line](../flows/assembly-line/view-assembly-line.md) |

The assembly line format, the endpoints, the procedural models and the element catalogue are in the [Assembly Line README](../flows/assembly-line/README.md).

### VIS04: Textures and Materials

Every object of the 3D scene is drawn with its own textured material: the floor, the kitchen elements and each component of the assembly line. The material comes from the back end in the JSON of the configuration: a colour map and at least one of a roughness, bump or normal map, with optional colour, roughness, metalness and repeat; the texture files are referenced by URL. The back end refuses a material without textures, and the viewer loads the textures without degrading the loading time.

```mermaid
flowchart LR
    Staff([LaPrizza Manager / Employee])
    Viz3D([3D Visualization Module])

    subgraph VIS04 [VIS04: Textures and Materials]
        direction TB
        UC1([UC1: View Textured Models])
    end

    Staff --> UC1
    Viz3D -->|<< renders >>| UC1
```

#### Use Case Descriptions

| Use Case                      | Primary Actor               | Description                                                                                   | Main Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | ADRs                                                                                                                                           |
| :---------------------------- | :-------------------------- | :-------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------- |
| **UC1: View Textured Models** | LaPrizza Manager / Employee | Sees every object of the kitchen and of the assembly line with a realistic, distinct texture. | Material in the JSON of each object (`colorMap` plus `roughnessMap`, `bumpMap` or `normalMap`), checked by the back end with the property path of each violation; texture URLs are absolute `http(s)` URLs or root-relative paths. Performance: only referenced maps are loaded, each file once and shared; 1k JPG textures; anisotropy capped at 4; the plain material is shown while textures load and kept if one fails; materials are disposed when objects leave the scene. | [ADR-0026](../adr/0026-asset-references-strategy.md), [ADR-0055](../adr/0055-ui-consistency-and-input-validation-after-the-sprint-2-review.md) |

#### Flow Mapping

| User Story | Use Case                  | Primary Actor               | Flow Document (SAD)                                                                                                                                                                                                             |
| :--------- | :------------------------ | :-------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **VIS04**  | UC1: View Textured Models | LaPrizza Manager / Employee | [View Textured Models](../flows/textures-and-materials/view-textured-models.md), [JSON Format - Textures are mandatory](../flows/kitchen-configuration/kitchen-configuration-json-format.md#textures-are-mandatory-vis04-web04) |

The material format, the textures delivered with the application and the element catalogue are in the [Textures and Materials README](../flows/textures-and-materials/README.md).

### VIS05: Scene Lighting

The 3D viewer lights the kitchen so that every object is visible, realistically rendered and easy to read from any viewpoint. The lighting is client-side only: it lives in the 3D Visualization module embedded in the Web Application and needs no endpoint of its own, since the layout comes from the active kitchen configuration (WEB06 UC3). It has five light sources at fixed positions in world space, derived only from the kitchen dimensions and the assembly line placement: an ambient light, a hemisphere light, a directional light that casts shadows, a spotlight over the kitchen that casts shadows and a spotlight over the assembly line that casts shadows. The viewer is shown on the 3D Visualization page and on the Kitchen Configuration page, which require the `kitchen:read` permission (Manager).

```mermaid
flowchart LR
    Manager([LaPrizza Manager])
    Viz3D([3D Visualization Module])

    subgraph VIS05 [VIS05: Scene Lighting]
        direction TB
        UC1([UC1: View Lit Kitchen Scene])
    end

    Manager --> UC1
    Viz3D -->|<< renders >>| UC1
```

#### Use Case Descriptions

| Use Case                        | Primary Actor               | Description                                                                                                                                                                              | Main Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | ADRs                                                                                                                  |
| :------------------------------ | :-------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------- |
| **UC1: View Lit Kitchen Scene** | LaPrizza Manager / Employee | When the viewer opens, the active kitchen and its assembly line are rendered with the default lighting and shadows. The Manager orbits and zooms freely and the lighting stays the same. | At least an ambient light and a spotlight: the scene has ambient, hemisphere, directional and two spotlights. Base light (ambient 0.35, hemisphere 0.6 with sky and ground colours) plus a directional light and spotlights give depth and contours without overexposure or pitch-black faces; the kitchen spotlight sits above the room centre and covers the whole floor, so the lighting is even throughout the kitchen. Only three lights cast shadows (one 2048 and two 1024 shadow maps), the pixel ratio is capped at 2 and meshes are marked for shadows once, checked every 30 frames. Light positions do not depend on the camera, the shadow frustum is fitted to the room and the orbit controls keep the camera between a minimum and maximum distance and above the floor. Without an active configuration the viewer shows an empty state (WEB06). | [ADR-0039](../adr/0039-adoption-of-r3f-for-3d-module-integration.md), [ADR-0044](../adr/0044-scene-lighting-setup.md) |

#### Flow Mapping

| User Story | Use Case                    | Primary Actor               | Flow Document (SAD)                                                         |
| :--------- | :-------------------------- | :-------------------------- | :-------------------------------------------------------------------------- |
| **VIS05**  | UC1: View Lit Kitchen Scene | LaPrizza Manager / Employee | [View Lit Kitchen Scene](../flows/scene-lighting/view-lit-kitchen-scene.md) |

The light sources, the element catalogue and the notes of the feature are in the [Scene Lighting README](../flows/scene-lighting/README.md).

### VIS06: Interactive Light Controls

The viewer has a lighting panel that lets the user switch each light source on and off and change its colour and intensity, plus the cutoff angle and penumbra of the two spotlights. The panel is built with lil-gui (the build bundled with Three.js), has a title "Lighting", is open by default and sits in the top-right corner of the viewer, with one folder per light source and a Reset button. The light positions stay fixed (VIS05). The settings live only in the browser: they are not stored, call no endpoint and go back to the defaults every time the viewer is mounted. Like the viewer, the panel is shown to every user with the `kitchen:read` permission (Manager).

```mermaid
flowchart LR
    Manager([LaPrizza Manager])
    Viz3D([3D Visualization Module])

    subgraph VIS06 [VIS06: Interactive Light Controls]
        direction TB
        UC1([UC1: Switch a Light On/Off])
        UC2([UC2: Change Light Colour and Intensity])
        UC3([UC3: Adjust Spotlight Cutoff Angle and Penumbra])
        UC4([UC4: Reset Lighting])
    end

    Manager --> UC1
    Manager --> UC2
    Manager --> UC3
    Manager --> UC4

    Viz3D -->|<< re-renders >>| UC1
    Viz3D -->|<< re-renders >>| UC2
    Viz3D -->|<< re-renders >>| UC3
    Viz3D -->|<< re-renders >>| UC4
```

#### Use Case Descriptions

| Use Case                                            | Primary Actor               | Description                                                                                                                           | Main Rules                                                                                                                                                                                                                             | ADRs                                                                                                       |
| :-------------------------------------------------- | :-------------------------- | :------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------- |
| **UC1: Switch a Light On/Off**                      | LaPrizza Manager / Employee | Switches a light source on or off with the "On" checkbox of its folder.                                                               | A light that is off stays in the scene with intensity 0 (no shader recompilation), and the other controls of its folder (colour, intensity and, for spotlights, cutoff angle and penumbra) are disabled until it is switched on again. | [ADR-0045](../adr/0045-lighting-controls-with-lil-gui.md), [ADR-0044](../adr/0044-scene-lighting-setup.md) |
| **UC2: Change Light Colour and Intensity**          | LaPrizza Manager / Employee | Changes the colour of a light with a colour picker (sky and ground colours for the hemisphere light) and its intensity with a slider. | Intensity limits per light, step 0.01: ambient and hemisphere 0 to 2, directional 0 to 3, spotlights 0 to 10. The scene is updated on every change.                                                                                    | [ADR-0045](../adr/0045-lighting-controls-with-lil-gui.md)                                                  |
| **UC3: Adjust Spotlight Cutoff Angle and Penumbra** | LaPrizza Manager / Employee | Changes the cutoff angle and the penumbra of the kitchen spotlight or of the assembly line spotlight.                                 | Only in the two spotlight folders. Cutoff angle 5° to 90° (step 1), converted to radians for Three.js; penumbra 0 to 1 (step 0.01).                                                                                                    | [ADR-0045](../adr/0045-lighting-controls-with-lil-gui.md)                                                  |
| **UC4: Reset Lighting**                             | LaPrizza Manager / Employee | Restores the default lighting with the Reset button.                                                                                  | Every light goes back to `DEFAULT_LIGHTING` (the VIS05 look), every control shows the restored value and the controls are enabled or disabled again according to the on/off state.                                                     | [ADR-0045](../adr/0045-lighting-controls-with-lil-gui.md), [ADR-0044](../adr/0044-scene-lighting-setup.md) |

#### Flow Mapping

| User Story | Use Case                                        | Primary Actor               | Flow Document (SAD)                                                                                          |
| :--------- | :---------------------------------------------- | :-------------------------- | :----------------------------------------------------------------------------------------------------------- |
| **VIS06**  | UC1: Switch a Light On/Off                      | LaPrizza Manager / Employee | [Switch a Light On/Off](../flows/scene-lighting/switch-light-on-off.md)                                      |
| **VIS06**  | UC2: Change Light Colour and Intensity          | LaPrizza Manager / Employee | [Change Light Colour and Intensity](../flows/scene-lighting/change-light-colour-and-intensity.md)            |
| **VIS06**  | UC3: Adjust Spotlight Cutoff Angle and Penumbra | LaPrizza Manager / Employee | [Adjust Spotlight Cutoff Angle and Penumbra](../flows/scene-lighting/adjust-spotlight-angle-and-penumbra.md) |
| **VIS06**  | UC4: Reset Lighting                             | LaPrizza Manager / Employee | [Reset Lighting](../flows/scene-lighting/reset-lighting.md)                                                  |

The light sources, the GUI controls, the element catalogue and the notes of the feature are in the [Scene Lighting README](../flows/scene-lighting/README.md).

### VIS07: Perspective Camera Interaction

The Manager explores the 3D kitchen with a perspective camera and the mouse. The initial target is the centre of the kitchen floor (the origin, since the kitchen is centred on it). Left-click and drag pans parallel to the floor, right-click and drag orbits around the current target and the mouse wheel dollies in and out. A "Reset view" button returns to the initial view. Every limit (distance, angles, pan bounds, `near`/`far`) is derived from the dimensions of the active kitchen configuration, the camera never sees above its own height nor enters the configuration elements, and the movement is smoothed by damping. The interaction is client-side only: it lives in the 3D Visualization module, calls no endpoint and is not stored. Like the viewer, it is available to users with the `kitchen:read` permission (Manager).

```mermaid
flowchart LR
    Manager([LaPrizza Manager])
    Viz3D([3D Visualization Module])

    subgraph VIS07 [VIS07: Perspective Camera Interaction]
        direction TB
        UC1([UC1: Pan the Camera])
        UC2([UC2: Orbit the Camera])
        UC3([UC3: Dolly the Camera])
        UC4([UC4: Reset the View])
    end

    Manager --> UC1
    Manager --> UC2
    Manager --> UC3
    Manager --> UC4

    Viz3D -->|<< re-renders >>| UC1
    Viz3D -->|<< re-renders >>| UC2
    Viz3D -->|<< re-renders >>| UC3
    Viz3D -->|<< re-renders >>| UC4
```

#### Use Case Descriptions

| Use Case                  | Primary Actor    | Description                                                                               | Main Rules                                                                                                                                                                                                                                                  | ADRs                                                                                                                                                                                             |
| :------------------------ | :--------------- | :---------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **UC1: Pan the Camera**   | LaPrizza Manager | Left-click and drag slides the camera and its target parallel to the floor.               | The target stays on the floor (`y = 0`), within the floor plus a margin of 5% of the largest side; the camera moves by the same offset, so there is no jump. The camera cannot enter a configuration element (bounding box plus 0.25 m) nor go under 0.3 m. | [ADR-0050](../adr/0050-perspective-camera-controls-with-limits-derived-from-the-kitchen.md)                                                                                                      |
| **UC2: Orbit the Camera** | LaPrizza Manager | Right-click and drag turns the camera around the current target; no browser context menu. | Polar angle between 6° (never exactly vertical) and `90° − fov / 2` = 65° (the camera never sees above its own height and stays above the floor). Azimuth limited to ±135°: the orbit never makes a full turn.                                              | [ADR-0050](../adr/0050-perspective-camera-controls-with-limits-derived-from-the-kitchen.md)                                                                                                      |
| **UC3: Dolly the Camera** | LaPrizza Manager | The mouse wheel moves the perspective camera towards or away from the target.             | Distance between `max(1, 0.1 × largest side)` and 1.5 × the initial distance (which frames the floor in the 50° field of view). Dolly towards the target, not towards the cursor; `near` and `far` fitted to the kitchen.                                   | [ADR-0050](../adr/0050-perspective-camera-controls-with-limits-derived-from-the-kitchen.md)                                                                                                      |
| **UC4: Reset the View**   | LaPrizza Manager | The "Reset view" button ("Repor vista") returns to the initial position and target.       | Target at the centre of the floor and the initial position (polar angle 55°). The pending inertia is flushed first, so the camera stops exactly there. The same view is used on mount and when the active configuration changes.                            | [ADR-0050](../adr/0050-perspective-camera-controls-with-limits-derived-from-the-kitchen.md), [ADR-0019](../adr/0019-internationalization-of-the-web-application-%28english-and-portuguese%29.md) |

#### Flow Mapping

| User Story | Use Case              | Primary Actor    | Flow Document (SAD)                                             |
| :--------- | :-------------------- | :--------------- | :-------------------------------------------------------------- |
| **VIS07**  | UC1: Pan the Camera   | LaPrizza Manager | [Pan the Camera](../flows/camera-interaction/pan-camera.md)     |
| **VIS07**  | UC2: Orbit the Camera | LaPrizza Manager | [Orbit the Camera](../flows/camera-interaction/orbit-camera.md) |
| **VIS07**  | UC3: Dolly the Camera | LaPrizza Manager | [Dolly the Camera](../flows/camera-interaction/dolly-camera.md) |
| **VIS07**  | UC4: Reset the View   | LaPrizza Manager | [Reset the View](../flows/camera-interaction/reset-view.md)     |

The camera limits, the mouse mapping, the element catalogue and the notes of the feature are in the [Camera Interaction README](../flows/camera-interaction/README.md).

### VIS08: AI-Directed Pizza Assembly-Line Animation

The 3D viewer animates the pizza preparation on the assembly line following the preparation plan selected by the AI (AI07): crusts drop one by one from the dispenser onto the receiving platform, travel along the belt while the robotic arms deposit the selected ingredients, and cook in the oven and slot assigned by the AI, with its start times and durations. Every activity runs at its offset from the common plan origin on its assigned resource, so parallel work stays parallel; the dispatch sequence only breaks ties and FIFO is never imposed. The assembly employees are shown as labels over the crusts and on a timeline linked to the scene, without animated human models. One shared simulation clock drives every animation (tween.js), with a visible speed factor that keeps the current instant and never changes the plan. An optional standalone simulation (local FIFO queue, five seconds of cooking) can be started explicitly and is always identified; a missing or invalid AI plan blocks the viewer with the reason and never falls back to it. The playback runs in the browser and calls no endpoint: the Web Application (WEB10, WEB11) provides the pizzas and the plan through the `KitchenViewer` API. It is shown on `/visualization3d` to users with the `kitchen:read` permission.

```mermaid
flowchart LR
    Manager([LaPrizza Manager])
    WebApp([Web Application])
    Viz3D([3D Visualization Module])

    subgraph VIS08 [VIS08: AI-Directed Pizza Assembly-Line Animation]
        direction TB
        UC1([UC1: Run the Standalone Simulation])
        UC2([UC2: Play the Selected AI Plan])
        UC3([UC3: Watch the Pizza Preparation])
        UC4([UC4: Follow Employees and Oven Slots])
        UC5([UC5: Control the Playback])
    end

    Manager --> UC1
    Manager --> UC3
    Manager --> UC4
    Manager --> UC5
    WebApp -->|<< provides pizzas and plan >>| UC2

    Viz3D -->|<< animates >>| UC1
    Viz3D -->|<< animates >>| UC2
    Viz3D -->|<< animates >>| UC3
    Viz3D -->|<< re-renders >>| UC4
    Viz3D -->|<< re-renders >>| UC5
```

#### Use Case Descriptions

| Use Case                                 | Primary Actor               | Description                                                                                                                                       | Main Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | ADRs                                                                                                                                                       |
| :--------------------------------------- | :-------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **UC1: Run the Standalone Simulation**   | LaPrizza Manager / Employee | "Start simulation" plays a locally built plan and "+ Simulated pizza" adds local pizzas to it.                                                    | FIFO arrival order, 10 s assembly, 5 s cooking, starts at least 2.5 s apart (one dispenser), on the employees and oven slots of the active configuration. Same contract, validation and animations as an AI plan, marked `simulation: true` with the badge "Standalone simulation · FIFO, 5 s baking". A new pizza replans from the current instant, keeping started work. Started only by its button; no order, stock or execution record.                                                                   | [ADR-0062](../adr/0062-plan-driven-playback-with-tween-js-on-a-shared-simulation-clock.md), [ADR-0063](../adr/0063-assembly-line-as-one-queue.md)          |
| **UC2: Play the Selected AI Plan**       | Web Application             | The Web Application sends the pizzas (`upsertPizzas`) and then the selected plan (`loadPlan`), which the viewer validates and plays.              | Planning contract 1.1. Every problem is reported (version, status, units, origin, feasibility, kitchen/resource version, intervals, release, precedence, resources, slots, dispatch sequence, conflicts, 3D mapping); any problem leaves the viewer **Blocked** with the reason, never in standalone mode. A fresh plan starts at its first unfinished activity; a replacement keeps the current instant. When the plan or its kitchen cannot be read on opening, the page shows an error message and does not open the viewer. | [ADR-0062](../adr/0062-plan-driven-playback-with-tween-js-on-a-shared-simulation-clock.md)                                                                 |
| **UC3: Watch the Pizza Preparation**     | LaPrizza Manager / Employee | The crusts fall from the dispenser, queue on the belt, receive their ingredients from the arms and go into their oven slot.                       | Tweens start at the planned instants and follow the shared clock. One crust on the platform at a time; on the belt a crust stops one diameter behind every earlier crust, reaching its stop point at the planned assembly end (passes over only when it could not wait). Each sauce, cheese or topping BOM entry is deposited once by an arm of its role. Transfer to the oven at the planned cooking start; concurrent cooking up to each oven's capacity. **Finished** only when no scheduled work remains. | [ADR-0062](../adr/0062-plan-driven-playback-with-tween-js-on-a-shared-simulation-clock.md), [ADR-0063](../adr/0063-assembly-line-as-one-queue.md)          |
| **UC4: Follow Employees and Oven Slots** | LaPrizza Manager / Employee | Labels show the employee assembling each crust, indicators above the ovens show each slot cooking, and the timeline shows the plan with a cursor. | Labels with the employee id and colour, visible during the planned assembly. One indicator per slot (raw to baked, bar over the AI cooking duration). Timeline: one row per employee and per oven slot, AI bars, same colours, special pizzas outlined, cursor at the simulated time.                                                                                                                                                                                                                         | [ADR-0063](../adr/0063-assembly-line-as-one-queue.md), [ADR-0019](../adr/0019-internationalization-of-the-web-application-%28english-and-portuguese%29.md) |
| **UC5: Control the Playback**            | LaPrizza Manager / Employee | Chooses the speed factor (1×, 2×, 5×, 10×, 20×) and pauses or resumes the playback.                                                               | The factor is always visible. Changing it keeps the current simulated instant and every activity's progress; all activities are scaled the same way. The plan, its units and its values are never changed and no operational event is generated. Pause and resume keep the instant.                                                                                                                                                                                                                           | [ADR-0062](../adr/0062-plan-driven-playback-with-tween-js-on-a-shared-simulation-clock.md)                                                                 |

#### Flow Mapping

| User Story | Use Case                             | Primary Actor               | Flow Document (SAD)                                                                                    |
| :--------- | :----------------------------------- | :-------------------------- | :----------------------------------------------------------------------------------------------------- |
| **VIS08**  | UC1: Run the Standalone Simulation   | LaPrizza Manager / Employee | [Run the Standalone Simulation](../flows/assembly-line-animation/run-standalone-simulation.md)         |
| **VIS08**  | UC2: Play the Selected AI Plan       | Web Application             | [Play the Selected AI Plan](../flows/assembly-line-animation/play-ai-plan.md)                          |
| **VIS08**  | UC3: Watch the Pizza Preparation     | LaPrizza Manager / Employee | [Watch the Pizza Preparation](../flows/assembly-line-animation/watch-pizza-preparation.md)             |
| **VIS08**  | UC4: Follow Employees and Oven Slots | LaPrizza Manager / Employee | [Follow Employees and Oven Slots](../flows/assembly-line-animation/follow-employees-and-oven-slots.md) |
| **VIS08**  | UC5: Control the Playback            | LaPrizza Manager / Employee | [Control the Playback](../flows/assembly-line-animation/control-playback.md)                           |

The playback modes and states, the plan checks, the queue rules, the element catalogue and the notes of the feature are in the [Assembly-Line Animation README](../flows/assembly-line-animation/README.md).

### VIS09: Special Pizza Ingredient Selection

The Manager chooses the size and the ingredients of a special pizza in a panel over the 3D kitchen and creates its request. The request is a simulation that waits in the page: sending it to the AI and following the pizza in the kitchen belong to VIS10.

```plantuml
@startuml
title VIS09 - Use Case View
left to right direction

actor "LaPrizza Manager" as Manager

rectangle "VIS09: Special Pizza Ingredient Selection" {
    usecase "UC1: Choose the Size and Ingredients" as UC1
    usecase "UC2: Start from a Menu Pizza" as UC2
    usecase "UC3: Create the Special Pizza Request" as UC3
}

Manager -- UC1
Manager -- UC3
UC2 ..> UC1 : <<extend>>
UC3 ..> UC1 : <<include>>
@enduml
```

#### Use Case Descriptions

| Use Case | Primary Actor | Description | Main Rules | ADRs |
| :--- | :--- | :--- | :--- | :--- |
| **UC1: Choose the Size and Ingredients** | LaPrizza Manager | One button per ingredient, by component type, a size selector, a summary and the allergens of what is chosen. | Needs `plans:generate`, in the demonstration mode. Only active ingredients that the kitchen can prepare are offered. Exactly one dough, at most one sauce and one cheese, any number of toppings. Nothing done in the panel moves the camera. | [ADR-0075](../adr/0075-special-pizza-panel-as-html-over-the-canvas.md) |
| **UC2: Start from a Menu Pizza** | LaPrizza Manager | Fills the selection with the recipe of a pizza of the menu, which can then be changed. | The size stays if the pizza is offered in it. A recipe that breaks the rules is refused as a whole, with every problem. | - |
| **UC3: Create the Special Pizza Request** | LaPrizza Manager | "Special Order!" creates the request of a valid selection. | Disabled, with the reasons, while the size, the size configuration of an ingredient or a preparation time is missing. Marked as a simulation, in its own group without a delivery marker. The same selection keeps the same identifier. Nothing is sent: no order, stock change or execution. | - |

#### Flow Mapping

| User Story | Use Case | Primary Actor | Flow Document (SAD) |
| :--- | :--- | :--- | :--- |
| **VIS09** | UC1, UC2, UC3 | LaPrizza Manager | [Choose a Special Pizza](../flows/special-pizza-selection/README.md) |

### AI01: Prolog Bill of Materials and Stock Requirements

The AI Scheduling Module calculates the Bill of Materials of the pizzas ordered in an AI scenario: the aggregates and raw materials they need, the stock available, the hypothetical remaining stock and the replenishment needs. The orders are simulated and stored in the scenario, so no ordering workflow is needed. The stock is either the real stock at the time of the calculation (`live`) or the stock stored in the scenario (`scenario`), with the same rules and data format. The back end classifies each aggregate as produced or purchased: the stock of an aggregate is used first, only the missing part of a produced aggregate is expanded into its ingredients, and a purchased aggregate is replenished directly, so nothing is counted twice. Every calculation is a simulation: it never changes the real stock nor the stock of a scenario, and problems in the data are reported instead of an apparently valid result. The initial data and the expected results are in [Demonstration Scenarios](../flows/ai-bill-of-materials/demonstration-scenarios.md).

```mermaid
flowchart LR
    Manager([LaPrizza Manager])
    AI([AI Scheduling Module])

    subgraph AI01 [AI01: Prolog Bill of Materials and Stock Requirements]
        direction TB
        UC1([UC1: Define Product Aggregates])
        UC2([UC2: Calculate Bill of Materials])
        UC3([UC3: Simulate with Scenario Stock])
    end

    Manager --> UC1
    Manager --> UC2
    UC3 -.->|<< extend >>| UC2
    UC2 -->|<< executes >>| AI
```

#### Use Case Descriptions

| Use Case                              | Primary Actor    | Description                                                                                                                                                                                                                 | Main Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | ADRs                                                                                                                                                                                                                                 |
| :------------------------------------ | :--------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **UC1: Define Product Aggregates**    | LaPrizza Manager | Marks a product, when creating or updating it, as an aggregate produced from a list of items with quantities or purchased ready-made.                                                                                       | `POST /products`, `PATCH /products/{id}` with `aggregate` (`products:write`, Manager only). A produced aggregate needs items and a purchased one has none; items exist, are active and are neither pizzas nor other aggregates (one level, no cycles); a pizza or an item of another aggregate cannot be an aggregate. Violations answer 400 with an `AGGREGATE_*` code.                                                                                                                                                                               | [ADR-0040](../adr/0040-product-aggregates-and-stock-first-bom-expansion.md)                                                                                                                                                          |
| **UC2: Calculate Bill of Materials**  | LaPrizza Manager | Asks for the BOM of an AI scenario and gets, per item, the quantity required, the stock available and used, the remaining stock and the shortage, plus the replenishment needs, the aggregates to produce and the warnings. | `POST /bom` on the AI Scheduling Module with `{ scenarioId, stockMode }` and the Manager token, forwarded to `GET /ai-data/snapshot` (`planning:execute`); from the Web Application through AI05 UC1. Fresh snapshot, never cached. Aggregate stock first; only the shortage of a produced aggregate is expanded; simple products counted once. The remaining stock is never negative; shortages give `feasible: false`. Unknown items, invalid quantities and incomplete recipes answer 422 `AI_INVALID_DATA` without quantities. Nothing is written. | [ADR-0040](../adr/0040-product-aggregates-and-stock-first-bom-expansion.md), [ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md), [ADR-0021](../adr/0021-knowledge-base-loaded-per-calculation.md) |
| **UC3: Simulate with Scenario Stock** | LaPrizza Manager | Runs the same calculation with the stock stored in the scenario instead of the real stock, for reproducible demonstrations.                                                                                                 | `stockMode: "scenario"`. A scenario without its own stock answers 400 `SCENARIO_WITHOUT_STOCK` (422 through the AI service); a stock-controlled item missing from the scenario stock is `MISSING_SCENARIO_STOCK`. Scenarios are prepared and reset by the idempotent seed `npm run seed:ai01-demo -- --confirm`; a calculation never changes their stock.                                                                                                                                                                                              | [ADR-0041](../adr/0041-simulated-bom-scenarios-with-selectable-stock-and-a-resettable-demo-seed.md)                                                                                                                                  |

#### Flow Mapping

| User Story | Use Case                          | Primary Actor    | Flow Document (SAD)                                                                                                   |
| :--------- | :-------------------------------- | :--------------- | :-------------------------------------------------------------------------------------------------------------------- |
| **AI01**   | UC1: Define Product Aggregates    | LaPrizza Manager | [Define Product Aggregates](../flows/ai-bill-of-materials/define-product-aggregates.md)                               |
| **AI01**   | UC2: Calculate Bill of Materials  | LaPrizza Manager | [Calculate Bill of Materials](../flows/ai-bill-of-materials/calculate-bill-of-materials.md)                           |
| **AI01**   | UC3: Simulate with Scenario Stock | LaPrizza Manager | [Calculate Bill of Materials](../flows/ai-bill-of-materials/calculate-bill-of-materials.md) (`stockMode: "scenario"`) |

The REST API summary, the calculation rules, the result format and the element catalogue are in the [AI Bill of Materials README](../flows/ai-bill-of-materials/README.md).

### AI02: Prolog Requirements Planning and Supplier Selection

The AI Scheduling Module plans the requirements of a daily consumption forecast over its period: the forecast of sellable products (pizzas with a size, and directly sold products) becomes daily material needs through the pizza BOM; produced aggregates use their stock first and only what is produced is expanded into ingredients; the stock is consumed in date order to give the daily net needs; and each product with needs gets a purchase plan from the confirmed supplier scenario. The supplier is the cheapest one, on a common stock-unit price in EUR, among those that deliver on time; when none does, the earliest delivery covers what is left and is flagged as late. The plan shows the reference date on which the orders are placed, the expected delivery dates, the costs and the needs that stay uncovered. Missing capacity information is flagged, never read as zero or as verified. Every plan is a simulation: it never changes stock nor creates purchase orders. The selection criteria are justified in [ADR-0058](../adr/0058-requirements-planning-with-chronological-net-needs-and-on-time-cheapest-supplier.md).

```mermaid
flowchart LR
    Manager([LaPrizza Manager])
    AI([AI Scheduling Module])

    subgraph AI02 [AI02: Prolog Requirements Planning and Supplier Selection]
        direction TB
        UC1([UC1: Calculate Requirements Planning])
        UC2([UC2: Select Suppliers])
        UC3([UC3: Simulate with Scenario Stock])
    end

    Manager --> UC1
    UC1 -.->|<< include >>| UC2
    UC3 -.->|<< extend >>| UC1
    UC1 -->|<< executes >>| AI
```

#### Use Case Descriptions

| Use Case                                 | Primary Actor        | Description                                                                                                                                                                                                            | Main Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | ADRs                                                                                                                                                                                                                                                                                                                                              |
| :--------------------------------------- | :------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **UC1: Calculate Requirements Planning** | LaPrizza Manager     | Asks for the requirements planning of a forecast and gets the daily needs per product, the aggregates to produce, the purchases by supplier with order and delivery dates and costs, the unmet needs and the warnings. | `POST /requirements` on the AI Scheduling Module with `{ scenarioId, stockMode }` and the Manager token, forwarded to `GET /ai-data/snapshot` (`planning:execute`), which carries the active forecast and supplier scenario; from the Web Application with a chosen forecast version and supplier scenario through WEB07 UC9 (`POST /planning/requirements`, recorded as a planning run). Fresh snapshot, never cached. Forecast lines with a size go through the BOM; lines without a size are direct demand. Produced aggregates use their stock first; stock is consumed in date order. A missing forecast, invalid forecast lines, incomplete recipes or missing stock answer 422 `AI_INVALID_DATA` without quantities. Nothing is written. | [ADR-0058](../adr/0058-requirements-planning-with-chronological-net-needs-and-on-time-cheapest-supplier.md), [ADR-0040](../adr/0040-product-aggregates-and-stock-first-bom-expansion.md), [ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md), [ADR-0021](../adr/0021-knowledge-base-loaded-per-calculation.md) |
| **UC2: Select Suppliers**                | AI Scheduling Module | Chooses, for each product with net needs, the offers of the confirmed supplier scenario that cover them.                                                                                                               | Orders are placed on the reference date (execution date, `plan.referenceDate`); an offer arrives `ceiling(leadTimeDays)` calendar days later and is on time when it arrives by the day of the need. Unit price `priceEur / stockUnits`, cost pro rata. Pass 1: cheapest on-time offer, earliest need first; pass 2: earliest arrival for what is left (`onTime: false`). `supplyLimit` is a total for the plan; without it the capacity is unbounded and flagged `capacityStated: false`. Uncovered quantities are `unmet` (`NO_SUPPLIER_OFFER`, `INSUFFICIENT_SUPPLY`); status `on_time`, `late`, `partial` or `unavailable`; `feasible` only when everything is on time.                                                                      | [ADR-0058](../adr/0058-requirements-planning-with-chronological-net-needs-and-on-time-cheapest-supplier.md)                                                                                                                                                                                                                                       |
| **UC3: Simulate with Scenario Stock**    | LaPrizza Manager     | Runs the same planning with the stock stored in an AI scenario instead of the real stock, for reproducible results.                                                                                                    | `stockMode: "scenario"`. A scenario without its own stock answers 400 `SCENARIO_WITHOUT_STOCK` (422 through the AI service). A calculation never changes the stock of the scenario.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | [ADR-0041](../adr/0041-simulated-bom-scenarios-with-selectable-stock-and-a-resettable-demo-seed.md)                                                                                                                                                                                                                                               |

#### Flow Mapping

| User Story | Use Case                             | Primary Actor        | Flow Document (SAD)                                                                                                                                                                                        |
| :--------- | :----------------------------------- | :------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **AI02**   | UC1: Calculate Requirements Planning | LaPrizza Manager     | [Calculate Requirements Planning](../flows/ai-requirements-planning/calculate-requirements-planning.md), from the Web Application [Execute Forecast (WEB07 UC9)](../flows/ai-planning/execute-forecast.md) |
| **AI02**   | UC2: Select Suppliers                | AI Scheduling Module | [Select Suppliers](../flows/ai-requirements-planning/select-suppliers.md)                                                                                                                                  |
| **AI02**   | UC3: Simulate with Scenario Stock    | LaPrizza Manager     | [Calculate Requirements Planning](../flows/ai-requirements-planning/calculate-requirements-planning.md) (`stockMode: "scenario"`)                                                                          |

The REST API summary, the calculation and supplier selection rules, a worked example, the result format and the element catalogue are in the [AI Requirements Planning README](../flows/ai-requirements-planning/README.md).

### AI05: Artificial Intelligence Service Access

The AI Scheduling Module exposes the Bill of Materials and the Requirements Planning as documented REST endpoints. The Web Application never calls it directly. It calls the back end (`POST /planning/bom`, `POST /planning/requirements`, `GET /planning/runs`), which authenticates the user, checks the permission `planning:execute` (Manager only), builds the planning snapshot (AI06) and calls the Prolog service with its service identity (`X-Api-Key`). A client with a Manager token can also call the Prolog service directly (`POST /bom`, `POST /requirements`). The service then fetches the snapshot with that token, so the back end still decides who may calculate. Requests and results are JSON and use the identifiers of the back end. Every answer is one of four outcomes: a successful calculation, invalid input, missing information, or service unavailable. Calculations are simulations: they never change stock nor register purchase orders, and the only record they leave is the planning run. Representative requests, responses and errors are in [AI Service Interface](../flows/ai-service-access/service-interface.md).

```mermaid
flowchart LR
    Manager([LaPrizza Manager])
    BE([Back-End Application])
    Client([Authorized client - Manager token])
    AI([AI Scheduling Module])

    subgraph AI05 [AI05: Artificial Intelligence Service Access]
        direction TB
        UC1([UC1: Calculate Bill of Materials])
        UC2([UC2: Calculate Requirements Planning])
        UC3([UC3: Consult Planning Results])
        UC4([UC4: Request a Calculation from the AI Service])
    end

    Manager --> UC1
    Manager --> UC2
    Manager --> UC3
    BE -->|<< service key, push >>| UC4
    Client -->|<< bearer token, pull >>| UC4
    UC1 -.->|<< include >>| UC4
    UC2 -.->|<< include >>| UC4
    UC4 -->|<< executes >>| AI
```

#### Use Case Descriptions

| Use Case                                           | Primary Actor                            | Description                                                                                                                                                                                                                           | Main Rules                                                                                                                                                                                                                                                                                                                                                                                                                                        | ADRs                                                                                                                                                                                                                                                     |
| :------------------------------------------------- | :--------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **UC1: Calculate Bill of Materials**               | LaPrizza Manager                         | Chooses an AI scenario and a stock mode in the Execution tab of `/ai` and runs the BOM. The page shows the required, available, used and remaining quantities per item, the shortages, the production of aggregates and the warnings. | Same validation in the page and in the back end (`scenarioId` `^[A-Z0-9-]{1,64}$`, `stockMode` `live` or `scenario`). The back end builds a fresh snapshot and calls `POST /service/bom` with the service key. Shortages are a result, not an error (`feasible: false`). Warnings never block. A successful calculation is saved as a run with `kind: "bom"`.                                                                                     | [ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md), [ADR-0047](../adr/0047-recording-planning-runs-with-their-input-versions.md), [ADR-0049](../adr/0049-synchronous-ai-execution-with-duplicate-submission-guard.md) |
| **UC2: Calculate Requirements Planning**           | LaPrizza Manager                         | Runs the requirements planning of a forecast version with a supplier scenario and consults the quantities, the purchases by supplier and the warnings (WEB07 UC9).                                                                    | Same service access as UC1, through `POST /service/requirements`. Purchases are suggestions only.                                                                                                                                                                                                                                                                                                                                                 | [ADR-0047](../adr/0047-recording-planning-runs-with-their-input-versions.md), [ADR-0049](../adr/0049-synchronous-ai-execution-with-duplicate-submission-guard.md)                                                                                        |
| **UC3: Consult Planning Results**                  | LaPrizza Manager                         | Lists the saved runs and opens one with its full result and the versions of its inputs (WEB07 UC10).                                                                                                                                  | `GET /planning/runs[?kind&forecastId&supplierScenarioId]`, 100 most recent, without `result`; `GET /planning/runs/{id}` with `result`.                                                                                                                                                                                                                                                                                                            | [ADR-0047](../adr/0047-recording-planning-runs-with-their-input-versions.md)                                                                                                                                                                             |
| **UC4: Request a Calculation from the AI Service** | Back-End Application / authorized client | Sends a calculation request to the Prolog service and gets the JSON result or a JSON error.                                                                                                                                           | Push: `X-Api-Key` equal to `AI_SERVICE_KEY` and the snapshot in the body. The routes are closed when no key is configured, and a user token is not a service identity (401 `SERVICE_UNAUTHORIZED`). Pull: the Bearer token is forwarded to the back end, which answers 401/403 to users without `planning:execute`. The service listens only on `127.0.0.1`. Errors are 400 (invalid input), 422 (missing information) and 503/504 (unavailable). | [ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md), [ADR-0018](../adr/0018-secrets-management-strategy.md), [ADR-0021](../adr/0021-knowledge-base-loaded-per-calculation.md)                                          |

#### Flow Mapping

| User Story | Use Case                                       | Primary Actor                            | Flow Document (SAD)                                                                            |
| :--------- | :--------------------------------------------- | :--------------------------------------- | :--------------------------------------------------------------------------------------------- |
| **AI05**   | UC1: Calculate Bill of Materials               | LaPrizza Manager                         | [Calculate Bill of Materials](../flows/ai-service-access/calculate-bom.md)                     |
| **AI05**   | UC2: Calculate Requirements Planning           | LaPrizza Manager                         | [Execute Forecast](../flows/ai-planning/execute-forecast.md) (WEB07 UC9)                       |
| **AI05**   | UC3: Consult Planning Results                  | LaPrizza Manager                         | [Consult Planning Results](../flows/ai-planning/consult-planning-results.md) (WEB07 UC10)      |
| **AI05**   | UC4: Request a Calculation from the AI Service | Back-End Application / authorized client | [Request a Calculation from the AI Service](../flows/ai-service-access/request-calculation.md) |

The REST API summary, the outcomes seen by the page, the access control and the element catalogue are in the [AI Service Access README](../flows/ai-service-access/README.md).

### AI06: Back-End Data and Prolog Knowledge Base

The AI Scheduling Module obtains the business data it needs from the back end, never from the database. There is a single data contract, the planning snapshot of `GET /ai-data/snapshot`, built by the back end from the catalogue and pizza BOM, the stock, the AI scenario (simulated orders and, optionally, its own stock), the forecast and the supplier scenario confirmed in WEB07. Each snapshot records the selected scenario and the origin and version or retrieval time of every input. The snapshot reaches the Prolog service in two ways: in the main path (AI05, used by the Web Application) the back end builds it and sends it in the body of `POST /service/{bom,requirements}` with a service key; in the alternative path the service fetches it itself with the Manager's token when it is called directly on `POST /bom` or `POST /requirements`. In both, the snapshot is validated and loaded as facts for one calculation only, and the facts are removed afterwards. Calculations only read: stock and purchase orders are owned by the back end and are never changed.

```mermaid
flowchart LR
    AI([AI Scheduling Module])
    BE([Back-End Application])
    Manager([LaPrizza Manager])

    subgraph AI06 [AI06: Back-End Data and Prolog Knowledge Base]
        direction TB
        UC1([UC1: Provide Planning Snapshot])
        UC2([UC2: Build Knowledge Base])
        UC3([UC3: Refresh Data per Calculation])
    end

    AI -->|<< pull >>| UC1
    BE -->|<< push, AI05 >>| UC1
    AI --> UC2
    AI --> UC3
    UC3 -.->|<< include >>| UC1
    UC3 -.->|<< include >>| UC2
    Manager -.->|<< initiates via WEB07 / AI05 >>| UC3
```

#### Use Case Descriptions

| Use Case                              | Primary Actor                                             | Description                                                                                                                                                                                                                                                                      | Main Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | ADRs                                                                                                                                                    |
| :------------------------------------ | :-------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **UC1: Provide Planning Snapshot**    | AI Scheduling Module (pull) / Back-End Application (push) | Returns the planning data of the selected AI scenario and stock mode as one JSON document: products, sizes, pizza BOM per size, aggregates with their classification and composition, pizzas and sizes, stock, simulated orders, forecast, supplier scenario, issues and `meta`. | Authorized access only (`planning:execute`, Manager); no customer data. Quantities in abstract stock units. Missing or invalid BOM consumptions and stock rows are reported in `issues`, never defaulted. `meta` records the snapshot id (hash of the content), one retrieval time and the source and version of the catalogue, stock, orders, forecast and supplier scenario; a snapshot with a scenario is a simulation. Unknown scenario 404, scenario stock missing in scenario mode 400. | [ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md), [ADR-0004](../adr/0004-contract-first-rest-api.md)               |
| **UC2: Build Knowledge Base**         | AI Scheduling Module                                      | Validates the snapshot and turns it into Prolog facts with the business identifiers of the back end (products, sizes, BOM, aggregates, stock, orders, forecast, suppliers and offers).                                                                                           | Every problem is collected (missing fields, invalid quantities, duplicates, unknown references, stock of products without stock control, incomplete or nested aggregates, pizzas used as components, purchased aggregates with a composition, invalid forecast or supplier data). With any problem nothing is loaded and the answer is 422 `AI_INVALID_DATA`. Each offer keeps its product, price in EUR, quoted stock units and lead time; a supply limit exists only when given.            | [ADR-0021](../adr/0021-knowledge-base-loaded-per-calculation.md)                                                                                        |
| **UC3: Refresh Data per Calculation** | AI Scheduling Module                                      | Every calculation uses a snapshot obtained for it, loads it, calculates and clears the knowledge base.                                                                                                                                                                           | The snapshot with a scenario is never cached. Loading is serialized (mutex) and done in one transaction, and the facts are always removed at the end, so two calculations never mix versions. If the back end does not answer, the calculation fails (503 or 504) and nothing is calculated with older data.                                                                                                                                                                                  | [ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md), [ADR-0021](../adr/0021-knowledge-base-loaded-per-calculation.md) |

#### Flow Mapping

| User Story | Use Case                          | Primary Actor                               | Flow Document (SAD)                                                                   |
| :--------- | :-------------------------------- | :------------------------------------------ | :------------------------------------------------------------------------------------ |
| **AI06**   | UC1: Provide Planning Snapshot    | AI Scheduling Module / Back-End Application | [Provide Planning Snapshot](../flows/ai-knowledge-base/provide-planning-snapshot.md)  |
| **AI06**   | UC2: Build Knowledge Base         | AI Scheduling Module                        | [Build Knowledge Base](../flows/ai-knowledge-base/build-knowledge-base.md)            |
| **AI06**   | UC3: Refresh Data per Calculation | AI Scheduling Module                        | [Refresh Data per Calculation](../flows/ai-knowledge-base/refresh-per-calculation.md) |

The REST API summary, the snapshot format, the facts of the knowledge base and the element catalogue are in the [AI Knowledge Base README](../flows/ai-knowledge-base/README.md).

### AI07: Prolog Scheduling of Pizza Assembly and Cooking

The AI Scheduling Module schedules the two activities of every pending pizza: assembly by one assembly employee, then cooking in one oven slot. The Manager asks the back end for a plan (`POST /planning/schedule`) with the `baseline` algorithm (acceptance order), the `exhaustive` search, one of the two heuristics of AI12 (`constructive`, `insertion-local-search`) or the better of the two (`best-of-both`). The back end checks `planning:execute`, reads the pending pizza queue (BCK12) and the active kitchen configuration with its resources, availability overrides and versioned timing rules (BCK13), and calls the Prolog service with its service identity (`POST /service/schedule`). Prolog calculates the durations from the rules, decodes the sequence with a fixed best-fit rule and returns the dispatch sequence, the resource assignments, the start and end offsets in seconds, each table's waiting time and readiness gap, both totals and the versions it used. The plan first minimises the total table waiting time and then the total readiness gap. It is a proposal: nothing is saved, and no order, execution or stock changes. The contract is in [Scheduling Contract](../flows/ai-preparation-scheduling/schedule-contract.md).

```mermaid
flowchart LR
    Manager([LaPrizza Manager])
    BE([Back-End Application])
    AI([AI Scheduling Module])

    subgraph AI07 [AI07: Prolog Scheduling of Pizza Assembly and Cooking]
        direction TB
        UC1([UC1: Propose a Preparation Plan])
        UC2([UC2: Request a Schedule from the AI Service])
        UC3([UC3: Compare with the Exhaustive Search])
        UC5([UC5: Compare the Plans of Several Methods])
    end

    Manager --> UC1
    Manager --> UC5
    BE -->|<< service key, push >>| UC2
    UC1 -.->|<< include >>| UC2
    UC3 -.->|<< extend >>| UC1
    UC5 -.->|<< include >>| UC2
    UC2 -->|<< executes >>| AI
```

#### Use Case Descriptions

| Use Case | Primary Actor | Description | Main Rules | ADRs |
| :--- | :--- | :--- | :--- | :--- |
| **UC1: Propose a Preparation Plan** | LaPrizza Manager | Asks for a plan of the pending pizzas and gets, per pizza, the employee, the oven slot and the start and end of assembly and cooking, and, per table, the waiting time and the readiness gap. | `baseline` and `constructive` take no parameters; `insertion-local-search` and `best-of-both` accept a budget of time and evaluations. Only complete orders with every component role resolved are planned; the others are reported as `order_left_out` warnings. Without an active kitchen configuration or pending pizzas: 409. Durations come only from the versioned rules of BCK13. Nothing is saved. | [ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md), [ADR-0053](../adr/0053-permission-based-authorization-matrix.md) |
| **UC2: Request a Schedule from the AI Service** | Back-End Application | Sends the request and the scheduling snapshot to the Prolog service and gets the plan or a JSON error. | `X-Api-Key` equal to `AI_SERVICE_KEY` (401 otherwise). The snapshot must carry its versions; every invalid or missing input is reported together (422 `AI_INVALID_DATA`), never replaced by a default. Every plan is checked independently of the decoder before it is returned. | [ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md), [ADR-0018](../adr/0018-secrets-management-strategy.md) |
| **UC3: Compare with the Exhaustive Search** | LaPrizza Manager | Runs the same plan with `exhaustive`, which evaluates every permutation of the pending pizzas with the same decoder and objective, and compares it with the baseline. | `timeLimitSeconds` from 1 to 300 (10 by default). The result reports the evaluated and theoretical permutations; a timed-out search is never claimed to be the best of all sequences. "Best" means best under the fixed decoder, not the global optimum. | - |
| **UC5: Compare the Plans of Several Methods** | LaPrizza Manager | Chooses from 2 to 5 methods and sees their totals and a Gantt chart with a row per employee and oven slot and a lane per method. | The queue and the kitchen are read once, so every plan uses the same data. Each search takes at most 30 s. Nothing is saved. UC4 is the benchmark of AI10. | [ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md) |

#### Flow Mapping

| User Story | Use Case | Primary Actor | Flow Document (SAD) |
| :--------- | :------- | :------------ | :------------------ |
| **AI07** | UC1: Propose a Preparation Plan | LaPrizza Manager | [Propose a Preparation Plan](../flows/ai-preparation-scheduling/propose-schedule.md) |
| **AI07** | UC2: Request a Schedule from the AI Service | Back-End Application | [Request a Schedule from the AI Service](../flows/ai-preparation-scheduling/request-schedule.md) |
| **AI07** | UC3: Compare with the Exhaustive Search | LaPrizza Manager | [Propose a Preparation Plan](../flows/ai-preparation-scheduling/propose-schedule.md) (`algorithm.name: "exhaustive"`) |
| **AI07**, **AI12** | UC5: Compare the Plans of Several Methods | LaPrizza Manager | [Compare the Plans of Several Methods](../flows/ai-preparation-scheduling/compare-plans.md) |

The REST API summary, the planning model, the algorithms and the element catalogue are in the [AI Preparation Scheduling README](../flows/ai-preparation-scheduling/README.md); the demonstration cases are in [Scheduling Scenarios](../flows/ai-preparation-scheduling/schedule-scenarios.md).

### AI10: Complexity of Exhaustive Oven Sequencing

The development team measures the cost of evaluating every permutation of N distinct pizzas in Prolog, with the same decoder and objective as the scheduler of AI07. A complete run gives the best sequence in that space; a run that reaches its time budget reports what it evaluated and never claims the best. Larger sizes are only estimated. The Project Manager reads the practical limit in the results. The benchmark uses generated instances and reads no operational data.

```mermaid
flowchart LR
    Dev([Developer])
    PM([Project Manager])

    subgraph AI10 [AI10: Complexity of Exhaustive Oven Sequencing]
        direction TB
        UC1([UC1: Run the Complexity Benchmark])
        UC2([UC2: Consult the Results])
    end

    Dev --> UC1
    PM --> UC2
```

#### Use Case Descriptions

| Use Case | Primary Actor | Description | Main Rules | ADRs |
| :--- | :--- | :--- | :--- | :--- |
| **UC1: Run the Complexity Benchmark** | Developer | Evaluates all the permutations of each size N and writes the results table. | Pizzas with the same recipe are distinct. No pruning. After a timeout, larger sizes are only estimated. | [ADR-0068](../adr/0068-streamed-exhaustive-enumeration-with-a-shared-decoder.md) |
| **UC2: Consult the Results** | Project Manager | Reads the times, the best sequences and the practical limit. | Measured, timed out and estimated sizes are separate. "Best" is restricted to the fixed decoder. | [ADR-0068](../adr/0068-streamed-exhaustive-enumeration-with-a-shared-decoder.md) |

#### Flow Mapping

| User Story | Use Case | Primary Actor | Flow Document (SAD) |
| :--------- | :------- | :------------ | :------------------ |
| **AI10** | UC1: Run the Complexity Benchmark | Developer | [Measure the Complexity of Exhaustive Sequencing](../flows/ai-preparation-scheduling/exhaustive-sequencing.md) (UC4 of the preparation scheduling flows) |
| **AI10** | UC2: Consult the Results | Project Manager | [AI10 report](../ai-report/ai10-exhaustive-oven-sequencing.md#4-results) |

### AI12: Comparison of the Scheduling Heuristics

The development team compares the two heuristics with the exhaustive search on small datasets, and measures their time and feasibility on large ones. Both experiments use generated and versioned datasets and read no operational data. Asking for a plan with a heuristic belongs to AI07 and WEB11.

```plantuml
@startuml
!pragma layout smetana
left to right direction
actor "Developer" as dev
actor "Project Manager" as pm
rectangle "AI12: Comparison of the Scheduling Heuristics" {
  usecase "UC1: Compare with the Exhaustive Search" as UC1
  usecase "UC2: Measure the Scalability" as UC2
  usecase "UC3: Consult the Results" as UC3
}
dev --> UC1
dev --> UC2
pm --> UC3
@enduml
```

#### Use Case Descriptions

| Use Case | Primary Actor | Description | Main Rules | ADRs |
| :--- | :--- | :--- | :--- | :--- |
| **UC1: Compare with the Exhaustive Search** | Developer | Runs every method on datasets of 4 to 9 pizzas and writes the differences to the best enumerated sequence. | Same instance, decoder, post-optimization of the readiness gap and objective. Without a complete enumeration nothing is compared. | [ADR-0068](../adr/0068-streamed-exhaustive-enumeration-with-a-shared-decoder.md), [ADR-0077](../adr/0077-readiness-gap-post-optimization-in-every-evaluation.md) |
| **UC2: Measure the Scalability** | Developer | Runs every method on datasets of 20 to 200 pizzas and writes times and feasibility. | The results are separate from the quality comparison. | - |
| **UC3: Consult the Results** | Project Manager | Reads the results, the recommended method and the limitations. | The difference is a gap to best enumerated, not an optimality gap. | - |

#### Flow Mapping

| User Story | Use Case | Primary Actor | Flow Document (SAD) |
| :--------- | :------- | :------------ | :------------------ |
| **AI12** | UC1: Compare with the Exhaustive Search | Developer | [Comparison with the Exhaustive Search](../flows/ai-preparation-scheduling/heuristic-comparison.md) |
| **AI12** | UC2: Measure the Scalability | Developer | [Scalability of the Heuristics](../flows/ai-preparation-scheduling/heuristic-scalability.md) |
| **AI12** | UC3: Consult the Results | Project Manager | [AI12 report](../ai-report/ai12-scheduling-heuristics.md) |

### GDP04: Privacy Policy Presentation

Anyone reads the Privacy Policy in force and its previous versions from the footer of every page, before and after the login. The Manager publishes a new version, in English and Portuguese. A published version never changes: it stays in the history with its number and publication time, and its publisher is recorded. Every other role is refused and the attempt is recorded. The first version is published by the back end when there is none. The requests of the data subjects (GDP05) are not part of this story.

```mermaid
flowchart LR
    Guest([Guest])
    User([System User])
    Manager([LaPrizza Manager])

    subgraph GDP04 [GDP04: Privacy Policy Presentation]
        direction TB
        UC1([UC1: Consult the Privacy Policy])
        UC2([UC2: Consult a Previous Version])
        UC3([UC3: Publish a Version])
    end

    Guest --> UC1
    Guest --> UC2
    User --> UC1
    User --> UC2
    Manager --> UC3
```

#### Use Case Descriptions

| Use Case | Primary Actor | Description | Main Rules | ADRs |
| :--- | :--- | :--- | :--- | :--- |
| **UC1: Consult the Privacy Policy** | Guest / System User | Reads the version in force, with its number and publication date. | Public. Shown in the language of the application. | [ADR-0073](../adr/0073-privacy-policy-as-append-only-versions.md) |
| **UC2: Consult a Previous Version** | Guest / System User | Chooses a version in the history and reads it as it was published. | Public. The page says that it is no longer in force. | [ADR-0073](../adr/0073-privacy-policy-as-append-only-versions.md) |
| **UC3: Publish a Version** | LaPrizza Manager | Publishes the next version, starting from the current text. | Permission `privacy:publish`. Both languages required. Refused when another version was published meanwhile. Recorded in the security log. | [ADR-0073](../adr/0073-privacy-policy-as-append-only-versions.md), [ADR-0053](../adr/0053-permission-based-authorization-matrix.md) |

#### Flow Mapping

| User Story | Use Case | Primary Actor | Flow Document (SAD) |
| :--------- | :------- | :------------ | :------------------ |
| **GDP04** | UC1: Consult the Privacy Policy | Guest / System User | [Consult the Privacy Policy](../flows/privacy-policy/consult-policy.md#uc1---consult-the-privacy-policy) |
| **GDP04** | UC2: Consult a Previous Version | Guest / System User | [Consult a Previous Version](../flows/privacy-policy/consult-policy.md#uc2---consult-a-previous-version) |
| **GDP04** | UC3: Publish a Version | LaPrizza Manager | [Publish a Version](../flows/privacy-policy/publish-version.md) |
