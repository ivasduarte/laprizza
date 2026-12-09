# UC8 - Expose Kitchen Resources, Rules & Availability Constraints to AI (BCK13.5)

| Attribute        | Value                                                                                                                                                                                                                                          |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C4 view          | Dynamic diagram, Level 3 (Component)                                                                                                                                                                                                           |
| SAD view         | Process View, Level 3                                                                                                                                                                                                                          |
| Containers       | Back-end API, Database                                                                                                                                                                                                                         |
| Endpoint         | `GET /ai-data/snapshot?resourceConfigVersion={n}&ruleVersion={n}` (also in scenario mode `GET /ai-data/snapshot?scenarioId={code}&stockMode={live\|scenario}&resourceConfigVersion={n}&ruleVersion={n}`)                                       |
| Allowed roles    | MANAGER, AI Service (`planning:execute`)                                                                                                                                                                                                       |
| Success response | 200 OK (`PlanningSnapshot` including `kitchenConfiguration` and `meta.sources.kitchenConfiguration`)                                                                                                                                           |
| Error handling   | 400 (invalid query parameter), 401/403 (unauthenticated or missing `planning:execute`), 404 (`RESOURCE_CONFIG_VERSION_NOT_FOUND` or `PREPARATION_RULE_VERSION_NOT_FOUND` when a requested version does not exist)                              |
| ADRs             | [ADR-0020](../../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md), [ADR-0021](../../adr/0021-knowledge-base-loaded-per-calculation.md), [ADR-0047](../../adr/0047-recording-planning-runs-with-their-input-versions.md) |

## Description

When building a planning snapshot for the Prolog/AI scheduling service (`GET /ai-data/snapshot`), `AiDataService` reads the active kitchen configuration (`AiDataRepository.getActiveKitchenConfiguration()`) and projects its scheduling data through `toSnapshotKitchenConfiguration(doc, { resourceConfigVersion, ruleVersion })`:

- `resourceConfigVersion`: the immutable version number of the resource and preparation definition setup selected for the calculation — defaults to the latest `resourceConfigVersion` on the kitchen configuration, or selects a historical entry from `resourceConfigHistory` when `?resourceConfigVersion=<n>` is passed;
- `operationalResources`: sorted array of `{ id, type, capacity, availability, elementId? }` (`ASSEMBLY_EMPLOYEE` and `OVEN`; finishing employees are excluded) for the selected `resourceConfigVersion`;
- `preparationDefinitions`: sorted array of `{ id, name, stage, requiredResourceType, resourceIds, componentTypeIds, dependsOn }` for the selected `resourceConfigVersion` (explicit `durationSeconds` values are omitted from the snapshot because durations are derived strictly from the parameterized size rules in `activeRuleVersion`);
- `activeRuleVersion`: the rule version used to compute assembly (AI07) and cooking durations for the current calculation — defaults to the latest version in `preparationRuleVersions`, or selects a specific historical version when `?ruleVersion=<n>` is passed (used to reproduce or inspect saved planning runs);
- `preparationRuleVersions`: complete immutable list of versioned size rules (`pizzaSizeId`, `assemblyRule`, `cookingRule`; dough and component quantities come from product `sizeConfigurations` and BOMs, with `componentCategory` populated on products from `PizzaComponentType`);
- `resourceAvailabilityOverrides`: chronological list of availability changes and blocking intervals (`effectiveAt` or `startAt`/`endAt` with `effectiveCapacity` and `reason`) used by the AI service for replanning;
- `meta.sources.kitchenConfiguration`: records `{ source: "backend", id, name, resourceConfigVersion, ruleVersion, retrievedAt }` for provenance tracking.

The snapshot cache (`ai-data`) is automatically invalidated whenever kitchen configurations or pizza component types are created, updated, activated, removed, or receive an availability change. When no kitchen configuration is active in the database, `kitchenConfiguration` is omitted from the snapshot so backward compatibility with existing catalogue-only snapshots is preserved.

## Diagram

```mermaid
---
title: "UC8 - Expose Kitchen Scheduling Inputs to AI - C4 Dynamic, Level 3 (Component)"
---
sequenceDiagram
    autonumber
    actor ai as AI Scheduling Service / Manager<br/>[System / Person]
    box rgba(120,150,200,0.15) Back-end API [Container: Node.js, Express]
        participant route as Route (Joi & Permissions)<br/>[Component: ai-data.routes.js]
        participant controller as AiDataController<br/>[Component: Controller]
        participant service as AiDataService<br/>[Component: Service]
        participant repo as AiDataRepository<br/>[Component: Repository, MongoDB/mock]
    end
    box rgba(200,160,100,0.15) Database [Container: MongoDB]
        participant db as products, pizzacomponenttypes, sizes, pizzas, stock, kitchenconfigurations<br/>[Collections]
    end

    activate ai
    ai->>route: GET /ai-data/snapshot?resourceConfigVersion?&ruleVersion?
    activate route
    route->>route: requirePermission(PLANNING_EXECUTE) & validateQuery(snapshotQuerySchema)
    route->>controller: getSnapshot(req, res, next, aiDataRepository, query)
    activate controller
    controller->>service: getSnapshot(aiDataRepository, clock, params)
    activate service
    service->>repo: listProducts, listPizzaComponentTypes, listSizes, listPredefinedPizzas, listStock, getActiveKitchenConfiguration
    activate repo
    repo->>db: Query catalogue, component types, stock and active kitchen configuration
    db-->>repo: Documents
    repo-->>service: Snapshot inputs + active kitchenConfiguration
    deactivate repo

    service->>service: toSnapshotKitchenConfiguration(kitchenConfiguration, { resourceConfigVersion, ruleVersion })
    alt Requested resourceConfigVersion or ruleVersion not found
      service-->>controller: AppError(404, "... version not found.", RESOURCE_CONFIG_VERSION_NOT_FOUND / PREPARATION_RULE_VERSION_NOT_FOUND)
      controller-->>ai: 404 Not Found
    else Valid (latest or requested historical versions)
      service-->>controller: Snapshot { meta, products, sizes, bom, stock, kitchenConfiguration?, ... }
      controller-->>ai: 200 OK
    end
    deactivate service
    deactivate controller
    deactivate route
    deactivate ai
```

See the [README](./README.md) for the notation key and the element catalogue.
