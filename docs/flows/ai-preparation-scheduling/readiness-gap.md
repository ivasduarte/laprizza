# Readiness-Gap Post-Optimization (AI12.15)

| Attribute | Value |
| --------- | ----- |
| C4 view | Component, Level 3 (Logical View) and Dynamic, Level 3 (Process View) |
| Container | AI Scheduling Module |
| Code | `ai-scheduling/readiness_gap.pl`: `close_readiness_gaps/4`, `decode_closing_gaps/4`, `improving_schedule/6` |
| Used by | Every method: `baseline`, `exhaustive`, `constructive`, `insertion-local-search`, `best-of-both` |
| ADR | [ADR-0076](../../adr/0076-readiness-gap-post-optimization-in-every-evaluation.md) |

The decoder starts every cooking as early as possible, so the first pizza of a table can be ready long before the last one. This step starts some cookings later, only when that makes the total readiness gap smaller. The total waiting stays the same.

The request and the result of a plan have the same fields as before. Only the cooking times and the readiness gaps change.

## Rule

`Last(g)` is the time the last pizza of table g is ready.

1. **Latest end of each cooking.** Each oven slot is read from the end to the beginning. A cooking ends at most at `Last(g)` and before the next cooking of the slot starts, and never overlaps a busy period.
2. **Target of each table.** The smallest latest end of its pizzas. A pizza already cooked or in the oven counts with its real end, which does not move.
3. **New times.** Each slot is read from the beginning to the end. A cooking moves only what is needed to end at the target, or to leave the slot free for one that moved.

```plantuml
@startuml
title AI12.15 - close_readiness_gaps(Schedule)
start
if (Blocked work, or no table with a gap?) then (yes)
  :Keep the schedule;
  stop
else (no)
endif
:Calculate the latest end of each cooking,
from the end to the beginning of each slot;
:Target of each table = smallest latest end
of its planned and started pizzas;
if (Some target is after the first ready time?) then (yes)
  :Move each cooking only what is needed,
from the beginning to the end of each slot;
  :Return the new schedule;
else (no)
  :Keep the schedule;
endif
stop
@enduml
```

| Never changes | Consequence |
| ------------- | ----------- |
| The assemblies | The work of the employees is the same |
| The oven slot of each pizza and the order in each slot | No new conflict is possible |
| The time the last pizza of each table is ready | The total waiting is the same, and the ready times promised to accepted orders are kept |

## Worked example

Baseline plan of `schedule-example.json`, table M07 (`waiting = 153 s`):

| Pizza | Assembly | Oven / slot | Cooking before | Cooking after |
| ----- | -------- | ----------- | -------------- | ------------- |
| `ord-0001-0-0` | 0 to 55 | oven-1 / 1 | 55 to 135 | 73 to 153 |
| `ord-0001-1-0` | 0 to 63 | oven-1 / 2 | 63 to 153 | 63 to 153 |

The gap of the table goes from 18 s to 0 s, and the total of the plan from 52 s to 34 s. The other 34 s belong to table M03, whose pizzas had already started. The total waiting stays at 439 s.

## The same step in every method

The step runs inside the evaluation of each sequence, not only on the plan that is returned. If only the final plan had it, the exhaustive search would choose with the old gaps, and a heuristic could show a smaller gap than the "best" one.

The step never changes the waiting. When the waiting of a sequence is already worse than the best one found, the step cannot help and is skipped (`improving_schedule/6`, used by `better_sequence/4` and by the exhaustive search).

```plantuml
@startuml
!pragma layout smetana
title AI12.15 - Readiness-Gap Post-Optimization - C4 Component, Level 3 (Logical View)
left to right direction
skinparam componentStyle rectangle
skinparam shadowing false

rectangle "AI Scheduling Module\n[Container: SWI-Prolog]" as ai {
  component "**Schedule Plan**\n[Component: schedule_plan.pl]" as plan
  component "**Heuristic Interface**\n[Component: schedule_heuristic.pl]" as heuristic
  component "**Exhaustive Search**\n[Component: exhaustive.pl]" as search
  component "**Readiness Gap**\n[Component: readiness_gap.pl]" as gap
  component "**Schedule Model**\n[Component: schedule_model.pl]" as model
  interface " " as iGap
  interface " " as iModel
}

plan --( iGap
heuristic --( iGap
search --( iGap
iGap -- gap : decode_closing_gaps,\nimproving_schedule
gap --( iModel
iModel -- model : decode_prepared, schedule_key,\ngroup_ready_times, earliest_start
@enduml
```

```plantuml
@startuml
title AI12.15 - Compare One Sequence - C4 Dynamic, Level 3 (Process View)
autonumber
box "AI Scheduling Module [Container: SWI-Prolog]"
participant "Insertion Heuristic\n[Component: insertion.pl]" as insertion
participant "Heuristic Interface\n[Component: schedule_heuristic.pl]" as interface
participant "Readiness Gap\n[Component: readiness_gap.pl]" as gap
participant "Schedule Model\n[Component: schedule_model.pl]" as model
end box

insertion -> interface : better_sequence(Problem, Sequence, Best, Evaluation)
interface -> model : decode_prepared(Prepared, Sequence, Schedule0)
model --> interface : schedule of the decoder
interface -> gap : improving_schedule(Prepared, Groups, Schedule0, BestKey, Key, Schedule)
gap -> model : schedule_key(Groups, Schedule0, Key0)
model --> gap : total waiting
alt The waiting is already worse
  gap --> interface : false
  interface --> insertion : false
else It can still be better
  gap -> gap : close_readiness_gaps/4
  gap -> model : schedule_key(Groups, Schedule, Key)
  model --> gap : key with the new gap
  gap --> interface : true only if strictly better
  interface --> insertion : Evaluation, or false
end
@enduml
```

## Guarantees and limits

- **Smallest gap for that sequence.** The latest ends are the largest ones possible at the same time, so no other delay gives a smaller gap to any table without changing the slots, the order or the waiting. A test compares the result with every possible delay in 150 small cases.
- **Nothing moves without a reason.** Without a smaller gap the schedule is the one of the decoder.
- **Not the global optimum.** The step does not change the slot of a pizza, the order in a slot or the assemblies.
- **The gap is not always 0.** It stays when the pizza is already in the oven, or when the next pizza of the slot cannot wait.
- **A pizza can wait between assembly and oven.** Its `cooking.startOffset` is then after its `assembly.endOffset`. The 3D viewer already showed this state ("waiting for the oven").
- **Replanning can open a gap again.** A new pizza can need the slot during a delay. The ready time of the accepted table is still kept, but not its gap: in the `newWork` case of `scenario-replanning.json`, the gap of the accepted table goes from 0 to 18 s.
- **AI10 is not affected.** Its benchmark measures the enumeration alone and uses `close_gaps(false)`, so its results are still valid.

**Cost:** O(N log N) for N pizzas, without busy periods.

## Results

Same datasets and methods as before the step. In the first 23 datasets the waiting of every method is the same.

| Method | Datasets | Mean gap before (s) | Mean gap after (s) | Datasets with gap 0 |
| ------ | -------- | --: | --: | --: |
| Exhaustive | 23, 4 to 9 pizzas | 61.7 | 31.9 | 7 |
| Acceptance order | 23, 4 to 9 pizzas | 77.0 | 32.5 | 8 |
| Constructive | 23, 4 to 9 pizzas | 71.1 | 26.9 | 7 |
| Insertion with local search | 23, 4 to 9 pizzas | 71.4 | 41.4 | 7 |

With more pizzas the slots have little free time, so there is less to gain. With 200 pizzas the mean gap goes from 3,526 to 3,396 s in the acceptance order, and from 1,971 to 1,969 s in the constructive rule.

The insertion compares more sequences as equal or better than before, so it can follow another path. From 20 pizzas on, its waiting changed in 7 of the 12 datasets: lower in 6 and higher in `large-n50-s3` (9,619 to 10,065 s). A lower waiting can also bring a larger gap (`large-n100-s2`: 38,495 to 37,661 s of waiting, 1,814 to 9,292 s of gap), because the waiting comes first.

The times are in [Scalability of the Heuristics](./heuristic-scalability.md).

## Tests

- `ai-scheduling/test/readiness_gap.plt` (13 tests): the rule by hand, busy periods, the next pizza of the slot, started and blocked work, the comparison with every possible delay, the skipped step giving the same answer, and the exhaustive search equal to the best of all the sequences with the gaps closed.
- `schedule_scenarios.plt`, `schedule_plan.plt`, `schedule_service.plt`, `schedule_validator.plt`: the new values of the fixtures, in every method and through the HTTP route.
- Front end: the plan details, the tracking of a pizza and the playback read the new example, with a pizza that waits for the oven.
- Test flows: `planning-schedule-test-flow.http` (3.10). A gap is only accepted when the first pizza had already started or its slot is needed right after it.
