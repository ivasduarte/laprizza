# AI12.11 - Independent Schedule Validator

`ai-scheduling/schedule_validator.pl` checks a plan without using any code of the planner. It receives the request and the result, as JSON of the [Scheduling Contract](./schedule-contract.md), and returns every rule that the plan breaks. A valid plan gives an empty list.

The service already has `check_schedule/3`, which stops an infeasible plan before the answer. It uses the durations and calendars that the planner calculated, so a mistake in those values is invisible to it. The validator reads everything again from the request.

## Component diagram

```plantuml
@startuml
!pragma layout smetana
title AI12.11 - Independent Schedule Validator - C4 Component, Level 3 (Logical View)
skinparam componentStyle rectangle
skinparam shadowing false

rectangle "AI Scheduling Module\n[Container: SWI-Prolog]" as ai {
  component "**Validator Tests**\n[Component: schedule_validator.plt]" as tests
  component "**Schedule Plan**\n[Component: schedule_plan.pl]" as plan
  component "**Benchmark Datasets**\n[Component: benchmark_datasets.pl]" as datasets
  component "**Schedule Validator**\n[Component: schedule_validator.pl]" as validator
  interface " " as iPlan
  interface " " as iDatasets
  interface " " as iValidator
}

tests --( iPlan
iPlan -- plan : plan_schedule
tests --( iDatasets
iDatasets -- datasets : dataset,\nbenchmark_dataset
tests --( iValidator
iValidator -- validator : validate_schedule
@enduml
```

The validator needs no component of the project. A test reads its source and fails if it imports anything that is not a library of SWI-Prolog. The service does not load it.

## Rules

| Group | What must be true | Violations |
| ----- | ----------------- | ---------- |
| Coverage | Each pizza of the request has one activity, in its own table, and the dispatch sequence has the same pizzas | `pizza_missing`, `pizza_repeated`, `pizza_unknown`, `wrong_group`, `malformed_activity`, `wrong_dispatch_sequence` |
| Durations | Planned times follow the timing rule and the components of the pizza | `wrong_duration` |
| Precedence | Assembly starts after the release, cooking starts after the assembly ends, and nothing is planned before the origin | `before_release`, `cooking_before_assembly_end`, `cooking_in_the_past` |
| Resources | The employee, oven and slot exist and are available during the whole activity | `unknown_resource`, `unknown_slot`, `resource_unavailable` |
| Overlaps | An employee, or an oven slot, has one planned pizza at a time | `overlap` |
| Started work | It keeps its resource, times and state | `started_work_changed`, `wrong_state` |
| Blocked work | It has no activity, and no resource of that type is usable after the last change | `blocked_with_activity`, `blocked_without_reason`, `wrong_feasible` |
| Values | Tables and objective are the ones calculated from the activities, and a protected table finishes by its deadline | `table_missing`, `table_unknown`, `wrong_table`, `wrong_objective`, `deadline_missed` |

- **Availability** is calculated in another way. The planner builds a calendar of busy periods for each slot. The validator asks how many slots are usable when the activity starts and at each change during it. Slot K needs K usable slots.
- **Slot capacity** follows from two rules: a slot has one pizza at a time, and slot K must be usable. A separate count would reject correct plans, because a started pizza stays in its slot when the capacity is reduced.
- **Two started activities may overlap.** They are recorded facts, with times rounded outwards.

## Use

```bash
cd ai-scheduling
swipl -g "validate_file('fixtures/schedule-example.json')" -t halt schedule_validator.pl
```

The file has `request`, `snapshot` and `result`. The command prints `valid`, or one violation per line with an exit code that is not 0.

## Tests

`test/schedule_validator.plt` and one test in `test/schedule_scenarios.plt`:

- **Valid plans:** the contract example with the four algorithms, the six replanning cases with the four algorithms, and assemblies already started.
- **Datasets:** the 35 of [Benchmark Datasets](./benchmark-datasets.md) with the acceptance order, the constructive rule and the insertion (300 sequences), and the ones up to 6 pizzas also with the exhaustive search.
- **Wrong plans:** each violation has a test that changes one part of a valid plan.

The validator was also tried on copies of the planner with one mistake each. It found the five below, and `check_schedule/3`, still active, stopped none of them:

| Mistake in the copy | Violation |
| ------------------- | --------- |
| Cooking time counts every dough unit, not only the ones above the first | `wrong_duration` |
| Closing intervals ignored | `resource_unavailable` |
| Future availability changes ignored | `resource_unavailable` |
| Waiting counted from the origin, not from the confirmation | `wrong_table`, `wrong_objective` |
| End of a started assembly rounded down | `started_work_changed` |

## Limits

- It says if a plan is feasible, not if it is good.
- It checks that a protected table meets the deadline in the result, but not how that deadline was calculated, which needs the decoder.
- The request must be valid. The service already rejects invalid ones.
