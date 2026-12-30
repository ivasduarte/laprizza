# AI07 - Prolog Scheduling of Pizza Assembly and Cooking

> *As a LaPrizza Manager, I want pizza assembly and cooking scheduled in Prolog, so that tables wait less until all their pizzas are ready, with a smaller gap between the first and last pizza becoming ready.*

This section is part of the consolidated AI technical report (AI11, part 1: two-stage Prolog scheduling). Code: `ai-scheduling/schedule_model.pl` (shared model: durations, instance, decoder, objective, checker), `ai-scheduling/schedule_snapshot.pl` (snapshot → instance), `ai-scheduling/schedule_plan.pl` (algorithm selector and result), `ai-scheduling/schedule_api.pl` and `server.pl` (`POST /service/schedule`), `ai-scheduling/exhaustive.pl` (enumeration, AI10). Back end: `backend/src/application/planning/schedule-planning.service.js` (`POST /api/v2/planning/schedule`). Design documentation: [AI Preparation Scheduling](../flows/ai-preparation-scheduling/README.md).

## 1. Formal model

### 1.1 Instance

All times are **integer seconds from one plan origin** (offset 0):

- **Groups** G: one per table-service order, `group(g, conf_g)`, where conf_g is the recorded client-submission confirmation (it may be negative when the order was confirmed before the origin).
- **Pizzas** P: `pizza(p, g, rel_p, a_p, c_p)`, with its group, release time rel_p ≥ max(0, conf_g), assembly duration a_p and cooking duration c_p (both > 0).
- **Assembly employees** E: `employee(e, from_e)`, capacity 1, available from from_e.
- **Ovens** O: `oven(o, k_o, from_o)`, with k_o slots, available from from_o. The slots (o, 1..k_o) are the cooking resources.

### 1.2 Decision variables and constraints

For each pizza p: an employee e_p, an assembly start s_p, an oven slot (o_p, j_p) and a cooking start t_p, such that:

| # | Constraint |
|---|---|
| C1 | s_p ≥ rel_p and s_p ≥ from_(e_p): assembly never starts before the order is recorded, the plan origin or the employee's availability |
| C2 | t_p ≥ s_p + a_p and t_p ≥ from_(o_p): cooking starts after assembly (no transfer or loading time) |
| C3 | An employee assembles one pizza at a time: the intervals [s_p, s_p + a_p) of the same employee do not overlap |
| C4 | A slot cooks one pizza at a time: the intervals [t_p, t_p + c_p) of the same slot do not overlap, so an oven never holds more than k_o pizzas |
| C5 | No pre-emption: an activity runs to its end on the same resource. Cooking uses no employee |

### 1.3 Objective (lexicographic)

For each group g, with ready_p = t_p + c_p:

- **Table waiting:** W_g = max_{p ∈ g} ready_p − conf_g
- **Readiness gap:** Gap_g = max_{p ∈ g} ready_p − min_{p ∈ g} ready_p (0 for a single-pizza order)

A schedule is better when Σ_g W_g is smaller; with equal totals, when Σ_g Gap_g is smaller. Every order has the same weight. The plan also reports each W_g and Gap_g and the plan finish max_p ready_p. These metrics describe kitchen readiness only, not serving or delivery.

### 1.4 Table-service grouping

The planning key is the order group id (`group.id` of BCK12), never the delivery marker: a marker is a label, reusable after the order is complete, so a reused marker never merges two orders (`same_marker_in_two_groups_stays_two_groups`). Only **complete** orders are planned in AI07: an order with a pizza already in progress or completed is left out and reported, because planning only its queued pizzas would understate its waiting and gap. Keeping completed and in-progress work fixed is AI08.

## 2. Durations

The back end stores the timing parameters as versioned rules per pizza size ([BCK13](../flows/kitchen-configuration/expose-kitchen-inputs-to-ai.md)); Prolog calculates the durations (`timing_rule_from_dict/2`, `rule_for_size/3`, `pizza_durations/4`). With D dough units (the quantity of the selected dough in the pizza-size configuration), S sauce, C cheese and T topping entries counted once each:

- Assembly = (20 + 5·D) + [S > 0]·(10 + 3·D) + 3·(C + T)
- Cooking = 60 + 10·(D − 1) + 5·T

| D \ T | 0 | 1 | 2 | 3 |
|---:|---:|---:|---:|---:|
| 1 | 60 | 65 | 70 | 75 |
| 2 | 70 | 75 | 80 | 85 |
| 3 | 80 | 85 | 90 | 95 |
| 4 | 90 | 95 | 100 | 105 |

Cooking times (s) calculated by `cooking_seconds/3` (`test(cooking_table)`); the statement examples 55/80, 58/85 and 63/90 are `test(two_dough_units_example)`, `test(extra_topping_entry)` and `test(three_dough_units)`. The worked example of the sprint guide (55/80 and 38/60, ready at 98 and 173) is a regression test too ([Scheduling Scenarios, section 5](../flows/ai-preparation-scheduling/schedule-scenarios.md#5-worked-example-of-the-sprint-3-guide)). The guide always adds the sauce step; the model adds it only with a sauce entry ([S > 0] above), so both agree whenever the pizza has sauce.

The values above are those of the AI07 statement; in operation they come from `activeRuleVersion.sizeRules` of the snapshot and are never defaulted. `statement_rule/1` keeps them only for callers without a snapshot (the AI10 and AI12 benchmarks). Missing or invalid data are rejected: a size without rule, an invalid rule field, a component without a known role, no dough, two dough entries or a non-positive dough quantity.

## 3. Input schema

The back end sends `{ request, snapshot }` (contract version 1.1, [Scheduling Contract](../flows/ai-preparation-scheduling/schedule-contract.md)):

| Part | Content |
|---|---|
| `request` | `planOrigin` (ISO-8601 with timezone), `algorithm { name, parameters }`, `simulation` |
| `snapshot.meta` | `snapshotId`, `retrievedAt`, `simulated` |
| `snapshot.kitchenConfiguration` | `id`, `resourceConfigVersion`, `operationalResources` (`ASSEMBLY_EMPLOYEE`, `OVEN` with slots), `resourceAvailabilityOverrides`, `activeRuleVersion { version, sizeRules }` |
| `snapshot.queue` | `groups[{ id, orderId, deliveryType, deliveryMarker, markerAssignment, confirmedAt }]`, `pizzas[{ id, groupId, acceptanceSeq, releaseAt, status, sizeId, components[{ id, role, stockUnits }] }]` |

`instance_from_request/3` converts the times (confirmation rounded down, release rounded up and clamped to 0), applies the availability overrides at the origin and orders the pizzas by `acceptanceSeq` (a repeated value is rejected). Every problem is reported together (422 `AI_INVALID_DATA`). The versions (`snapshotId`, `kitchenConfigurationId`, `resourceConfigVersion`, `ruleVersion`) are required and returned with the plan, so a plan can be traced to its inputs.

## 4. Algorithms

All algorithms use the same instance, durations, decoder and objective ("use the same model for exhaustive sequencing and the two heuristics"); AI12 adds the heuristics `constructive` and `insertion-local-search`, and `best-of-both`, which keeps the better of the two, on top of the same model ([Heuristic Interface](../flows/ai-preparation-scheduling/heuristic-interface.md)). Their results are in [AI12](./ai12-scheduling-heuristics.md).

### 4.1 Decoder (sequence → schedule)

`decode/3` dispatches the pizzas in sequence order; each one is fully assigned before the next is considered. Assembly is ready at the release; the employee is chosen by **best fit** (among those free at the ready time, the one that became free last; if none is free, the one free first; ties by declaration order). Cooking is ready at the end of assembly; the slot is chosen by the same rule over all slots. Each activity starts at max(ready time, resource free time). The rule is deterministic, so each sequence has exactly one schedule, and the schedule satisfies C1–C5 by construction.

After the decoder, every algorithm starts some cookings later, only when that makes the total readiness gap smaller. The assemblies, the slots, the order in each slot and the waiting of each table stay the same ([Readiness-Gap Post-Optimization](../flows/ai-preparation-scheduling/readiness-gap.md)).

### 4.2 Baseline

The acceptance order (`acceptanceSeq`), decoded once: a reproducible reference, the same order in which the client submissions were accepted.

### 4.3 Exhaustive search

`exhaustive_best/3` enumerates every permutation (streamed, O(N) memory) through the same decoder and keeps the lexicographically best (strict improvement, so the first in enumeration order wins a full tie). It has a time limit (`timeLimitSeconds`, default 10, maximum 300). The result reports the theoretical and evaluated permutations; a search that timed out returns the best sequence evaluated with `bestOfAllPermutations: false` and a warning, never a claim of the best of all sequences. Complexity and measurements are in [AI10](./ai10-exhaustive-oven-sequencing.md): under a 10-minute budget, complete enumeration is practical up to N = 10.

### 4.4 Search restriction

The best sequence is the best **under the fixed best-fit decoder**, not the global optimum of the multi-resource problem: the decoder never keeps a slot free for a later pizza, never fills an earlier idle gap with a later pizza and always applies the same resource rule ([AI10, section 5](./ai10-exhaustive-oven-sequencing.md#5-best-permutation-under-a-fixed-decoder-vs-the-global-optimum)). The plan states it in `algorithm.restriction`.

### 4.5 Verification

`check_schedule/3` re-checks every returned schedule against the constraints directly, without replaying the decoder: each pizza once, release and availability, unchanged durations, cooking after assembly, valid slots and no overlap on any employee or slot. A rejected schedule is an internal error, never a plan. The demonstration tests add a second, independent verifier on the JSON result.

## 5. Resource availability

Overrides of BCK13 are applied at the plan origin: the latest override already in force decides the state; `effectiveCapacity` lowers the slots of an oven; one future change that makes an unavailable resource available becomes its "available from" time. The decoder cannot yet represent unavailability after the origin, blocking intervals or several future changes; such a resource is **left out** and reported as a warning (`future_change_not_supported`, `blocking_interval_not_supported`), so the plan stays feasible and the block is never ignored silently. Blocking intervals in the decoder belong to AI08.

## 6. Demonstration and evidence

Hand-calculated cases (fixtures `scenario-small-exhaustive.json` and `scenario-multi-resource.json`, details in [Scheduling Scenarios](../flows/ai-preparation-scheduling/schedule-scenarios.md)):

| Case | Resources | Pizzas / tables | Baseline (Σ W, Σ Gap, finish) | Exhaustive (Σ W, Σ Gap, finish) | Evaluated |
|---|---|---|---|---|---:|
| Small exhaustive | 1 employee, 1 oven × 3 slots | 3 pizzas; M07 with 2, M12 with 1 (two separate topping entries) | 333, 5, 204 | **319, 0**, 184 | 6 / 6 |
| Multi-resource | 2 employees, ovens with 2 and 1 slots | 5 pizzas; M07 and M12 with 2, M15 with 1 confirmed 30 s later; dough 1, 2 and 3 | 562, 153, 200 | **467, 16**, 217 | 120 / 120 |

- **Readiness gap closed** (small case): `p1` starts cooking 28 s later, together with `m1`, and the gap of the table goes from 28 s to 0 s with the same waiting. `b1, p1, m1` and `b1, m1, p1` are then equal on both objectives, and the first one is kept.
- **Simultaneous cooking** (multi-resource baseline): from 113 s to 135 s three pizzas cook at once, in both ovens.
- **Waiting versus finish time**: in the multi-resource case the exhaustive plan reduces the total waiting by 95 s but finishes 17 s later; the objective is table waiting, not the makespan.
- **Duration and metric checks**: the tests compare the durations, every activity of the baseline, every one of the 6 sequences of the small case and the table metrics with the hand calculation; the 120-sequence optimum was cross-checked with an independent implementation of the decoder.
- **Presentation acceleration**: a playback speed sent with the request does not change the plan (`viewer_acceleration_does_not_change_the_plan`); acceleration only affects the viewer's playback of the planned seconds.

## 7. Integration with the back end

| Aspect | Implementation |
|---|---|
| Endpoint | `POST /api/v2/planning/schedule` (MANAGER, `planning:execute`) → `POST /service/schedule` with the service key ([AI05](../flows/ai-service-access/README.md)) |
| Inputs | Pending orders of BCK12 (`listWorkItemsOfPendingOrders`, at most 200 orders) with the preparation role of each component, and the active kitchen configuration of BCK13 (resources, overrides, latest rule version) |
| Assembly employees and multi-oven slots | `operationalResources` of the kitchen; slots numbered from 1 in the plan |
| Timing parameters | `activeRuleVersion.sizeRules`, plus the dough units and entries of each pizza's order-time recipe snapshot |
| Plan versions | `snapshotId`, `kitchenConfigurationId`, `resourceConfigVersion`, `ruleVersion` in every plan |
| Timing unit | Integer seconds from `planOrigin`; every activity carries its `releaseOffset` and every table its `confirmedOffset` (WEB11), the absolute times stay in the snapshot |
| Side effects | None: planning never changes orders, executions, stock or the queue. Saving and activating plans is BCK14, which reuses the same calculation (`calculatePlan`) |
| Errors | 409 without an active kitchen or pending pizzas; 422 with every data problem; 503/504 when the AI service is unavailable or late |

The SPA planning workspace (WEB09), the viewer timeline (WEB11) and the plan updates after kitchen changes (AI08) consume this plan and are documented in their own sections.

## 8. Reproducing

```bash
cd ai-scheduling
./run-tests.sh                                              # every Prolog suite, including the AI07 ones
swipl -q -g run_tests -t halt test/schedule_scenarios.plt   # the two demonstration cases
swipl -q -g run_tests -t halt test/schedule_plan.plt        # baseline, exhaustive and algorithm errors

# HTTP: the service and the back end running with the same AI_SERVICE_KEY,
# an active kitchen configuration and at least one QUEUED pizza
# backend/test-flows/planning-schedule-test-flow.http (npm run test:flows)
```

No random numbers are used: the instances, the decoder and the enumeration are deterministic, so every run gives the same plan.

## 9. Limitations

- Only complete orders are planned; orders already started wait for AI08 (fixed completed and in-progress work).
- Unavailability after the origin and blocking intervals are not modelled in the decoder; affected resources are left out of the plan.
- Component types without a system role (custom types) cannot be timed and their orders are left out.
- The exhaustive search is factorial and only practical for small queues; larger queues need the [heuristics of AI12](./ai12-scheduling-heuristics.md).
- The result is optimal only within the decoder's search space (section 4.4).
- There is no page of the Web Application for AI07; the plan is consumed through the API.
