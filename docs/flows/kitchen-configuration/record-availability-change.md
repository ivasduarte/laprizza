# UC7 - Record Resource Availability Change (BCK13.4)

| Attribute        | Value                                                                                                                                                                                                                                                                                                                       |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C4 view          | Dynamic diagram, Level 3 (Component)                                                                                                                                                                                                                                                                                        |
| SAD view         | Process View, Level 3                                                                                                                                                                                                                                                                                                       |
| Containers       | Web Application, Back-end API, Database                                                                                                                                                                                                                                                                                     |
| Endpoint         | `POST /kitchen-configurations/{id}/availability-changes`                                                                                                                                                                                                                                                                    |
| Allowed roles    | MANAGER (`kitchen:write`)                                                                                                                                                                                                                                                                                                   |
| Success response | 201 Created (`KitchenConfigurationDto` with the appended immutable override entry)                                                                                                                                                                                                                                          |
| Error handling   | 400 (`Validation error` from Joi or `Invalid Kitchen Configuration Content` when `resourceId` is unknown, `reason` is blank, `effectiveCapacity` is invalid, or `endAt <= startAt`), 401/403 (unauthenticated or role not allowed), 404 (configuration not found), 409 (`AVAILABILITY_UPDATE_CONFLICT` on concurrent write) |
| ADRs             | [ADR-0025](../../adr/0025-strorage-model-of-kitchen-configurations.md), [ADR-0027](../../adr/0027-content-validation-strategy.md), [ADR-0053](../../adr/0053-permission-based-authorization-matrix.md)                                                                                                                      |

## Description

A Manager records an authorized operational resource availability change or blocking interval (such as scheduled oven maintenance, burner calibration, or assembly employee absence) against a kitchen configuration.

The Back-end API validates and persists the request in `KitchenConfigurationService.recordResourceAvailabilityChange`, `KitchenConfigurationDomain`, and `KitchenConfigurationRepository`:

1. **Authorization and payload:** `requirePermission(Permission.KITCHEN_WRITE)` restricts the endpoint to Managers; `validateId` checks the 24-hex ObjectId; Joi (`availabilityChangeSchema`) validates `{ resourceId, available, effectiveCapacity?, reason, effectiveAt?, startAt?, endAt?, correlationId? }`.
2. **Audit record construction:** the service server-assigns a unique `id` (`avail-<uuid>`), defaults `effectiveCapacity` to `0` when `available` is `false` (unless explicitly supplied), stamps `recordedBy` with the authenticated Manager's user ID and `recordedAt` with the current UTC ISO-8601 timestamp, and sanitizes any provided `correlationId`.
3. **Isolated domain validation:** `collectSingleAvailabilityOverrideViolations` validates only the new override entry against `content.operationalResources[]` (ensuring `resourceId` exists, `effectiveCapacity` does not exceed resource capacity, `reason` is non-blank, and either `effectiveAt` or a valid `startAt` + `endAt` interval with `endAt > startAt` is provided), without re-validating unrelated catalogue references so operational overrides are never blocked by catalogue edits.
4. **Atomic persistence, immutability, and cache invalidation:** `appendAvailabilityOverrideAtomic(id, __v, newEntry)` atomically pushes the new entry using optimistic concurrency (`__v`), returning `409` (`AVAILABILITY_UPDATE_CONFLICT`) on concurrent write conflict. Previously persisted records in `resourceAvailabilityOverrides[]` cannot be deleted or mutated (`assertHistoricalAvailabilityOverridesPreserved`), and the `ai-data` snapshot cache is invalidated immediately after persistence.

## Diagram

```mermaid
---
title: "UC7 - Record Resource Availability Change - C4 Dynamic, Level 3 (Component)"
---
sequenceDiagram
    autonumber
    actor manager as Manager<br/>[Person]
    box rgba(150,180,120,0.15) Web Application [Container: React, Vite]
        participant page as KitchenConfigurationPage<br/>[Component: React page]
    end
    box rgba(120,150,200,0.15) Back-end API [Container: Node.js, Express]
        participant route as Route (Joi & Permissions)<br/>[Component: Router and middleware]
        participant controller as KitchenConfigurationController<br/>[Component: Controller]
        participant service as KitchenConfigurationService<br/>[Component: Service]
        participant domain as KitchenConfigurationDomain<br/>[Component: Domain]
        participant repo as KitchenConfigurationRepository<br/>[Component: Repository, MongoDB/mock]
    end

    activate manager
    manager->>page: Records maintenance window or employee absence
    activate page
    page->>route: POST /kitchen-configurations/{id}/availability-changes
    activate route
    route->>route: requirePermission(KITCHEN_WRITE) & validateId
    route->>route: Validate payload (Joi: resourceId, available, effectiveCapacity?, reason, effectiveAt/startAt/endAt)
    alt Unauthorized or invalid Joi payload
      route-->>page: 401 / 403 / 400 Validation error
    else Payload accepted
      route->>controller: recordAvailabilityChange(req, res, next, ...)
      activate controller
      controller->>service: recordResourceAvailabilityChange(id, body, actorId, ...)
      activate service
      service->>repo: findById(id)
      activate repo
      repo-->>service: KitchenConfiguration Entity (or null)
      deactivate repo

      alt Configuration Not Found
        service-->>controller: AppError(404, "Kitchen configuration not found.")
      else Configuration Found
        service->>service: Build override entry (id, effectiveCapacity, recordedBy, recordedAt, correlationId)
        service->>domain: collectSingleAvailabilityOverrideViolations(newEntry, operationalResources)
        activate domain
        domain-->>service: Violations[]
        deactivate domain

        alt Domain rule broken
          service-->>controller: AppError(400, message, violations)
        else Valid
          service->>repo: appendAvailabilityOverrideAtomic(id, __v, newEntry)
          activate repo
          repo-->>service: Updated KitchenConfiguration Entity (or null on conflict)
          deactivate repo
          alt Concurrent write conflict
            service-->>controller: AppError(409, "Concurrent availability update conflict; please retry.", AVAILABILITY_UPDATE_CONFLICT)
          else Persisted
            service->>service: invalidateCache("ai-data") & toKitchenConfigurationDto(updated)
            service-->>controller: KitchenConfiguration DTO
          end
        end
      end
      deactivate service
      controller-->>page: Response (201 Created or Error)
      deactivate controller
    end
    deactivate route
    page-->>manager: Displays updated availability overrides or error
    deactivate page
    deactivate manager
```

See the [README](./README.md) for the notation key and the element catalogue.
