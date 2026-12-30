# AI07 - Scheduling Contract

Versioned contract (`contractVersion: "1.1"`) between the back end and the AI Scheduling Module for the preparation plan. The back end sends `{ request, snapshot }` to `POST /service/schedule` and receives the plan. The same plan is the answer of `POST /api/v2/planning/schedule`, with the warnings of the queue added.

All bodies are JSON. **Times in the plan are integer seconds from `planOrigin`** (`timeUnit: "seconds"`); the timestamps of the snapshot are ISO-8601 with a timezone. Errors always have the form `{ "error": { "status", "code", "message", "details"? } }`. A complete example of request, snapshot and expected result is in `ai-scheduling/fixtures/schedule-example.json`, used by the tests (section 6). The formal definition is [`schedule-contract.schema.json`](./schedule-contract.schema.json) (JSON Schema draft-07); `backend/test/contract/schedule-contract.schema.test.js` validates the example and the queue built by the back end against it.

| Version | Change |
|---|---|
| 1.0 | First version (AI07) |
| 1.1 | AI07/WEB11 — result: `activities[].releaseOffset`; snapshot: `groups[].deliveryType` and `groups[].markerAssignment` (labels the AI service does not use). AI08 (same version, developed in parallel) — snapshot: `pizzas[].status` `IN_PROGRESS`/`COMPLETED` with `execution`, `request.replan`; result: `assembly.state` and `cooking.state` (`planned` \| `in_progress` \| `completed`), `tables[].protectedDeadlineOffset` and `completedPizzas`, blocked work and `comparison` (documented with AI08). AI12 (same version) — `algorithm.name` `constructive`, `insertion-local-search` and `best-of-both`, their `search`, the warning `search_budget_exhausted` and `algorithm.runtimeMs`. Backward compatible: nothing removed or renamed |

## 1. Request

| Field | Type | Rules |
|---|---|---|
| `planOrigin` | ISO-8601 date-time with `Z` or `±hh:mm` | Required. Offset 0 of the plan. The back end uses the time the data was read |
| `algorithm.name` | `"baseline"` \| `"exhaustive"` \| `"constructive"` \| `"insertion-local-search"` \| `"best-of-both"` | Required |
| `algorithm.parameters` | object | `baseline` and `constructive`: `{}` only. `exhaustive`: `{ timeLimitSeconds }`, a number from 1 to 300, default 10. `insertion-local-search` and `best-of-both`: `{ timeLimitSeconds, maxEvaluations }`, the same time limit and an integer from 1 to 1000000, default 20000 |
| `simulation` | boolean | `false` from the back end; `true` in the fixtures. Copied to the result, default `false` |

Back end (`POST /api/v2/planning/schedule`, Manager token) — only the algorithm is sent, the rest is built by the back end:

```json
{ "algorithm": { "name": "exhaustive", "parameters": { "timeLimitSeconds": 30 } } }
```

## 2. Snapshot

```mermaid
classDiagram
    direction LR
    class Snapshot {
        meta : Meta [required]
        kitchenConfiguration : KitchenConfiguration [required]
        queue : Queue [required]
    }
    class Meta {
        snapshotId : string [required]
        retrievedAt : ISO-8601
        simulated : boolean
    }
    class KitchenConfiguration {
        id : string [required]
        resourceConfigVersion : integer [required]
        operationalResources : Resource[] [required]
        resourceAvailabilityOverrides : Override[]
        activeRuleVersion : RuleVersion [required]
    }
    class Resource {
        id : string
        type : ASSEMBLY_EMPLOYEE or OVEN
        capacity : integer, 1 for an employee, slots for an oven
        availability : boolean
    }
    class Override {
        id : string
        resourceId : string
        available : boolean
        effectiveCapacity : integer, optional
        effectiveAt : ISO-8601, or
        startAt and endAt : ISO-8601 blocking interval
    }
    class RuleVersion {
        version : integer [required]
        sizeRules : SizeRule[] [required]
    }
    class SizeRule {
        pizzaSizeId : string
        assemblyRule : 5 integer fields
        cookingRule : 3 integer fields
    }
    class Queue {
        groups : Group[] [required]
        pizzas : Pizza[] [required]
    }
    class Group {
        id : string, order group id
        orderId : string
        deliveryType : TABLE or NON_TABLE
        deliveryMarker : string or null
        markerAssignment : MarkerAssignment or null
        confirmedAt : ISO-8601
    }
    class MarkerAssignment {
        code : string
        assignedAt : ISO-8601
        releasedAt : ISO-8601 or null
    }
    class Pizza {
        id : string, work item id
        groupId : string
        acceptanceSeq : integer >= 0, unique
        releaseAt : ISO-8601
        status : QUEUED, IN_PROGRESS or COMPLETED
        execution : Execution, when started
        sizeId : string
        components : Component[]
    }
    class Execution {
        assembly : AssemblyExecution [required]
        cooking : CookingExecution or null
    }
    class AssemblyExecution {
        employeeId : string
        startedAt : ISO-8601
        endedAt : ISO-8601 or null
    }
    class CookingExecution {
        ovenId : string
        slot : integer >= 1
        startedAt : ISO-8601
        endedAt : ISO-8601 or null
    }
    class Component {
        id : string
        role : DOUGH, SAUCE, CHEESE, TOPPING
        stockUnits : integer
    }
    Snapshot *-- Meta
    Snapshot *-- KitchenConfiguration
    Snapshot *-- Queue
    KitchenConfiguration *-- "1..*" Resource
    KitchenConfiguration *-- "0..*" Override
    KitchenConfiguration *-- RuleVersion
    RuleVersion *-- "1..*" SizeRule
    Queue *-- "1..*" Group
    Queue *-- "1..*" Pizza
    Group *-- "0..1" MarkerAssignment
    Pizza *-- "1..*" Component
    Pizza *-- "0..1" Execution
    Execution *-- AssemblyExecution
    Execution *-- "0..1" CookingExecution
```

- `kitchenConfiguration` is the BCK13 projection of the active configuration (`toSnapshotKitchenConfiguration`), the same as in `GET /ai-data/snapshot` ([BCK13 UC8](../kitchen-configuration/expose-kitchen-inputs-to-ai.md)). Resources of other types are ignored.
- `assemblyRule` = `{ doughBaseSeconds, doughPerUnitSeconds, sauceBaseSeconds, saucePerDoughUnitSeconds, perToppingOrCheeseEntrySeconds }`; `cookingRule` = `{ baseDurationSeconds, perDoughUnitSeconds, perToppingEntrySeconds }`, where `baseDurationSeconds` is the time of one dough unit and `perDoughUnitSeconds` counts the dough units above one. Every field is a non-negative integer.
- `role` is resolved by the back end from the system key of the component type; `null` (a custom type) is rejected, but the back end leaves such orders out before calling.
- `stockUnits` of the `DOUGH` component is the number of dough units of the pizza size; the other quantities are not used.
- `releaseAt` is the time the pizza was enqueued (`enqueuedAt`), `confirmedAt` the client submission recorded with the order.
- `deliveryType` and `markerAssignment` come from the order (BCK12): the marker stays assigned while `releasedAt` is `null` and is released only when the whole order is complete (BCK18). `null` for a non-table order. They are labels for the consumers of the plan (WEB11, viewer): the AI service never uses them, so they never change the schedule (`marker_assignment_is_not_planning_data`).

### 2.1 Execution of a started pizza

`execution` is required when `status` is `IN_PROGRESS` or `COMPLETED` (422 `missing_execution` otherwise). Its real resource and times are fixed work: the plan never moves or restarts them.

| `execution` | Meaning for the plan |
|---|---|
| `assembly.endedAt: null`, `cooking: null` | Assembly in progress: fixed employee and start, cooking planned |
| `assembly.endedAt` set, `cooking: null` | Assembly done, cooking planned |
| `cooking` set | Nothing left to plan for this pizza |

- An activity in progress ends at the later of `startedAt` + calculated duration and the plan origin. When the duration has already passed, the warning `activity_overrun` reports `overrunSeconds`.
- A start before `planOrigin` gives a negative offset, rounded down to the second.
- Real activities on the same resource may overlap. They stay as they are; planned work never overlaps any of them. Three cases:
  - Employee: only pizzas started before the back end kept one open assembly per employee (ADR-0067).
  - Oven slot: one cooking ends and the next one starts in the same second, because real times are rounded outwards to whole seconds.
  - Either one: a correction of a completed pizza (BCK18, [ADR-0072](../../adr/0072-corrections-appended-to-the-corrected-execution.md)).
- A pizza whose cooking has ended is never planned again, although it stays `IN_PROGRESS` until it is completed (BCK18).
- The slot of a cooking is not compared with the capacity of the oven, because the kitchen may have changed since. An open cooking in a slot that is not usable now gives the warning `fixed_on_unavailable_resource`, as an open activity on an unavailable resource does.
- The back end builds it with `createListExecutions` (`src/application/preparation-execution/execution-port.js`) from the stored executions: the start of the assembly (BCK16), its end and the cooking (BCK17). The users, the departures, the reason and the differences from the plan are never sent.

```json
{
  "status": "IN_PROGRESS",
  "execution": {
    "assembly": { "employeeId": "emp-2", "startedAt": "2026-12-10T10:09:22.600Z", "endedAt": null },
    "cooking": null
  }
}
```

## 3. Result

```json
200 OK
{
  "status": "ok",
  "contractVersion": "1.1",
  "simulation": false,
  "timeUnit": "seconds",
  "planOrigin": "2026-12-10T10:00:00+00:00",
  "versions": { "snapshotId": "snap-0001", "kitchenConfigurationId": "kc-demo", "resourceConfigVersion": 3, "ruleVersion": 2 },
  "algorithm": { "name": "baseline", "parameters": {}, "restriction": "decoder best-fit, sequence = acceptanceSeq" },
  "dispatchSequence": ["ord-0000-0-0", "ord-0000-1-0", "ord-0001-0-0", "ord-0001-1-0", "ord-0002-0-0"],
  "activities": [
    { "pizzaId": "ord-0000-1-0", "groupId": "grp-t00", "releaseOffset": -120,
      "assembly": { "employeeId": "emp-1", "startOffset": -115, "endOffset": -60, "duration": 55, "state": "completed" },
      "cooking": { "ovenId": "oven-1", "slot": 1, "startOffset": -60, "endOffset": 20, "duration": 80, "dependsOn": "assembly",
                   "state": "in_progress" } },
    { "pizzaId": "ord-0001-0-0", "groupId": "grp-t01", "releaseOffset": 0,
      "assembly": { "employeeId": "emp-1", "startOffset": 0, "endOffset": 55, "duration": 55, "state": "planned" },
      "cooking": { "ovenId": "oven-1", "slot": 1, "startOffset": 73, "endOffset": 153, "duration": 80, "dependsOn": "assembly",
                   "state": "planned" } },
    "..."
  ],
  "tables": [
    { "groupId": "grp-t00", "deliveryMarker": "M03", "confirmedOffset": -120, "firstReadyOffset": -14, "lastReadyOffset": 20,
      "waitingSeconds": 140, "readinessGapSeconds": 34, "protectedDeadlineOffset": null, "completedPizzas": 1 },
    { "groupId": "grp-t01", "deliveryMarker": "M07", "confirmedOffset": 0, "firstReadyOffset": 153, "lastReadyOffset": 153,
      "waitingSeconds": 153, "readinessGapSeconds": 0, "protectedDeadlineOffset": null, "completedPizzas": 0 },
    { "groupId": "grp-t02", "deliveryMarker": "M12", "confirmedOffset": 10, "firstReadyOffset": 156, "lastReadyOffset": 156,
      "waitingSeconds": 146, "readinessGapSeconds": 0, "protectedDeadlineOffset": null, "completedPizzas": 0 }
  ],
  "objective": { "totalWaitingSeconds": 439, "totalReadinessGapSeconds": 34, "planFinishSeconds": 156,
                 "priority": ["totalWaitingSeconds", "totalReadinessGapSeconds"] },
  "diagnostics": { "feasible": true, "errors": [], "warnings": [] }
}
```

| Field | Meaning |
|---|---|
| `versions` | The inputs used: `snapshotId`, `kitchenConfigurationId`, `resourceConfigVersion`, `ruleVersion` (all required in the snapshot) |
| `algorithm` | `name`, effective `parameters` (defaults applied), `restriction` and `runtimeMs`, the measured time of the algorithm alone in whole milliseconds (0 means less than half a millisecond; the shared example leaves it out because it changes in every run). For `exhaustive`, also `search { status: "complete" \| "timed_out", theoreticalPermutations, evaluated, bestOfAllPermutations }`. For `constructive`, `search { status: "complete", evaluated: 1 }`; for `insertion-local-search`, `search { status: "local_optimum" \| "budget_exhausted", evaluated, improvements }`; for `best-of-both`, `search { status: "complete" \| "budget_exhausted", evaluated, improvements, winner, tie, candidates[] }` ([fields](./best-of-both.md#search-report)). The three add `protectionFallback: true` when the stable sequence replaced one that delayed an accepted order |
| `dispatchSequence` | Order in which the pizzas get an employee and an oven slot |
| `activities[]` | Per pizza: `releaseOffset`, assembly (`employeeId`, start, end, duration) and cooking (`ovenId`, `slot` from 1, start, end, duration, `dependsOn: "assembly"`) |
| `releaseOffset` | Release of the pizza: `releaseAt` − `planOrigin`, rounded up. For a pizza whose assembly is still planned it is `0` when released before the origin, and assembly never starts earlier. Started work (AI08, assembly `in_progress` or `completed`) keeps its real offset, which may be negative like `confirmedOffset`. The absolute `releaseAt` stays in the snapshot, so a consumer converts offsets without recalculating them |
| `tables[]` | Per order group: `confirmedOffset` (may be negative), first and last ready offsets, `waitingSeconds` = last ready − confirmation, `readinessGapSeconds` = last − first ready |
| `objective` | `totalWaitingSeconds`, `totalReadinessGapSeconds`, `planFinishSeconds` (last cooking end) and the priority of the two totals |
| `diagnostics` | `feasible: true` (a plan is only returned after `check_schedule/3`), `errors: []`, `warnings[]` |

Exhaustive search, complete:

```json
"algorithm": { "name": "exhaustive", "parameters": { "timeLimitSeconds": 10 },
  "restriction": "every permutation decoded with the shared best-fit decoder; best under that decoder, not the global optimum",
  "search": { "status": "complete", "theoreticalPermutations": 6, "evaluated": 6, "bestOfAllPermutations": true } }
```

### Warnings

| `code` | Added by | Other fields | Meaning |
|---|---|---|---|
| `available_from` | AI service | `resourceId`, `seconds` | The resource becomes available after the origin |
| `capacity_reduced` | AI service | `resourceId`, `slots` | An override lowered the slots of an oven |
| `unavailable` | AI service | `resourceId` | The resource is left out of the plan |
| `unavailable_during` | AI service (AI08) | `resourceId`, `periods[]` (`startOffset`, `endOffset` or `null`) | The resource is only used outside those periods |
| `activity_overrun` | AI service | `pizzaId`, `activity`, `overrunSeconds` | An open activity has already taken longer than calculated (section 2.1) |
| `fixed_on_unavailable_resource` | AI service | `pizzaId`, `resourceId` | An open activity uses a resource or slot that is not available now (section 2.1) |
| `exhaustive_timed_out` | AI service | `evaluated`, `theoreticalPermutations` | The search stopped at the time limit; the plan is the best sequence evaluated, not the best of all |
| `search_budget_exhausted` | AI service (AI12) | `evaluated` | `insertion-local-search`, or the insertion of `best-of-both`, used its whole budget; the plan is the best sequence found, not a local optimum |
| `queue_truncated` | Back end | `maxOrders` | More than 200 orders were pending; the oldest were planned |
| `order_left_out` | Back end | `groupId`, `orderId`, `deliveryMarker`, `pizzaIds`, `reason` (`work_already_started` \| `component_without_preparation_role` \| `size_without_preparation_rule`), `componentTypes` (second reason), `sizes` with `id` and `name` (third reason) | The order was not planned |

## 4. Errors

### 4.1 AI Scheduling Module (`POST /service/schedule`)

```json
400 Bad Request
{ "error": { "status": 400, "code": "VALIDATION_ERROR", "message": "Validation failed.",
  "details": [ { "field": "request.algorithm.parameters.timeLimitSeconds", "type": "number.range",
                 "message": "\"request.algorithm.parameters.timeLimitSeconds\" must be a number between 1 and 300" } ] } }
```

```json
422 Unprocessable Entity
{ "error": { "status": 422, "code": "AI_INVALID_DATA",
  "message": "The data needed for the calculation is invalid or incomplete.",
  "details": { "kind": "snapshot", "problems": [
    { "code": "pizza_timing", "arguments": [ "ord-0001-0-0", { "code": "missing_size_rule", "arguments": ["size-xl"] } ] } ] } } }
```

| Status and code | When |
|---|---|
| 401 `SERVICE_UNAUTHORIZED` | No key configured, missing or wrong `X-Api-Key`, a user token |
| 400 `VALIDATION_ERROR` | Body not an object; `request` or `snapshot` missing or not an object; algorithm missing, unknown (`any.only`), parameters that are not an object (`object.base`), unexpected parameters (`object.unknown`), time limit outside 1..300 or evaluations outside 1..1000000 (`number.range`) |
| 422 `AI_INVALID_DATA`, `kind: "snapshot"` | For example `missing_field(Path)`, `invalid_plan_origin`, `not_a_list`, `invalid_override(Id, Field)`, `invalid_time(group(Id), confirmedAt)`, `invalid_acceptance_seq(Id)`, `duplicate_acceptance_seq(Seq, Ids)`, `pizza_timing(Id, missing_size_rule(Size) \| invalid_timing_rule(Fields) \| invalid_recipe(Problems))`, where a recipe problem is `component_without_known_role(Ids)`, `dough_entries(N)` or `invalid_dough_units(U)` |
| 422 `AI_INVALID_DATA`, `kind: "instance"` | `validate_instance/1`: `no_employees` / `no_ovens` (none available, for example every resource left out by the overrides), `no_pizzas`, `empty_group(G)`, `unknown_group(P, G)`, `duplicate_ids(Kind, Ids)`, `release_before_confirmation(P, Release, Conf)`, `invalid_value(What, Field, Value)` (for example an oven with invalid `slots`) |
| 422 `AI_SEARCH_BUDGET_EXHAUSTED` | The exhaustive search evaluated no sequence within `timeLimitSeconds`; `details { timeLimitSeconds }` |
| 405 `METHOD_NOT_ALLOWED`, 404 `NOT_FOUND` | Not `POST`, unknown path |
| 500 `INTERNAL_ERROR` | Unexpected error, including a schedule rejected by `check_schedule/3` |

### 4.2 Back end (`POST /api/v2/planning/schedule`)

| Status and code | When |
|---|---|
| 401 / 403 `FORBIDDEN` | No session, or no `planning:execute` |
| 400 `VALIDATION_ERROR`, 400 `MALFORMED_JSON` | Invalid body (Joi, every problem), invalid JSON |
| 409 `KITCHEN_CONFIGURATION_NOT_ACTIVE` | No active kitchen configuration |
| 409 `NO_PENDING_PIZZAS` | No `QUEUED` pizza |
| 409 `NO_PLANNABLE_PIZZAS` | Every pending order was left out; `details { leftOut[], warnings[] }` |
| 422 (same code and details) | The 422 of the AI service |
| 503 `AI_SERVICE_UNAVAILABLE` | `details.reason`: `not_configured`, `connection_failed`, `invalid_ai_response`, `service_auth_failed`, `ai_service_error` (a 400 or 500 of the AI service); `Retry-After: 5` |
| 504 `AI_SERVICE_TIMEOUT` | No answer within `timeoutFor` |

## 5. Where each rule is checked

| Rule | Back end | AI Scheduling Module |
|---|---|---|
| Algorithm and parameters | `scheduleAlgorithmSchema` | `algorithm_request/3`, `algorithm_parameters/3` |
| Complete orders only, roles resolved, sizes with a timing rule | `splitPlannable` | `recipe_from_components/2` (rejects `null`) |
| Versions present | `toSnapshotKitchenConfiguration` | `versions_problems/4` |
| Times, durations, availability | - | `instance_from_request/3` |
| Feasibility of the schedule | - | `check_schedule/3` |

## 6. Shared example

`ai-scheduling/fixtures/schedule-example.json` is the one versioned example of the contract, shared by the AI tests, this document and the back-end documentation. All identifiers are synthetic. It covers:

| WEB11 item | In the example |
|---|---|
| Order and group identifiers, delivery markers and their assignment state | `queue.groups[]`: `id`, `orderId`, `deliveryType`, `deliveryMarker`, `markerAssignment` (assigned, not released) |
| Fixed execution data | Order `grp-t00`: `ord-0000-0-0` is ready (`COMPLETED`) and `ord-0000-1-0` is in the oven (`IN_PROGRESS`), with their `execution`; in the result, negative offsets and `state` `completed` / `in_progress` |
| Submission and release times | `groups[].confirmedAt`, `pizzas[].releaseAt` |
| Dough units, BOM entries and types | `pizzas[].components[]` (`role`, `stockUnits` of `DOUGH`) |
| Employees, ovens and slots | `operationalResources` |
| Availability intervals | `resourceAvailabilityOverrides`: a blocking interval that ended before the origin (history, ignored) and an availability change in force at the origin |
| Kitchen, resource and timing-rule versions | `kitchenConfiguration.id`, `resourceConfigVersion`, `activeRuleVersion.version` |
| Simulation status | `request.simulation`, `meta.simulated`, `result.simulation` |
| Plan origin, activity offsets, durations and dependencies, release and confirmation offsets | `result.planOrigin`, `activities[]` (`releaseOffset`, `dependsOn`), `tables[].confirmedOffset` |
| Algorithm and parameters, feasibility diagnostics | `result.algorithm`, `result.diagnostics` |
| Per-table and total objective values | `result.tables[]`, `result.objective` |

The started order was chosen so that the waiting pizzas have the same activities with and without it. The tests about waiting work use the example without that order (`waiting_example/1` in `ai-scheduling/test/schedule_example.pl`, `waitingExample()` in `frontend/test/support/schedule-example.js`): total waiting 299 and total gap 0.

A cooking can start after its assembly ends even with a free slot: the first pizza of a table waits so that the table is ready together ([Readiness-Gap Post-Optimization](./readiness-gap.md)).

Not in contract 1.1: account or guest references (planning does not need them, so they are never sent) and the responsible user, departures and reason of an execution (section 2.1).
