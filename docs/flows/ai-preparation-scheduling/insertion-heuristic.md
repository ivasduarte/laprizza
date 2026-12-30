# Insertion with Local Search (AI12.3)

| Attribute | Value |
| --------- | ----- |
| C4 view | Dynamic, Level 3 (Process View) |
| Container | AI Scheduling Module |
| Code | `ai-scheduling/insertion.pl`: `insertion_local_search/4`, `neighbour/2` |
| Interface | [Heuristic Interface](./heuristic-interface.md): `run_heuristic(insertion_local_search(Options), Problem, Solution)` |
| Name in the request | `insertion-local-search` |
| Options | `max_evaluations(N)`, default 20000; `time_limit(Seconds)`, none by default. A request always sets both: `maxEvaluations` (default 20000) and `timeLimitSeconds` (default 10) |
| Search report | `{ status: "local_optimum" \| "budget_exhausted", evaluated, improvements }` |

The heuristic builds a sequence by inserting one pizza at a time and then improves it with small changes. It is requested with `algorithm.name: "insertion-local-search"` ([Selection by name](./heuristic-interface.md#selection-by-name)).

## Decision rule

1. **Start.** The acceptance order or, when replanning (AI08), the stable sequence. It is always evaluated.
2. **Construction.** The pizzas are taken in the order of the start. Each one is tried in every position of the partial sequence and stays in the best one.
3. **Choice.** The better of the start and the built sequence goes to the local search.
4. **Local search.** The first neighbour that is strictly better replaces the sequence, and the search starts again from it.

"Better" is always the order of [`better_evaluation/2`](./heuristic-interface.md#evaluation), checked with `better_sequence/4`. On a tie, the first sequence found is kept. The positions of an insertion are tried from the end to the beginning, so equal positions keep the order of the start.

| Neighbourhood | Change | Neighbours for N pizzas |
| ------------- | ------ | ----------------------: |
| Swap | Two pizzas exchange positions | N(N − 1) / 2 |
| Move | One pizza goes two or more positions earlier or later | (N − 1)(N − 2) |

A move of one position is a swap of adjacent pizzas, so it is not repeated.

```plantuml
@startuml
title AI12.3 - Insertion construction with local search
start
:Evaluate the start sequence;
while (Pizzas to insert and budget left?) is (yes)
  :Try the next pizza in every position;
  :Keep the best position;
endwhile (no)
:Put the pizzas not inserted at the end;
:Keep the better of the start and the built sequence;
while (Budget left and neighbour not tried?) is (yes)
  :Evaluate the next neighbour
(swaps, then moves);
  if (Strictly better?) then (yes)
    :Replace the sequence;
    :Start the neighbours again;
  else (no)
  endif
endwhile (no)
if (All neighbours tried?) then (yes)
  :local_optimum;
else (no)
  :budget_exhausted;
endif
:Return the sequence;
stop
@enduml
```

## Sequence

```plantuml
@startuml
title AI12.3 - Insert and Improve - C4 Dynamic, Level 3 (Process View)
autonumber
box "AI Scheduling Module [Container: SWI-Prolog]"
participant "Schedule Plan\n[Component: schedule_plan.pl]" as plan
participant "Heuristic Interface\n[Component: schedule_heuristic.pl]" as interface
participant "Insertion Heuristic\n[Component: insertion.pl]" as insertion
participant "Schedule Model\n[Component: schedule_model.pl]" as model
end box

plan -> interface : run_heuristic(insertion_local_search(Options), Problem, Solution)
interface -> insertion : insertion_local_search(Options, Problem, Sequence, Search)
insertion -> interface : start_sequence/2, evaluate_sequence/3
interface -> model : decode_prepared/3, schedule_key/3
model --> interface : schedule and key
interface --> insertion : start and its evaluation
loop Each pizza and each position, within the budget
  insertion -> interface : better_sequence(Problem, Partial, Best, Evaluation)
  interface -> model : decode_prepared/3, schedule_key/3
  model --> interface : schedule and key
  interface --> insertion : Evaluation, or false
end
insertion -> interface : better_sequence(Problem, Built, Start, Evaluation)
interface -> model : decode_prepared/3, schedule_key/3
model --> interface : schedule and key
interface --> insertion : Evaluation, or false
loop Each neighbour, until a local optimum or the end of the budget
  insertion -> interface : better_sequence(Problem, Neighbour, Best, Evaluation)
  interface -> model : decode_prepared/3, schedule_key/3
  model --> interface : schedule and key
  interface --> insertion : Evaluation, or false
end
insertion --> interface : Sequence, Search
interface -> model : decode_prepared/3, schedule_key/3
model --> interface : schedule and key
interface --> plan : solution(Sequence, Schedule, Search)
@enduml
```

## Worked example

One employee and one oven slot. Table g1, confirmed at 0 s, has `a` (50 s assembly, 70 s cooking) and `b` (40 s, 60 s). Table g2, confirmed at 10 s, has `c` (30 s, 65 s).

| Step | Sequences (total waiting, total gap) | Kept |
| ---- | ------------------------------------ | ---- |
| Start | `a, b, c` (415, 60) | - |
| Insert `a` | `a` | `a` |
| Insert `b` | `a, b` (180, 60); `b, a` (170, 70) | `b, a` |
| Insert `c` | `b, a, c` (395, 70); `b, c, a` (390, 135); `c, b, a` (330, 70) | `c, b, a` |
| Local search | `c, a, b` (330, 60): same waiting, smaller gap | `c, a, b` |
| Local search | None of the 5 neighbours is better | Local optimum |

It takes 16 evaluations.

## Termination

- **`local_optimum`:** no swap and no move is better. Every replacement is strictly better and the sequences are finite, so the search also ends without a budget.
- **`budget_exhausted`:** the budget ended first. The best sequence found so far is returned. If the construction was not finished, the remaining pizzas go to the end in the order of the start.

| Option | Behaviour |
| ------ | --------- |
| `max_evaluations(N)` | Counts every sequence evaluated, partial ones included. The same budget always gives the same answer |
| `time_limit(Seconds)` | Checked before each evaluation. The answer can depend on the speed of the machine. The built sequence is still evaluated after the time has ended |

## Computational cost

- **Construction:** N(N + 1) / 2 evaluations of partial sequences.
- **Local search:** at most (N − 1)(3N − 4) / 2 evaluations for each replacement and for the last pass (N ≥ 2). The number of replacements is not known in advance, which is why there is a budget.
- **One evaluation:** one decoding, O(N · R) for R resources (employees and oven slots) without busy periods, plus the objective and the [Readiness-Gap Post-Optimization](./readiness-gap.md), O(N log N) each.

## Guarantees and limits

- **Never worse than the start,** whatever the budget. Without replanning, the start is the `baseline` plan.
- **Accepted orders.** The start meets every deadline and a sequence that breaks one is never better, so this heuristic never needs the fallback of the interface.
- **A local optimum is not the best sequence.** In the benchmark instance of AI10 with 8 pizzas it stops at 761 s of total waiting, and the exhaustive search finds 755 s.
- **Large queues need more budget.** With 200 pizzas the construction alone needs 20,100 evaluations, more than the default. In the benchmark instance of AI10 with 200 pizzas, the result (183,530 s) is worse than the one of the [Constructive Heuristic](./constructive-heuristic.md) (160,677 s). All the results are in the [AI12 report](../../ai-report/ai12-scheduling-heuristics.md#5-experiments).

## Tests

`ai-scheduling/test/insertion.plt`, included in `./run-tests.sh`:

| Suite | Checks |
| ----- | ------ |
| `insertion_neighbours` | Every swap and move, their number, no repetitions |
| `insertion_search` | Worked example, local optimum confirmed neighbour by neighbour (2 to 12 pizzas), result between the exhaustive search and the acceptance order (1 to 7), ties, repeated runs, one pizza, nothing to sequence, busy resources |
| `insertion_budget` | Every budget from 1 to 60 evaluations, exact budget, time limit, invalid values |
| `insertion_plan` | Result of the contract, started work, replanning without the fallback |
