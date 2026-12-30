# Heuristic Interface (AI12.1)

| Attribute | Value |
| --------- | ----- |
| C4 views | Component, Level 3 (Logical View) and Dynamic, Level 3 (Process View) |
| Container | AI Scheduling Module |
| Code | `ai-scheduling/schedule_heuristic.pl`; `algorithm_request/3` and `plan_with_heuristic/4` in `schedule_plan.pl`; `schedule_key/3` and `schedule_key_better/2` in `schedule_model.pl` |
| Input | The request of the [Scheduling Contract](./schedule-contract.md): snapshot and resources |
| Output | The result of the same contract (version 1.1) |
| Errors | Those of a plan, plus `heuristic_failure(Reason)`, an internal error |

A heuristic only decides the order of the pizzas. The instance, the decoder, the objective and the ties are shared, so the heuristics and the exhaustive search are compared on the same rules.

**Current state.** The [Constructive Heuristic](./constructive-heuristic.md) (AI12.2) and the [Insertion with Local Search](./insertion-heuristic.md) (AI12.3) use the interface, and [Best of Both](./best-of-both.md) (AI12.13) runs the two through it. All can be requested by name (AI12.4) in `POST /service/schedule` and in the routes of the back end that calculate a plan. The Manager chooses them in the page that generates a plan (AI12.5, [Choice of the method](../planning-viewer-integration/README.md#choice-of-the-method-ai12)).

## Components

The diagram leaves out Best of Both and the Readiness Gap, drawn in [Best of Both](./best-of-both.md#components) and in [Readiness-Gap Post-Optimization](./readiness-gap.md#the-same-step-in-every-method).

```plantuml
@startuml
!pragma layout smetana
title AI12.1 - Heuristic Interface - C4 Component, Level 3 (Logical View)
left to right direction
skinparam componentStyle rectangle
skinparam shadowing false

rectangle "AI Scheduling Module\n[Container: SWI-Prolog]" as ai {
  component "**Schedule Plan**\n[Component: schedule_plan.pl]" as plan
  component "**Constructive Heuristic**\n[Component: constructive.pl]" as constructive
  component "**Insertion Heuristic**\n[Component: insertion.pl]" as insertion
  component "**Heuristic Interface**\n[Component: schedule_heuristic.pl]" as heuristic
  component "**Exhaustive Search**\n[Component: exhaustive.pl]" as search
  component "**Schedule Snapshot**\n[Component: schedule_snapshot.pl]" as snapshot
  component "**Schedule Replan**\n[Component: schedule_replan.pl]" as replan
  component "**Schedule Model**\n[Component: schedule_model.pl]" as model
  interface " " as iHeuristic
  interface " " as iConstructive
  interface " " as iInsertion
  interface " " as iShared
  interface " " as iSearch
  interface " " as iSnapshot
  interface " " as iProtection
  interface " " as iDeadlines
  interface " " as iModel
}

plan --( iHeuristic
iHeuristic -- heuristic : heuristic_problem,\nrun_heuristic
plan --( iConstructive
iConstructive -- constructive : constructive
plan --( iInsertion
iInsertion -- insertion : insertion_local_search,\ndefault_max_evaluations
constructive --( iShared
insertion --( iShared
iShared -- heuristic : evaluate_sequence,\nbetter_sequence, sort_pizzas
plan --( iSearch
iSearch -- search : exhaustive_best
plan --( iSnapshot
iSnapshot -- snapshot : instance_from_request
plan --( iProtection
iProtection -- replan : replan_request,\nprotection
heuristic --( iDeadlines
iDeadlines -- replan : meets_deadlines
heuristic --( iModel
search --( iModel
iModel -- model : prepare, decode_prepared,\nschedule_key, schedule_key_better
@enduml
```

The diagram shows the interfaces that matter here. `schedule_plan.pl`, `schedule_snapshot.pl` and `schedule_replan.pl` also use the model directly.

## Contract of a heuristic

```prolog
call(Heuristic, +Problem, -Sequence, -Search)
```

| Argument | Meaning |
| -------- | ------- |
| `Problem` | Opaque term made by `heuristic_problem/3`: instance, resources already prepared, tie keys and protection of the accepted orders |
| `Sequence` | A permutation of the pizzas of `problem_pizzas/2` |
| `Search` | Dict with what the heuristic reports about its run, copied to `algorithm.search` |

The parameters of a heuristic, such as a budget, are the first arguments of the closure.

| Predicate | Use |
| --------- | --- |
| `heuristic_problem(+Instance, +Protection, -Problem)` | Validates the instance and prepares the resources once |
| `problem_pizzas/2`, `problem_groups/2` | Pizzas in acceptance order, and the table groups |
| `start_sequence(+Problem, -Sequence)` | A sequence that is always allowed: the acceptance order or, when replanning, the stable sequence |
| `decode_sequence(+Problem, +Sequence, -Schedule)` | Decoder of AI07, then the [Readiness-Gap Post-Optimization](./readiness-gap.md). Also accepts a partial sequence |
| `evaluate_sequence(+Problem, +Sequence, -Evaluation)` | Decodes and calculates the key |
| `better_evaluation(+A, +B)` | Succeeds only when A is strictly better |
| `better_sequence(+Problem, +Sequence, +B, -A)` | The two above in one step: evaluates the sequence and succeeds only when it is strictly better than B. Faster, because the gaps are not closed when the waiting is already worse |
| `tie_key/3`, `sort_pizzas(+Problem, :Rule, +Pizzas, -Sorted)` | Sorts by the rule of the heuristic, then by the tie key |
| `run_heuristic(:Heuristic, +Problem, -solution(Sequence, Schedule, Search))` | Runs, checks and decodes |

## Sequence

```plantuml
@startuml
title AI12.1 - Plan with a Heuristic - C4 Dynamic, Level 3 (Process View)
autonumber
box "AI Scheduling Module [Container: SWI-Prolog]"
participant "Schedule API\n[Component: schedule_api.pl]" as caller
participant "Schedule Plan\n[Component: schedule_plan.pl]" as plan
participant "Schedule Snapshot\n[Component: schedule_snapshot.pl]" as snapshot
participant "Schedule Replan\n[Component: schedule_replan.pl]" as replan
participant "Heuristic Interface\n[Component: schedule_heuristic.pl]" as interface
participant "Heuristic\n[Closure]" as heuristic
participant "Schedule Model\n[Component: schedule_model.pl]" as model
end box

caller -> plan : plan_schedule(Body, Result)
plan -> plan : algorithm_request(Body, Algorithm, Parameters)
plan -> snapshot : instance_from_request(Body, Instance, Info)
snapshot --> plan : Instance, pizzas in acceptance order
plan -> replan : replan_request/2, protection/3
replan --> plan : none, or deadlines and stable sequence
plan -> interface : heuristic_problem(Instance, Protection, Problem)
interface -> model : prepare(Instance, Prepared)
model --> interface : resources and busy periods
interface --> plan : Problem
plan -> interface : run_heuristic(Heuristic, Problem, Solution)
interface -> heuristic : call(Problem, Sequence, Search)
loop Each candidate, if the heuristic compares some
  heuristic -> interface : evaluate_sequence(Problem, Candidate, Evaluation)
  interface -> model : decode_prepared/3, schedule_key/3
  model --> interface : schedule and key
  interface --> heuristic : Evaluation
end
heuristic --> interface : Sequence, Search
interface -> interface : check_permutation/2
interface -> model : decode_prepared/3, schedule_key/3
model --> interface : schedule and key
opt An accepted order would be delayed
  interface -> model : decode_prepared(Prepared, StableSequence, Schedule)
  model --> interface : schedule
end
interface --> plan : solution(Sequence, Schedule, Search)
plan -> model : check_schedule/3, schedule_metrics/3
model --> plan : no problems, metrics
plan --> caller : Result (contract 1.1)
@enduml
```

After each `decode_prepared/3`, the Heuristic Interface closes the readiness gaps with `readiness_gap.pl`. That call is drawn in [Readiness-Gap Post-Optimization](./readiness-gap.md#the-same-step-in-every-method), and not here, to keep the diagram short.

`plan_with_heuristic/4` starts at step 3 with a closure given by the caller. Only the tests use it.

## Selection by name

`algorithm_request/3` compares the text of the request with a fixed list and takes the closure from the code. The text never becomes an atom, a term or a goal.

| `algorithm.name` | `algorithm.parameters` | Closure |
| ---------------- | ---------------------- | ------- |
| `constructive` | None | `constructive` |
| `insertion-local-search` | `maxEvaluations`: integer from 1 to 1,000,000, default 20,000. `timeLimitSeconds`: from 1 to 300, default 10 | `insertion_local_search([max_evaluations(M), time_limit(L)])` |
| `best-of-both` | The same as `insertion-local-search` | `best_of_both([max_evaluations(M), time_limit(L)])` |

- **Two budgets.** The first one to end stops the search. The time limit keeps the answer inside the timeout of the back end. With the evaluations alone, the result is reproducible; when the time ends first, it depends on the speed of the machine.
- **Two validations.** The back end rejects the request before reading any data (`scheduleAlgorithmSchema`), and the AI Scheduling Module validates it again. The plans that are saved (`POST /preparation-plans` and the amendments) accept at most 30 s, the time reserved for the calculation.

```plantuml
@startuml
title AI12.4 - Outcome of a Request with a Heuristic
start
if (Name and parameters in the allow-list?) then (no)
  :400 VALIDATION_ERROR
with every problem;
  stop
else (yes)
endif
if (AI Scheduling Module available?) then (no)
  :503 AI_SERVICE_UNAVAILABLE;
  stop
else (yes)
endif
if (Snapshot valid and complete?) then (no)
  :422 AI_INVALID_DATA;
  stop
else (yes)
endif
if (Answer before the timeout?) then (no)
  :504 AI_SERVICE_TIMEOUT;
  stop
else (yes)
endif
if (Work without a resource?) then (yes)
  :200 with feasible: false
and the blocked work;
  stop
else (no)
endif
if (Budget ended first?) then (yes)
  :200 with the best plan found and
the warning search_budget_exhausted;
  stop
else (no)
endif
:200 with the plan;
stop
@enduml
```

A plan with blocked work can also carry the budget warning. A heuristic always evaluates at least one sequence, so it never answers 422 `AI_SEARCH_BUDGET_EXHAUSTED`, which belongs to `exhaustive`. An infeasible plan is shown but cannot be saved (`PLAN_INFEASIBLE`).

## Evaluation

```plantuml
@startuml
title AI12.1 - better_evaluation(A, B)
start
if (Only one delays an accepted order?) then (yes)
  :Better: the one that does not;
  stop
else (no)
endif
if (Different number of blocked activities?) then (yes)
  :Better: the one with fewer;
  stop
else (no)
endif
if (Different total waiting?) then (yes)
  :Better: the smaller;
  stop
else (no)
endif
if (Different total readiness gap?) then (yes)
  :Better: the smaller;
  stop
else (no)
endif
:Tie: neither is better,
the first one found is kept;
stop
@enduml
```

- **Objective.** Σ table waiting, then Σ readiness gap. The first two steps only matter when replanning (AI08) or when a resource never becomes available again.
- **Same key as AI10.** `schedule_key/3` was private to `exhaustive.pl` and moved to the model, so there is one definition.
- **Partial sequences.** The totals only count the groups that already have a pizza ready. Only sequences of the same pizzas can be compared.

## Ties

| Order | Field | Source |
| ----: | ----- | ------ |
| 1 | Confirmation time | `confirmedAt` of the group, in seconds from the origin |
| 2 | Acceptance sequence | Position in the instance, which follows `acceptanceSeq` |
| 3 | Pizza id | Safeguard: the position is already unique |

- The result of `sort_pizzas/4` does not depend on the order of its input.
- Two sequences with the same key are a tie too: the first one found is kept.
- When replanning, the problem still receives the acceptance order, so the ties do not depend on the previous plan.

## Rules

- **Accepted orders.** A sequence that delays an accepted order is replaced by the stable sequence, which always meets the deadlines, and `search.protectionFallback` is `true`.
- **Invalid answers.** No answer, or a sequence that is not a permutation of the pizzas, is `heuristic_failure(no_answer | not_a_permutation)`, never a plan.
- **Same decoder limits.** The best sequence is the best under this decoder and the post-optimization of the gaps, not the global optimum ([AI10, section 5](../../ai-report/ai10-exhaustive-oven-sequencing.md#5-best-permutation-under-a-fixed-decoder-vs-the-global-optimum)).

## Tests

`ai-scheduling/test/schedule_heuristic.plt`, included in `./run-tests.sh`:

| Suite | Checks |
| ----- | ------ |
| `heuristic_decoder` | Same schedules as `decode/3` with the gaps closed, every sequence feasible with several slots, busy periods and started work, partial sequence, invalid instance |
| `heuristic_evaluator` | Hand-calculated objective, order of the criteria, blocked work, same minimum as the exhaustive search over 720 sequences |
| `heuristic_ties` | The three fields of the tie, and every input order giving the same result |
| `heuristic_run` | One pizza, nothing to sequence, repeated runs, invalid answers, protection of the accepted orders |
| `heuristic_plan` | Whole result equal to the baseline for the same sequence, started work, replanning |

### Properties common to every heuristic

`ai-scheduling/test/heuristics.plt` runs both heuristics on the same 67 instances: seven written by hand (one pizza, ties, one employee, one oven slot, both, busy periods, and an employee and an oven that never work again) and 60 generated from a seed, with 1 to 9 pizzas, 1 to 3 employees and 1 to 3 ovens. The insertion heuristic has a budget of 400 evaluations.

| Property | How it is checked |
| -------- | ----------------- |
| Feasibility | Every pizza once, and `check_schedule/3` finds no problem |
| Precedence | Assembly after the release, cooking after the assembly |
| Capacity | One activity at a time in each employee and oven slot, outside their busy periods |
| Durations | The assembly and cooking times are those of the instance |
| Table membership | Each activity keeps the table of its pizza |
| Determinism | Two runs give the same sequence and schedule |
| Bound | Never better than the exhaustive search, on the generated instances with 2 to 6 pizzas |

The first six properties of the suite are calculated from the instance and the schedule, without the decoder or `check_schedule/3`, so an error in the shared model cannot hide itself. `heuristic_edge_cases` adds the exact result of one pizza, ties that do not depend on the identifiers, and work without any oven, reported as blocked.

A new heuristic is added to these tests with one `heuristic/1` fact.

The selection by name is tested in:

| Where | Checks |
| ----- | ------ |
| `ai-scheduling/test/schedule_plan.plt`, `schedule_api.plt`, `schedule_service.plt` | Allow-list, text that looks like a goal, limits, defaults, budget reaching the search, blocked work, both names over HTTP |
| `backend/test` (Node.js with mocks) | Validation in the proposal, the generation, the amendments and the special pizza simulation, effective parameters, timeout, OpenAPI. `ai-service.client.schedule.test.js`: an infeasible plan is an answer; 422 `AI_INVALID_DATA`, 504 `AI_SERVICE_TIMEOUT` and 503 `AI_SERVICE_UNAVAILABLE` with its reason |
| `backend/test-flows/planning-schedule-test-flow.http` | Requests 3.5 to 3.7 (plans) and 4.3.1 and 4.3.2 (400) |

The tests of the page are listed in [Choice of the method](../planning-viewer-integration/README.md#choice-of-the-method-ai12).
