# Best of Both Heuristics (AI12.13)

| Attribute | Value |
| --------- | ----- |
| C4 views | Component, Level 3 (Logical View) and Dynamic, Level 3 (Process View) |
| Container | AI Scheduling Module |
| Code | `ai-scheduling/best_of_both.pl`: `best_of_both/4` |
| Interface | [Heuristic Interface](./heuristic-interface.md): `run_heuristic(best_of_both(Options), Problem, Solution)` |
| Name in the request | `best-of-both` |
| Options | The budget of the insertion: `max_evaluations(N)` and `time_limit(Seconds)`. A request always sets both: `maxEvaluations` (default 20000) and `timeLimitSeconds` (default 10) |
| Search report | `{ status, evaluated, improvements, winner, tie, candidates }` |

The method runs the [Constructive Heuristic](./constructive-heuristic.md) and the [Insertion with Local Search](./insertion-heuristic.md) with the same problem, returns the better plan and records which one won.

## Decision rule

1. Run the constructive rule, and then the insertion. Neither uses the answer of the other.
2. Compare the two plans with [`better_evaluation/2`](./heuristic-interface.md#evaluation), the objective of every method.
3. Keep the insertion only when it is strictly better. With equal values, the constructive plan is kept.

```plantuml
@startuml
title AI12.13 - Best of both heuristics
start
:Run the constructive rule;
:Run the insertion with local search,
within the budget;
if (Insertion strictly better?) then (yes)
  :winner = insertion-local-search
tie = false;
else (no)
  if (Constructive strictly better?) then (yes)
    :winner = constructive
tie = false;
  else (no)
    :winner = constructive
tie = true;
  endif
endif
:Return the plan of the winner
and the values of both;
stop
@enduml
```

- **Never worse than either.** This holds for the same `maxEvaluations`. When the time limit ends first, the insertion can evaluate more or fewer sequences in each run.
- **Replanning.** Each heuristic runs through `run_heuristic/3`, so a sequence that delays an accepted order is replaced by the stable sequence before the comparison.
- **Time.** It is the sum of the two. The constructive rule adds one evaluation.

## Components

```plantuml
@startuml
!pragma layout smetana
title AI12.13 - Best of Both - C4 Component, Level 3 (Logical View)
left to right direction
skinparam componentStyle rectangle
skinparam shadowing false

rectangle "AI Scheduling Module\n[Container: SWI-Prolog]" as ai {
  component "**Schedule Plan**\n[Component: schedule_plan.pl]" as plan
  component "**Best of Both**\n[Component: best_of_both.pl]" as best
  component "**Constructive Heuristic**\n[Component: constructive.pl]" as constructive
  component "**Insertion Heuristic**\n[Component: insertion.pl]" as insertion
  component "**Heuristic Interface**\n[Component: schedule_heuristic.pl]" as heuristic
  interface " " as iBest
  interface " " as iConstructive
  interface " " as iInsertion
  interface " " as iShared
}

plan --( iBest
iBest -- best : best_of_both
best --( iConstructive
iConstructive -- constructive : constructive
best --( iInsertion
iInsertion -- insertion : insertion_local_search
best --( iShared
iShared -- heuristic : run_heuristic,\nevaluate_sequence,\nbetter_evaluation
@enduml
```

The diagram leaves out what the other components use, drawn in [Heuristic Interface](./heuristic-interface.md#components).

## Sequence

```plantuml
@startuml
title AI12.13 - Run Both and Keep the Better - C4 Dynamic, Level 3 (Process View)
autonumber
box "AI Scheduling Module [Container: SWI-Prolog]"
participant "Schedule Plan\n[Component: schedule_plan.pl]" as plan
participant "Heuristic Interface\n[Component: schedule_heuristic.pl]" as interface
participant "Best of Both\n[Component: best_of_both.pl]" as best
participant "Constructive Heuristic\n[Component: constructive.pl]" as constructive
participant "Insertion Heuristic\n[Component: insertion.pl]" as insertion
end box

plan -> interface : run_heuristic(best_of_both(Options), Problem, Solution)
interface -> best : best_of_both(Options, Problem, Sequence, Search)
best -> interface : run_heuristic(constructive, Problem, First)
interface -> constructive : constructive(Problem, Sequence, Search)
constructive --> interface : Sequence, Search
interface --> best : First
best -> interface : evaluate_sequence/3
interface --> best : Evaluation1
best -> interface : run_heuristic(insertion_local_search(Options), Problem, Second)
interface -> insertion : insertion_local_search(Options, Problem, Sequence, Search)
insertion --> interface : Sequence, Search
interface --> best : Second
best -> interface : evaluate_sequence/3
interface --> best : Evaluation2
best -> interface : better_evaluation(Evaluation2, Evaluation1)
interface --> best : true or false
best --> interface : Sequence of the winner, Search
interface --> plan : solution(Sequence, Schedule, Search)
@enduml
```

## Search report

| Field | Value |
| ----- | ----- |
| `status` | `budget_exhausted` when the budget of the insertion ended, otherwise `complete` |
| `evaluated` | Sequences evaluated by the two |
| `improvements` | Replacements made by the local search |
| `winner` | `constructive` or `insertion-local-search` |
| `tie` | `true` when both plans have the same total waiting and readiness gap |
| `candidates[]` | One entry for each heuristic, in the order they run: `name`, `totalWaitingSeconds`, `totalReadinessGapSeconds` (`null` when some work is blocked), `status`, `evaluated` and, only when true, `protectionFallback` |
| `protectionFallback` | Only when true: the plan of the winner is the stable sequence |

The page shows the winner and the totals of both ([Choice of the method](../planning-viewer-integration/README.md#choice-of-the-method-ai12)).

## Which heuristic wins

From the results of the [comparison](./heuristic-comparison.md) and of the [scalability experiments](./heuristic-scalability.md), with the default number of evaluations:

| Datasets | Insertion wins | Constructive wins | Equal |
| -------- | --: | --: | --: |
| 23 small, 4 to 9 pizzas | 19 | 1 | 3 |
| 12 large, 20 to 200 pizzas | 12 | 0 | 0 |

The constructive rule wins in `small-n9-s3`: 1020 s of waiting against 1026 s. The mode therefore changes little in these datasets, and its cost is also small: less than 1 ms with 200 pizzas.

The table is calculated from the CSV files by `winners/2` (`benchmark/benchmark_summary.pl`) and is also in `benchmark/summary.md`, by number of pizzas. The mode is not a separate method in the experiments, because it would only repeat the measurements of the other two. A test runs it in the 26 datasets with up to 20 pizzas and checks that it finds the same winners.

## Tests

- `ai-scheduling/test/best_of_both.plt`: a dataset won by each heuristic, equal values, a tie in the waiting decided by the gap, the budget, blocked work, protected orders, and never worse than either in the small and medium datasets.
- `ai-scheduling/test/heuristics.plt`, `schedule_plan.plt`, `schedule_service.plt`, `schedule_scenarios.plt`, `schedule_validator.plt`: the properties of every heuristic, the request by name, the HTTP route and the independent validator.
- Back end: the name and the budget in the Joi and OpenAPI tests. Front end: the methods, the winner and the texts in both languages, and `test/e2e/ai12-method-selection.spec.js`.
- Test flows: `planning-schedule-test-flow.http` (3.8) and `planning-viewer-test-flow.http` (4.10).
