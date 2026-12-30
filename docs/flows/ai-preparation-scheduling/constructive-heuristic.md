# Constructive Heuristic (AI12.2)

| Attribute | Value |
| --------- | ----- |
| C4 view | Dynamic, Level 3 (Process View) |
| Container | AI Scheduling Module |
| Code | `ai-scheduling/constructive.pl`: `constructive/3` |
| Interface | [Heuristic Interface](./heuristic-interface.md): `run_heuristic(constructive, Problem, Solution)` |
| Name in the request | `constructive` |
| Parameters | None |
| Search report | `{ status: "complete", evaluated: 1 }` |

The heuristic builds one sequence with a priority rule and never compares alternatives. It is requested with `algorithm.name: "constructive"` ([Selection by name](./heuristic-interface.md#selection-by-name)).

## Decision rule

| Order | Criterion | Reason |
| ----: | --------- | ------ |
| 1 | Table with the shortest estimated remaining work | A table waits until its last pizza is ready, so finishing the short tables early leaves fewer tables waiting |
| 2 | Tie between tables: the smallest [tie key](./heuristic-interface.md#ties) of their pizzas | Deterministic, and it never mixes two tables |
| 3 | Inside a table, the longest cooking time | The long pizza starts cooking earlier, so the pizzas tend to be ready closer to each other |
| 4 | Tie between pizzas: their tie key | Deterministic |

**Estimated remaining work** (`table_work/2`), in seconds, over the pizzas of the table that still have to be sequenced:

`work(table) = Σ (assembly left + cooking)`

- Assembly not started: its whole duration.
- Assembly started (AI08): only what is left after the plan origin, 0 when it has ended.
- Pizzas already in the oven do not count: they are fixed work and are not sequenced.

```plantuml
@startuml
title AI12.2 - Constructive table-priority rule
start
:Read the pizzas still to sequence;
:Calculate the tie key of each pizza;
:Keep the smallest tie key of each table;
:Add the remaining work of each table;
:Sort the pizzas by
1. remaining work of the table, ascending
2. tie key of the table
3. cooking time, descending
4. tie key of the pizza;
:Return the sequence;
stop
@enduml
```

## Sequence

```plantuml
@startuml
title AI12.2 - Build and Decode the Sequence - C4 Dynamic, Level 3 (Process View)
autonumber
box "AI Scheduling Module [Container: SWI-Prolog]"
participant "Schedule Plan\n[Component: schedule_plan.pl]" as plan
participant "Heuristic Interface\n[Component: schedule_heuristic.pl]" as interface
participant "Constructive Heuristic\n[Component: constructive.pl]" as constructive
participant "Schedule Model\n[Component: schedule_model.pl]" as model
end box

plan -> interface : run_heuristic(constructive, Problem, Solution)
interface -> constructive : constructive(Problem, Sequence, Search)
constructive -> interface : problem_pizzas/2, tie_key/3
interface --> constructive : pizzas and tie keys
constructive -> constructive : table_work/2
constructive -> interface : sort_pizzas(Problem, table_priority, Pizzas, Sequence)
interface --> constructive : Sequence
constructive --> interface : Sequence, Search
interface -> model : decode_prepared/3, schedule_key/3
model --> interface : schedule and key
interface --> plan : solution(Sequence, Schedule, Search)
@enduml
```

The checks around the heuristic, including the protection of the accepted orders, are in the [Heuristic Interface](./heuristic-interface.md#sequence).

## Worked example

One employee and one oven slot. Table g1, confirmed at 0 s, has `a` (50 s assembly, 70 s cooking) and `b` (40 s, 60 s). Table g2, confirmed at 10 s, has `c` (30 s, 65 s).

- **Work:** g1 = 50 + 70 + 40 + 60 = 220 s; g2 = 30 + 65 = 95 s. Table g2 goes first.
- **Inside g1:** `a` cooks longer, so it goes before `b`.
- **Sequence:** `c, a, b`.

| Pizza | Assembly | Cooking |
| ----- | -------- | ------- |
| `c` | 10 to 40 | 40 to 105 |
| `a` | 40 to 90 | 105 to 175 |
| `b` | 90 to 130 | 175 to 235 |

Total waiting: 235 + (105 − 10) = 330 s. Total readiness gap: 235 − 175 = 60 s. With g1 first (`a, b, c`) the total waiting is 415 s, with the same gap.

## Termination and cost

- **Termination:** a fixed number of passes over finite lists. There is no search, so it needs no budget and never times out.
- **Sequence:** O(N log N) for N pizzas, from the sorts and the lookups by table.
- **Decoding:** one, O(N · R) for R resources (employees and oven slots) without busy periods. The exhaustive search decodes N! sequences.

## Limits

- **No guarantee of quality.** It can be worse than the acceptance order. In the benchmark instances of AI10 this happens with 6 pizzas (523 s of total waiting against 502 s) and with 8 (779 s against 778 s). All the results are in the [AI12 report](../../ai-report/ai12-scheduling-heuristics.md#5-experiments).
- **The work is an estimate.** It ignores the parallel resources, their availability and the pizzas already in the oven.
- **Release times are not considered.** A short table released later can go first and leave an employee waiting for it.
- **The gap is only a tendency.** Longest cooking first does not guarantee the smallest gap. The [Readiness-Gap Post-Optimization](./readiness-gap.md) then reduces it without changing the sequence.

## Tests

`ai-scheduling/test/constructive.plt`, included in `./run-tests.sh`:

| Suite | Checks |
| ----- | ------ |
| `constructive_rule` | Worked example, work of each table, tables never mixed, each tie, started assembly |
| `constructive_feasibility` | Benchmark instances of 1 to 30, 100 and 200 pizzas, one pizza, nothing to sequence, busy resources, repeated runs, never better than the exhaustive search (1 to 7 pizzas) |
| `constructive_plan` | Result of the contract, with and without started work |
