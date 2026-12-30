# AI Preparation Scheduling - Design Diagrams (Mermaid)

AI07 schedules the two activities of every pending pizza, **assembly** (one assembly employee) and then **cooking** (one oven slot), in Prolog. The plan first minimises the sum of the table waiting times and then the sum of the readiness gaps. There are two layers:

- **Back end (`/api/v2/planning/schedule`)**, the public interface. It authenticates the user, checks the permission `planning:execute`, reads the pending pizza queue (BCK12) and the active kitchen configuration (BCK13), builds the scheduling snapshot and calls the AI Scheduling Module with its service identity. The plan is returned as a **proposal**: nothing is saved (saving and activating plans belong to BCK14).
- **AI Scheduling Module (`ai-scheduling/server.pl`)**, the Prolog service. It answers on `POST /service/schedule` to the back end, authenticated by the service key ([AI05](../ai-service-access/README.md)). It turns the snapshot into a scheduling instance (`schedule_snapshot.pl`), calculates the durations from the versioned timing rules (`schedule_model.pl`), runs the chosen algorithm (`schedule_plan.pl`), checks the schedule and maps the answer to HTTP (`schedule_api.pl`).

Planning never changes orders, executions or stock. The snapshot is plain input: nothing is asserted in the knowledge base and nothing is written.

Process View (SAD), Level 3, documented as C4 dynamic diagrams of the **Back-end API** and **AI Scheduling Module** containers. The contract (request, snapshot, result and errors) is in [Scheduling Contract](./schedule-contract.md), and the demonstration cases of AI07 are in [Scheduling Scenarios](./schedule-scenarios.md).

## Use Cases

```mermaid
flowchart LR
    manager(["LaPrizza Manager<br/>[Person]"])
    be(["Back-End Application<br/>[Container]"])
    ai(["AI Scheduling Module<br/>[Container]"])

    uc1(["UC1 - Propose a Preparation Plan"])
    uc2(["UC2 - Request a Schedule from the AI Service"])
    uc3(["UC3 - Compare with the Exhaustive Search"])
    uc4(["UC4 - Measure the Complexity of Exhaustive Sequencing (AI10)"])
    dev(["Developer<br/>[Person]"])

    manager --> uc1
    be -->|"Service key (push)"| uc2
    uc1 -.->|"Includes"| uc2
    uc3 -.->|"Extends"| uc1
    uc2 --> ai
    dev --> uc4

    classDef person fill:#08427b,stroke:#073b6f,color:#fff
    classDef container fill:#438dd5,stroke:#3c7fc0,color:#fff
    class manager,dev person
    class be,ai container
```

The use cases are described in the [Use Case Views](../../analysis/use-case-views.md#ai07-prolog-scheduling-of-pizza-assembly-and-cooking).

## Diagrams

| Use case | Endpoint | Caller | Success | Document |
|---|---|---|---|---|
| [UC1 - Propose a Preparation Plan](./propose-schedule.md) | `POST /planning/schedule` → `POST /service/schedule` | MANAGER (`planning:execute`) | 200 OK, plan (proposal, not saved) | `propose-schedule.md` |
| [UC2 - Request a Schedule from the AI Service](./request-schedule.md) | `POST /service/schedule` | Back end (`X-Api-Key`) | 200 OK, plan | `request-schedule.md` |
| UC3 - Compare with the Exhaustive Search | `POST /planning/schedule` with `algorithm.name: "exhaustive"` | MANAGER | 200 OK, plan with `algorithm.search` | Same flow as UC1, see [propose-schedule.md](./propose-schedule.md) |
| [UC4 - Measure the Complexity of Exhaustive Sequencing](./exhaustive-sequencing.md) | Command `swipl benchmark/ai10_benchmark.pl` | Developer | `benchmark/results.md`, `results.csv` | `exhaustive-sequencing.md` |
| [UC5 - Compare the Plans of Several Methods](./compare-plans.md) | `POST /planning/schedule/comparison` → `POST /service/schedule` per method | MANAGER (`planning:execute`) | 200 OK, one plan per method (not saved) | `compare-plans.md` |

The instances for comparing the heuristics are described in [Benchmark Datasets](./benchmark-datasets.md) (AI12.7), and the results in [Comparison with the Exhaustive Search](./heuristic-comparison.md) (AI12.8) and [Scalability of the Heuristics](./heuristic-scalability.md) (AI12.9). Plans are checked by the [Independent Schedule Validator](./schedule-validator.md) (AI12.11). [One Command for Every Benchmark](./benchmark-command.md) (AI12.12) runs all the experiments. The [AI12 report](../../ai-report/ai12-scheduling-heuristics.md) puts the algorithms, the results and the limitations together.

UC3 is the same request as UC1 with another algorithm, so it is not drawn again. The page of the Web Application generates stored plans instead (`POST /preparation-plans`), see [Planning Data and Viewer Timeline Integration](../planning-viewer-integration/README.md).

## REST API summary

### Back end

All paths are under `/api/v2`, and `/api/v1` is a deprecated alias. The route requires a valid token (401 otherwise) and the permission `planning:execute` (403 `FORBIDDEN` otherwise), granted only to MANAGER.

| Method and path | Use case | Body | Success | Errors |
|---|---|---|---|---|
| `POST /planning/schedule` | UC1, UC3 | `{ algorithm: { name: "baseline" \| "exhaustive" \| "constructive" \| "insertion-local-search" \| "best-of-both", parameters? } }`; `exhaustive` accepts `{ timeLimitSeconds: 1..300 }` (default 10), `insertion-local-search` and `best-of-both` also `{ maxEvaluations: 1..1000000 }` (default 20000), `baseline` and `constructive` take no parameters | 200, `{ status: "ok", contractVersion: "1.1", simulation: false, timeUnit: "seconds", planOrigin, versions, algorithm, dispatchSequence[], activities[], tables[], objective, diagnostics }` | 400 `VALIDATION_ERROR`, 400 `MALFORMED_JSON`, 409 `KITCHEN_CONFIGURATION_NOT_ACTIVE`, 409 `NO_PENDING_PIZZAS`, 409 `NO_PLANNABLE_PIZZAS` (`details { leftOut, warnings }`), 422 `AI_INVALID_DATA`, 422 `AI_SEARCH_BUDGET_EXHAUSTED`, 503 `AI_SERVICE_UNAVAILABLE` (`Retry-After: 5`), 504 `AI_SERVICE_TIMEOUT` |
| `POST /planning/schedule/comparison` | UC5 | `{ algorithms: [{ name, parameters? }] }`, from 2 to 5 different algorithms, with the parameters above and `timeLimitSeconds` up to 30 | 200, `{ snapshotId, planOrigin, best[], plans[{ algorithm, result, error }] }` | Those of `POST /planning/schedule`; `AI_SEARCH_BUDGET_EXHAUSTED` is the `error` of its method, not of the request |
| `GET /pizza-queue` | Input of UC1 | `status` (BCK12) | 200, the feed; each component now has `role` (`DOUGH`, `SAUCE`, `CHEESE`, `TOPPING` or `null`) and each order its `markerAssignment` (WEB11) | See [BCK12 UC6](../customer-orders/pizza-preparation-feed.md) |

The OpenAPI description (`planning.openapi.js`, Swagger UI at `/api/v2/docs`) has the request and response examples ([ADR-0004](../../adr/0004-contract-first-rest-api.md)).

### AI Scheduling Module

The service listens only on `127.0.0.1` (`AI_PORT`, 5000 by default). Errors use the back-end format `{ "error": { "status", "code", "message", "details"? } }`.

| Method and path | Identity | Body | Success | Errors |
|---|---|---|---|---|
| `POST /service/schedule` | Service: `X-Api-Key: <AI_SERVICE_KEY>` | `{ request: { planOrigin, algorithm: { name, parameters }, simulation }, snapshot: { meta, kitchenConfiguration, queue } }` | 200, the plan | 401 `SERVICE_UNAUTHORIZED`, 400 `VALIDATION_ERROR`, 422 `AI_INVALID_DATA` (`details { kind: "snapshot" \| "instance", problems }`), 422 `AI_SEARCH_BUDGET_EXHAUSTED`, 405 `METHOD_NOT_ALLOWED`, 500 `INTERNAL_ERROR` |

There is no pull path for scheduling: the snapshot always comes from the back end in the body.

## Planning model

| Element | Rule |
|---|---|
| Activities | Two per pizza: assembly (one assembly employee, one pizza at a time), then cooking (one oven slot, no employee). Once started, an activity runs to the end on the same resource. Transfers and oven loading take no time |
| Resources | `operationalResources` of the active kitchen: `ASSEMBLY_EMPLOYEE` (capacity 1) and `OVEN` (capacity = slots). Finishing employees are not part of the model |
| Release | Assembly never starts before the pizza was enqueued (`releaseAt` = `enqueuedAt`, never before the order confirmation) nor before the plan origin |
| Groups | One group per order (`group.id`). The delivery marker is only a label: a reused marker never merges two orders |
| Waiting of a table | Last cooking end of the group − order confirmation |
| Readiness gap | Last cooking end − first cooking end of the group (0 for a single-pizza order) |
| Objective | Lexicographic: 1) Σ waiting, 2) Σ readiness gap; every order has the same weight |

### Durations

The back end stores and versions the timing parameters ([BCK13](../kitchen-configuration/expose-kitchen-inputs-to-ai.md)); Prolog calculates the durations from the rule of the pizza size in `activeRuleVersion.sizeRules` (`rule_for_size/3`, `timing_rule_from_dict/2`) and from the components of the pizza (`recipe_from_components/2`):

| Activity | Formula (seconds) | AI07 values |
|---|---|---|
| Assembly | `doughBase + doughPerUnit × D` + (only with a sauce entry) `sauceBase + saucePerDoughUnit × D` + `perToppingOrCheeseEntry × (C + T)` | 20 + 5·D, 10 + 3·D, 3 per entry |
| Cooking | `baseDuration + perDoughUnit × (D − 1) + perToppingEntry × T` | 60 + 10·(D − 1) + 5·T |

D = `stockUnits` of the single `DOUGH` component (positive integer); C and T = number of `CHEESE` and `TOPPING` entries, each counted once (an extra topping is another entry). Sauce and cheese do not add cooking time. A size without rule, an invalid rule field, a component without a known role, no dough or more than one dough entry are errors, never defaults.

### Algorithms

| `algorithm.name` | Sequence | Parameters | Reported |
|---|---|---|---|
| `baseline` | Pizzas in acceptance order (`acceptanceSeq`), decoded once. Reproducible | None (any parameter is a 400) | `restriction` |
| `exhaustive` | Every permutation, decoded with the same decoder (`exhaustive_best/3`); the lexicographically best is kept (strict improvement, first in enumeration order on ties) | `timeLimitSeconds`, default 10, maximum 300 | `search { status: complete \| timed_out, theoreticalPermutations, evaluated, bestOfAllPermutations }` |
| `constructive` | Tables by shortest remaining work, decoded once ([Constructive Heuristic](./constructive-heuristic.md)) | None | `search { status: complete, evaluated: 1 }` |
| `insertion-local-search` | Best insertion, then swaps and moves ([Insertion with Local Search](./insertion-heuristic.md)) | `maxEvaluations`, default 20000, maximum 1000000; `timeLimitSeconds`, default 10, maximum 300 | `search { status: local_optimum \| budget_exhausted, evaluated, improvements }` |
| `best-of-both` | The better plan of the two heuristics above ([Best of Both](./best-of-both.md)) | The same as `insertion-local-search`, for the insertion | `search { status: complete \| budget_exhausted, evaluated, improvements, winner, tie, candidates[] }` |

Every algorithm also reports `runtimeMs`, the measured time of the algorithm alone.

All algorithms share the instance, the durations, the decoder and the objective. The **decoder** (`decode/3`) dispatches the pizzas in sequence order; for each one it chooses the employee and then the oven slot by **best fit** (among the resources free at the ready time, the one that became free last; if none is free, the one free first; ties by declaration order), and starts each activity at `max(ready time, resource free time)`. After the decoder, every algorithm starts some cookings later when that makes the readiness gap smaller, without changing the waiting ([Readiness-Gap Post-Optimization](./readiness-gap.md)). "Best" therefore means the best sequence under this decoder, not the global optimum of the multi-resource problem, and the result says so in `algorithm.restriction` ([AI10](../../ai-report/ai10-exhaustive-oven-sequencing.md#5-best-permutation-under-a-fixed-decoder-vs-the-global-optimum)).

The heuristics of AI12 use the same decoder and objective through the [Heuristic Interface](./heuristic-interface.md). `search.protectionFallback: true` says that the stable sequence replaced one that delayed an accepted order (AI08).

Before a plan is returned, `check_schedule/3` checks it independently of the decoder (every pizza once, release, durations unchanged, cooking after assembly, valid slots, no overlaps of planned work). A rejected schedule is an internal error (500), never a plan.

### Resource availability

The overrides of BCK13 (`resourceAvailabilityOverrides`) are applied at the plan origin:

| Situation | Effect on the plan |
|---|---|
| `effectiveAt` overrides already in force | The latest one wins, whatever the list order; `available: false` removes the resource, `effectiveCapacity` lowers the slots of an oven (`capacity_reduced` warning) |
| One future `effectiveAt` that makes an unavailable resource available | The resource is used from that instant (`available_from` warning with `seconds`) |
| Unavailability after the origin, an active blocking interval (`startAt`/`endAt`), several future changes | The decoder cannot represent them yet (AI08): the resource is left out and reported (`future_change_not_supported`, `blocking_interval_not_supported`, `unavailable`). The plan stays feasible, the block is never ignored silently |
| Blocking interval that ended before the origin | History, ignored |

Without any available employee or oven the instance is invalid (422 `AI_INVALID_DATA`, `kind: "instance"`).

## Business rules shown in the diagrams

- **The back end owns the data.** The queue, the kitchen resources and the timing rules come from the back end in the body; the AI Scheduling Module never reads the database nor calls the back end for scheduling ([ADR-0020](../../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md)).
- **Only complete orders are planned.** An order with started pizzas is planned with all its pizzas: the started ones are fixed work, with the real resources and times of their execution (BCK16 and BCK17, [contract 2.1](./schedule-contract.md#21-execution-of-a-started-pizza)). An order whose last pizzas are in progress is sent too, because they occupy resources. When a started pizza has no execution data (for example `COMPLETED` before BCK16), the order is left out (`work_already_started`): planning only its queued pizzas would give wrong waiting and gap values. An order with a component type without preparation role (a custom type) is also left out (`component_without_preparation_role`), and so is one with a pizza size without a timing rule in the active kitchen (`size_without_preparation_rule`). Each one is reported as an `order_left_out` warning and never blocks the other orders.
- **Bounded queue.** At most 200 pending orders (oldest first, by smallest `acceptanceSeq`), never cutting an order in half; more pending orders give a `queue_truncated` warning.
- **Versions in every plan.** `versions { snapshotId, kitchenConfigurationId, resourceConfigVersion, ruleVersion }` are required: a snapshot without them is rejected, not answered with `null` versions.
- **Integer seconds from one plan origin.** Every offset is relative to `planOrigin` (the time the data was read). A confirmation before the origin is a negative offset, so the waiting already elapsed is kept; a release before the origin is moved to 0 (nothing is planned in the past). Sub-second values are rounded conservatively (confirmation down, release up).
- **Every problem together.** Invalid or missing data answer 422 with all the problems found, never a default and never a partial plan.
- **Honest search reporting.** A timed-out exhaustive search returns the best sequence evaluated so far with `bestOfAllPermutations: false` and an `exhaustive_timed_out` warning. No sequence evaluated in time is 422 `AI_SEARCH_BUDGET_EXHAUSTED`. `insertion-local-search` and `best-of-both` always have a sequence: when the budget ends they return the best one found with a `search_budget_exhausted` warning.
- **A proposal only.** `POST /planning/schedule` saves nothing and changes no order, execution, stock or queue. BCK14 reuses the same calculation (`calculatePlan`) to generate and save preparation plans.
- **Synchronous call with a timeout that follows the search.** The back end waits `AI_SERVICE_TIMEOUT_SECONDS` (15 s), or `timeLimitSeconds + 10 s` when that is longer (`exhaustive`, `insertion-local-search` and `best-of-both`, `timeoutFor`).

## Related ADRs

| ADR | Decision | Status |
|---|---|---|
| [ADR-0004](../../adr/0004-contract-first-rest-api.md) | Contract-first REST API | Accepted |
| [ADR-0015](../../adr/0015-api-uri-routing-versioning-strategy.md) | API URI versioning (`/api/v2`, `/api/v1` deprecated alias) | Accepted |
| [ADR-0018](../../adr/0018-secrets-management-strategy.md) | Secrets management (`AI_SERVICE_KEY`) | Accepted |
| [ADR-0020](../../adr/0020-planning-snapshot-as-the-data-contract-with-the-ai-service.md) | Planning snapshot as the data contract (push with service key) | Accepted |
| [ADR-0033](../../adr/0033-mock-based-unit-testing.md) | Mock-based unit testing with `node:test` | Accepted |
| [ADR-0053](../../adr/0053-permission-based-authorization-matrix.md) | Permission-based authorization matrix (`planning:execute`) | Accepted |
| [ADR-0068](../../adr/0068-streamed-exhaustive-enumeration-with-a-shared-decoder.md) | Streamed exhaustive enumeration with a shared decoder (AI10) | Proposed |
| [ADR-0076](../../adr/0076-readiness-gap-post-optimization-in-every-evaluation.md) | Readiness-gap post-optimization in every evaluation (AI12) | Proposed |

## Notation key

| Notation | Meaning |
|---|---|
| Actor (stick figure) | Person using the system, with the role shown in the label |
| Shaded box "Back-end API" | Container (Node.js, Express) that holds the back-end components |
| Shaded box "AI Scheduling Module" | Container (SWI-Prolog) that holds the HTTP server and the scheduling modules |
| Participant label | `Name`, followed by `[Type: technology]` |
| Solid arrow | Call or request |
| Dashed arrow | Return value or response |
| Arrow to the same participant | Work done inside that component |
| Number on an arrow | Order of the interaction (autonumber) |
| `alt` / `else` frame | Alternative flows, only one of them runs |
| `opt` frame | Optional flow |
| `Note` | Reference to another diagram or a remark |

## Element catalogue

| Element | Type | Technology | Responsibility | Used in |
|---|---|---|---|---|
| Manager | Person | - | Back-office user with the MANAGER role, the only one with `planning:execute` | [UC1](./propose-schedule.md) |
| Route (Joi & Permissions) | Component | Express router and middleware | `requirePermission(Permission.PLANNING_EXECUTE)`, `scheduleRequestSchema` (`validateScheduleBody`) | [UC1](./propose-schedule.md) |
| PlanningController | Component | Express controller | `proposeSchedule` | [UC1](./propose-schedule.md) |
| createListExecutions | Component | Node.js module | `listExecutions(workItemIds)`: the executions of the started pizzas with only the contract fields. Shared by planning, plan activation, plan amendments and the missing work of the Active plan | [UC1](./propose-schedule.md) |
| SchedulePlanningService | Component | Node.js module | `createSchedulePlanningService` → `proposePlan` / `comparePlans` / `calculatePlan`: loads the kitchen and the queue, `splitPlannable`, `toSchedulingQueue`, calls the AI service, adds the queue warnings | [UC1](./propose-schedule.md) |
| AiDataService | Component | Node.js module | `toSnapshotKitchenConfiguration` of the active kitchen configuration (resources, `activeRuleVersion`, overrides, versions) | [UC1](./propose-schedule.md) |
| PizzaQueueService | Component | Node.js module | `listPendingOrders`: every pizza of the orders with pending work, with the preparation role of each component (`preparationRoleOf`) | [UC1](./propose-schedule.md) |
| OrderRepository | Component | Repository, MongoDB (model `Order`) | `listWorkItemsOfPendingOrders({ maxOrders: 200 })` | [UC1](./propose-schedule.md) |
| PizzaComponentTypeRepository | Component | Repository, MongoDB | `findByIds` (one lookup for every type of the queue) | [UC1](./propose-schedule.md) |
| AiServiceClient | Component | Node.js module, `fetch` | `calculate('schedule', request, snapshot)`: `POST {AI_SERVICE_URL}/service/schedule` with `X-Api-Key`, `timeoutFor`, mapping of the answers to 200, 422, 503 or 504 | [UC1](./propose-schedule.md), [UC2](./request-schedule.md) |
| AI HTTP Server | Component | SWI-Prolog HTTP server (`server.pl`) | Route `service_schedule`, `service_key_ok/1`, `read_body/2`, JSON errors, log line with the algorithm name | [UC2](./request-schedule.md) |
| Schedule API | Component | SWI-Prolog module (`schedule_api.pl`) | `schedule_response/3`: shape of the body, call of the plan, mapping of `schedule_error/1` to 400 / 422 | [UC2](./request-schedule.md) |
| Schedule Plan | Component | SWI-Prolog module (`schedule_plan.pl`) | `plan_schedule/2`: algorithm and parameters, run, `check_schedule/3`, metrics and result | [UC2](./request-schedule.md) |
| Schedule Snapshot | Component | SWI-Prolog module (`schedule_snapshot.pl`) | `instance_from_request/3`: snapshot → instance in seconds, durations, availability, versions | [UC2](./request-schedule.md) |
| Schedule Model | Component | SWI-Prolog module (`schedule_model.pl`) | Timing rules, `validate_instance/1`, `decode/3`, objective, `schedule_metrics/3`, `check_schedule/3` (shared with AI10 and AI12) | [UC2](./request-schedule.md) |
| Exhaustive Search | Component | SWI-Prolog module (`exhaustive.pl`) | `exhaustive_best/3`: streamed enumeration of the permutations with a time limit | [UC2](./request-schedule.md) |
| Readiness Gap | Component | SWI-Prolog module (`readiness_gap.pl`) | `close_readiness_gaps/4`, `improving_schedule/6`: starts cookings later to make the readiness gap smaller, in every algorithm | [Readiness-Gap Post-Optimization](./readiness-gap.md) |
| Heuristic Interface | Component | SWI-Prolog module (`schedule_heuristic.pl`) | `run_heuristic/3`, `decode_sequence/3`, `evaluate_sequence/3`, `sort_pizzas/4`: what every AI12 heuristic shares | [Heuristic Interface](./heuristic-interface.md) |
| Constructive Heuristic | Component | SWI-Prolog module (`constructive.pl`) | `constructive/3`: tables by shortest remaining work, longest cooking first inside each table | [Constructive Heuristic](./constructive-heuristic.md) |
| Insertion Heuristic | Component | SWI-Prolog module (`insertion.pl`) | `insertion_local_search/4`: best insertion of each pizza, then swap and move neighbourhoods within a budget | [Insertion with Local Search](./insertion-heuristic.md) |
| Best of Both | Component | SWI-Prolog module (`best_of_both.pl`) | `best_of_both/4`: runs the two heuristics, keeps the better plan and records which one won | [Best of Both Heuristics](./best-of-both.md) |

## Notes

- **The Prolog route is not in Swagger.** The OpenAPI document describes the back end. The contract of `/service/schedule` is in [Scheduling Contract](./schedule-contract.md) and in `ai-scheduling/test/schedule_api.plt` and `schedule_service.plt`.
- **Configuration.** The same as AI05: back end `AI_SERVICE_URL`, `AI_SERVICE_KEY`, `AI_SERVICE_TIMEOUT_SECONDS`; Prolog service `AI_SERVICE_KEY`, `AI_PORT`.
- **Pages (WEB11).** The "Preparation plan" tab of `/ai` generates a plan through `POST /preparation-plans` and `/visualization3d?plan=<id>` plays it. Both show the same details (`frontend/src/features/ai/preparation/plan-details.jsx`): identifiers and versions, method and parameters, plan origin with its timezone, the two objective totals in the order of `objective.priority`, diagnostics, readiness of each table and activities. The values are the ones of the result; an offset only becomes a clock time through `planOrigin`. The same tab compares the plans of several methods in a Gantt chart ([UC5](./compare-plans.md)). Saving and activating plans, and comparing stored ones, belong to WEB09. See [Planning Data and Viewer Timeline Integration](../planning-viewer-integration/README.md).
- Tests:
  - Prolog (`ai-scheduling/run-tests.sh`): `test/schedule_model.plt` (durations, timing rules, recipes, decoder, availability), `test/schedule_snapshot.plt` (snapshot → instance, rounding, availability overrides, required versions, every problem together), `test/schedule_plan.plt` (baseline, exhaustive and heuristic selectors, algorithm errors, warnings), `test/schedule_api.plt` (HTTP mapping), `test/schedule_service.plt` (real route: key, 405, malformed JSON, 422 and not 500), `test/schedule_scenarios.plt` ([Scheduling Scenarios](./schedule-scenarios.md), with an independent verifier on the result JSON), `test/readiness_gap.plt` ([Readiness-Gap Post-Optimization](./readiness-gap.md#tests)), `test/schedule_heuristic.plt` ([Heuristic Interface](./heuristic-interface.md#tests)), `test/constructive.plt` ([Constructive Heuristic](./constructive-heuristic.md#tests)), `test/insertion.plt` ([Insertion with Local Search](./insertion-heuristic.md#tests)), `test/best_of_both.plt` ([Best of Both](./best-of-both.md#tests)), `test/heuristics.plt` ([properties common to every heuristic](./heuristic-interface.md#properties-common-to-every-heuristic)), `test/benchmark_datasets.plt` ([Benchmark Datasets](./benchmark-datasets.md#tests)), `test/heuristic_comparison.plt` ([Comparison with the Exhaustive Search](./heuristic-comparison.md#tests)), `test/scalability.plt` ([Scalability of the Heuristics](./heuristic-scalability.md#tests)), `test/ai12_plots.plt` (plots of the [AI12 report](../../ai-report/ai12-scheduling-heuristics.md)).
  - Back end ([ADR-0033](../../adr/0033-mock-based-unit-testing.md)): `test/application/schedule-planning.service.test.js` (queue mapping, orders left out, truncation, 409 cases, read only), `test/api/api.planning.schedule.test.js` (RBAC, defaults, 400, error propagation), `test/infrastructure/ai-service.client.schedule.test.js` (route, key, 422 and 400 mapping, `timeoutFor`), `test/application/pizza-queue.service.test.js` (roles, single lookup, pending orders) and `api.authorization-matrix.test.js` (`POST /planning/schedule` is MANAGER only).
  - Started pizzas (BCK16): `test/application/execution-port.test.js` (contract fields only, snapshot, activation, `STALE_PLAN`).
  - Integration (MongoDB container): `test-integration/infrastructure/order.repository.integration.test.js` (`listWorkItemsOfPendingOrders`).
  - httpyac flow: `backend/test-flows/planning-schedule-test-flow.http` (two new orders, roles in the queue, baseline, exhaustive and heuristic plans checked for consistency, the queue unchanged, 400 / 401 / 403, and 401 of the Prolog route without the service key). It needs the active kitchen of `kitchen-resources-and-preparation-test-flow.http`, which runs before it.
