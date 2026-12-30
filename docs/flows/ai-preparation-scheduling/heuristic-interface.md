# Heuristic Interface (AI12.1)

| Attribute | Value |
| --------- | ----- |
| C4 views | Component, Level 3 (Logical View) and Dynamic, Level 3 (Process View) |
| Container | AI Scheduling Module |
| Code | `ai-scheduling/schedule_heuristic.pl`; `plan_with_heuristic/4` in `schedule_plan.pl`; `schedule_key/3` and `schedule_key_better/2` in `schedule_model.pl` |
| Input | The request of the [Scheduling Contract](./schedule-contract.md): snapshot and resources |
| Output | The result of the same contract (version 1.1) |
| Errors | Those of a plan, plus `heuristic_failure(Reason)`, an internal error |

A heuristic only decides the order of the pizzas. The instance, the decoder, the objective and the ties are shared, so the heuristics and the exhaustive search are compared on the same rules.

**Current state.** The [Constructive Heuristic](./constructive-heuristic.md) (AI12.2) and the [Insertion with Local Search](./insertion-heuristic.md) (AI12.3) use the interface. None can be requested by name yet (AI12.4). `POST /service/schedule` still accepts only `baseline` and `exhaustive`.

## Components

```plantuml
@startuml
!pragma layout smetana
title AI12.1 - Heuristic Interface - C4 Component, Level 3 (Logical View)
left to right direction
skinparam componentStyle rectangle
skinparam shadowing false

rectangle "AI Scheduling Module\n[Container: SWI-Prolog]" as ai {
  component "**Schedule Plan**\n[Component: schedule_plan.pl]" as plan
  component "**Heuristic Interface**\n[Component: schedule_heuristic.pl]" as heuristic
  component "**Exhaustive Search**\n[Component: exhaustive.pl]" as search
  component "**Schedule Snapshot**\n[Component: schedule_snapshot.pl]" as snapshot
  component "**Schedule Replan**\n[Component: schedule_replan.pl]" as replan
  component "**Schedule Model**\n[Component: schedule_model.pl]" as model
  interface " " as iHeuristic
  interface " " as iSearch
  interface " " as iSnapshot
  interface " " as iProtection
  interface " " as iDeadlines
  interface " " as iModel
}

plan --( iHeuristic
iHeuristic -- heuristic : heuristic_problem,\nrun_heuristic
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
| `decode_sequence(+Problem, +Sequence, -Schedule)` | Decoder of AI07. Also accepts a partial sequence |
| `evaluate_sequence(+Problem, +Sequence, -Evaluation)` | Decodes and calculates the key |
| `better_evaluation(+A, +B)` | Succeeds only when A is strictly better |
| `tie_key/3`, `sort_pizzas(+Problem, :Rule, +Pizzas, -Sorted)` | Sorts by the rule of the heuristic, then by the tie key |
| `run_heuristic(:Heuristic, +Problem, -solution(Sequence, Schedule, Search))` | Runs, checks and decodes |

## Sequence

```plantuml
@startuml
title AI12.1 - Plan with a Heuristic - C4 Dynamic, Level 3 (Process View)
autonumber
participant "Caller\n[tests; Schedule API in AI12.4]" as caller
box "AI Scheduling Module [Container: SWI-Prolog]"
participant "Schedule Plan\n[Component: schedule_plan.pl]" as plan
participant "Schedule Snapshot\n[Component: schedule_snapshot.pl]" as snapshot
participant "Schedule Replan\n[Component: schedule_replan.pl]" as replan
participant "Heuristic Interface\n[Component: schedule_heuristic.pl]" as interface
participant "Heuristic\n[Closure]" as heuristic
participant "Schedule Model\n[Component: schedule_model.pl]" as model
end box

caller -> plan : plan_with_heuristic(Body, Algorithm, Heuristic, Result)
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
- **Same decoder limits.** The best sequence is the best under this decoder, not the global optimum ([AI10, section 5](../../ai-report/ai10-exhaustive-oven-sequencing.md#5-best-permutation-under-a-fixed-decoder-vs-the-global-optimum)).

## Tests

`ai-scheduling/test/schedule_heuristic.plt`, included in `./run-tests.sh`:

| Suite | Checks |
| ----- | ------ |
| `heuristic_decoder` | Same schedules as `decode/3`, every sequence feasible with several slots, busy periods and started work, partial sequence, invalid instance |
| `heuristic_evaluator` | Hand-calculated objective, order of the criteria, blocked work, same minimum as the exhaustive search over 720 sequences |
| `heuristic_ties` | The three fields of the tie, and every input order giving the same result |
| `heuristic_run` | One pizza, nothing to sequence, repeated runs, invalid answers, protection of the accepted orders |
| `heuristic_plan` | Whole result equal to the baseline for the same sequence, started work, replanning, heuristic names still rejected |

There is no new HTTP behaviour, so the test flows and the E2E tests belong to AI12.4 and AI12.5.
