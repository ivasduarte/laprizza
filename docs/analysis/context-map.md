# Context Map

This document identifies the bounded contexts of the LaPrizza system and the relationships between them. It is derived from the three domain models: [Domain](./domain.md), [Domain - Artificial Intelligence](./domain-ai.md) and [Domain - 3D Visualization](./domain-vis.md). The class and aggregate dependencies it relies on are in [Dependencies](./dependencies.md).

- [Context Map](#context-map)
  - [Bounded Contexts](#bounded-contexts)
  - [Context Map Diagram](#context-map-diagram)
  - [Relationships](#relationships)
  - [Notation](#notation)
  - [Decisions](#decisions)

## Bounded Contexts

| Bounded Context | Subdomain | Domain Model | Aggregates (roots in bold) | Responsibility |
| :-------------- | :-------- | :----------- | :------------------------- | :------------- |
| **Identity & Access** | Generic | Domain (`Users`) | **User** (Role, ExternalIdentity), **AuthSession**, **PasswordResetToken**, **ActivationInvitation**, **RoleChange** | Accounts, roles, local and external authentication, sessions, activation and password recovery |
| **Customers** | Supporting | Domain (`Customers`) | **Customer** (Address, DietaryRestriction) | Customer profiles, addresses and dietary restrictions |
| **Catalogue & Pizza Configuration** | Core | Domain (`Products`, `Pizza`) | **Product** (Aggregate, AggregateItem), **ProductCategory**, **Allergen**, **PizzaSize**, **PizzaComponentType**, **PredefinedPizza** (PizzaConfiguration, ComponentSizeConfiguration) | Products and their bill of materials, categories, allergens, pizza sizes, components and predefined pizzas |
| **Inventory** | Supporting | Domain (`Stock`) | StockInformation | Stock quantities of the stock-controlled products |
| **Ordering** | Core | Domain (`Orders`) | **Order** (OrderItem) | Quotes and orders of Guests and Customers, with an order-time snapshot of each pizza, and the pizza preparation queue (BCK12) |
| **Kitchen Operations** | Supporting | Domain (`Kitchen`: KitchenResource, PreparationActivity) | **KitchenResource**, PreparationActivity | Kitchen resources and the preparation activities of the order items |
| **Kitchen Layout** | Supporting | Domain - 3D Visualization | **KitchenConfiguration** (KitchenElement, AssemblyLinePlacement), **AssemblyLineConfiguration** (AssemblyLineElement); Dimensions and Material | Physical layout of the kitchen and of the assembly line, with the active configuration shown in 3D |
| **Planning** | Core | Domain - Artificial Intelligence | **AiScenario**, **Forecast**, **SupplierScenario**, **PlanningRun** | Forecasts, supplier scenarios and AI scenarios, the planning snapshot and the record of each planning run |
| **AI Scheduling** | Core | Knowledge base of the AI Scheduling Module ([AI Knowledge Base](../flows/ai-knowledge-base/README.md)) | none (facts loaded per calculation, [ADR-0021](../adr/0021-knowledge-base-loaded-per-calculation.md)) | Bill of materials and requirements planning with supplier selection, calculated over a snapshot |

External systems in the map: **External Identity Provider** (Google, Microsoft) and **Asset Host** (3D models and textures). The Mail Server is infrastructure, with no domain model, so it is not part of the map.

## Context Map Diagram

Each arrow goes from the **upstream** (U) context to the **downstream** (D) one; the label names the relationship and the pattern on each side.

```mermaid
flowchart LR
    idp["<b>External Identity Provider</b><br/>[External System]"]
    assets["<b>Asset Host</b><br/>[External System]"]

    identity["<b>Identity & Access</b><br/>Generic"]
    customers["<b>Customers</b><br/>Supporting"]
    catalogue["<b>Catalogue &<br/>Pizza Configuration</b><br/>Core"]
    inventory["<b>Inventory</b><br/>Supporting"]
    ordering["<b>Ordering</b><br/>Core"]
    kitchenOps["<b>Kitchen Operations</b><br/>Supporting · planned"]
    layout["<b>Kitchen Layout</b><br/>Supporting"]
    planning["<b>Planning</b><br/>Core"]
    aiSched["<b>AI Scheduling</b><br/>Core"]

    idp -->|"U: OHS/PL (OIDC)<br/>D: ACL"| identity
    assets -->|"U: Published URLs<br/>D: Conformist"| layout

    identity -->|"U → D<br/>Conformist"| customers
    identity -->|"U → D<br/>Conformist"| planning

    catalogue -->|"U → D<br/>Conformist"| customers
    catalogue -->|"Customer / Supplier"| inventory
    catalogue -->|"Customer / Supplier"| planning
    catalogue -->|"Customer / Supplier<br/>D: ACL (preserved configuration)"| ordering

    inventory -->|"U → D<br/>Conformist"| planning
    customers -->|"U → D<br/>Conformist"| ordering
    ordering -->|"Customer / Supplier"| kitchenOps

    planning -->|"U: OHS/PL (planning snapshot)<br/>D: Conformist"| aiSched
    aiSched -->|"U: OHS/PL (AI service interface)<br/>D: ACL (AI service client)"| planning

    classDef core fill:#1168bd,stroke:#0b4884,color:#fff
    classDef supporting fill:#85bbf0,stroke:#5d9fd8,color:#000
    classDef generic fill:#dddddd,stroke:#999999,color:#000
    classDef external fill:#999999,stroke:#8a8a8a,color:#fff
    classDef planned stroke-dasharray:5 5

    class catalogue,ordering,planning,aiSched core
    class customers,inventory,kitchenOps,layout supporting
    class identity generic
    class idp,assets external
    class kitchenOps planned
```

Kitchen Layout has no relationship with the other bounded contexts: the 3D domain model references nothing outside its two aggregates.

## Relationships

| Upstream | Downstream | Pattern | Domain model evidence | Justification |
| :------- | :--------- | :------ | :-------------------- | :------------ |
| External Identity Provider | Identity & Access | Open Host Service / Published Language (OIDC) → Anti-Corruption Layer | `User *-- ExternalIdentity` (provider, issuer, subject) | The provider's claims are translated into an `ExternalIdentity` and resolved to a local `User` ([ADR-0056](../adr/0056-external-authentication-with-openid-connect.md), [ADR-0057](../adr/0057-external-identity-model-and-account-resolution.md)); provider concepts never reach the rest of the domain |
| Identity & Access | Customers | Conformist | `Customer 0..1 -- 0..1 User` | Customers only keep the id of the account of a customer; it adopts the user model as is |
| Identity & Access | Planning | Conformist | `PlanningRun -- User` (`requestedBy`) | A planning run only records who requested it |
| Catalogue & Pizza Configuration | Customers | Conformist | `DietaryRestriction -- Allergen` | A dietary restriction may point to an allergen of the catalogue, with no influence on it |
| Catalogue & Pizza Configuration | Inventory | Customer / Supplier | `Product 1 -- 0..1 StockInformation` | Stock exists only for products marked `stockControlled`; the catalogue decides which products have stock |
| Catalogue & Pizza Configuration | Planning | Customer / Supplier | `ForecastEntry -- Product, PizzaSize`; `ScenarioProduct -- Product`; `ScenarioOrder -- Product, PizzaSize`; `ScenarioStock -- Product` | Planning is a customer whose needs changed the supplier: product aggregates and the stock-first BOM were added to the catalogue for planning ([ADR-0040](../adr/0040-product-aggregates-and-stock-first-bom-expansion.md)), and the catalogue exports the products that can be bought (AI Planning UC5) |
| Inventory | Planning | Conformist | `ScenarioStock` mirrors `StockInformation` | The live stock is read into the snapshot as is (`stockMode = live`); the AI scenario keeps its own stock only for simulations |
| Catalogue & Pizza Configuration | Ordering | Customer / Supplier, with an Anti-Corruption Layer on the Ordering side | `OrderItem -- Product`; `OrderItem *-- PizzaConfiguration` (preserved configuration) | Each order keeps an order-time snapshot (recipe, size, components, prices and allergens), so later changes to the catalogue do not change past orders ([BCK12](../flows/customer-orders/submit-order.md)) |
| Customers | Ordering | Conformist | `Customer 0..1 -- 0..* Order` | An order only references the customer who placed it, when there is one (Guests can also order) |
| Ordering | Kitchen Operations | Customer / Supplier | `OrderItem 1 -- 0..* PreparationActivity` | The preparation activities are derived from the items of an order; the kitchen depends on what is ordered |
| Planning | AI Scheduling | Open Host Service / Published Language (planning snapshot) → Conformist | Snapshot built from AiScenario, Forecast, SupplierScenario, catalogue and stock | The snapshot is the only data contract with the AI service ([ADR-0020](../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md)); the AI Scheduling Module validates it and loads it as facts without changing it |
| AI Scheduling | Planning | Open Host Service / Published Language (AI service interface) → Anti-Corruption Layer | `PlanningRun.result` | `POST /service/bom` and `POST /service/requirements` follow the [AI Service Interface](../flows/ai-service-access/service-interface.md); the AI service client of the back end maps its answers to the outcomes of the API, and the result is stored with the versions of its inputs ([ADR-0047](../adr/0047-recording-planning-runs-with-their-input-versions.md)) |
| Asset Host | Kitchen Layout | Conformist | `KitchenElement.modelReference`, `Material` maps | Models and textures are referenced by URL/URI exactly as the host publishes them ([ADR-0026](../adr/0026-asset-references-strategy.md)) |

## Notation

| Pattern | Meaning |
| :------ | :------ |
| Customer / Supplier | The downstream context's needs are part of the upstream's planning; the upstream adapts its model to them |
| Conformist | The downstream adopts the upstream model as is, with no translation and no influence |
| Open Host Service (OHS) | The upstream offers its model through a defined protocol for any client |
| Published Language (PL) | Documented exchange format shared by both sides (OIDC, the planning snapshot, the AI service interface) |
| Anti-Corruption Layer (ACL) | The downstream translates the upstream model into its own, protecting its domain from changes |

## Decisions

- **Products and Pizza form one bounded context.** `Product` references `PizzaComponentType`, and `PredefinedPizza` and `ComponentSizeConfiguration` reference `Product`: the dependency goes both ways, so splitting them would need a Shared Kernel covering most of both models.
- **The `Kitchen` namespace is split into Kitchen Operations and Kitchen Layout.** `KitchenResource` and `PreparationActivity` (preparation scheduling) share no relationship with `KitchenConfiguration` and `AssemblyLineConfiguration` (physical layout and 3D, modelled in their own domain model). They change for different reasons and are used by different features (BCK12 versus WEB06 and VIS02-VIS07).
- **AiScenarios, Forecasts, SupplierScenarios and PlanningRuns form one bounded context (Planning).** They share the same language (versions, scenarios, snapshot, runs) and are modelled together in the AI domain model.
- **AI Scheduling is a separate bounded context.** It runs in its own container with its own model (facts loaded per calculation) and never accesses the database; the snapshot and the service interface are the only contracts between it and Planning.
- **Two directions differ from the [aggregate dependencies graph](./dependencies.md#aggregate-level-dependencies)**, which shows `Products → Stock` and `Order → Kitchen`. In this map Inventory is downstream of the catalogue, because stock exists only for a product, and Kitchen Operations is downstream of Ordering, because the activities are derived from the order items. The graph should be updated to match, or the reason for the current direction documented.
- **Kitchen Operations is planned.** `KitchenResource` and `PreparationActivity` are not implemented yet; today the pizza preparation queue is part of Ordering (BCK12). Its relationship with Ordering comes from the domain model.