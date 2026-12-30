# Comparison with the Exhaustive Search (AI12.8)

| Attribute | Value |
| --------- | ----- |
| C4 view | Component, Level 3 (Logical View) |
| Command | `swipl benchmark/ai12_comparison.pl` (from `ai-scheduling/`, about 1 minute) |
| Code | `ai-scheduling/benchmark/heuristic_comparison.pl`, `benchmark_run.pl` and `ai12_comparison.pl` |
| Input | Families `ai10` and `small` of the [Benchmark Datasets](./benchmark-datasets.md), version 1 |
| Result | `benchmark/comparison.md`, `comparison.csv` (one line per dataset and method) and `comparison-tables.csv` (one line per table) |

The comparison measures how far each heuristic is from the best sequence of a complete enumeration. The behaviour with many pizzas is a separate experiment, [Scalability of the Heuristics](./heuristic-scalability.md) (AI12.9).

## Components

```plantuml
@startuml
!pragma layout smetana
title AI12.8 - Comparison with the Exhaustive Search - C4 Component, Level 3 (Logical View)
skinparam componentStyle rectangle
skinparam shadowing false

rectangle "AI Scheduling Module\n[Container: SWI-Prolog]" as ai {
  component "**Comparison Command**\n[Component: ai12_comparison.pl]" as command
  component "**Benchmark Datasets**\n[Component: benchmark_datasets.pl]" as datasets
  component "**Heuristic Comparison**\n[Component: heuristic_comparison.pl]" as comparison
  component "**Benchmark Run**\n[Component: benchmark_run.pl]" as run
  component "**Heuristic Interface**\n[Component: schedule_heuristic.pl]" as heuristic
  component "**Exhaustive Search**\n[Component: exhaustive.pl]" as search
  component "**Schedule Model**\n[Component: schedule_model.pl]" as model
  interface " " as iDatasets
  interface " " as iComparison
  interface " " as iRun
  interface " " as iHeuristic
  interface " " as iSearch
  interface " " as iModel
}

command --( iDatasets
iDatasets -- datasets : benchmark_dataset
command --( iComparison
iComparison -- comparison : compare_instance
comparison --( iRun
iRun -- run : measure, time_stats
comparison --( iHeuristic
iHeuristic -- heuristic : run_heuristic
comparison --( iSearch
iSearch -- search : exhaustive_best
comparison --( iModel
heuristic --( iModel
search --( iModel
iModel -- model : check_schedule,\nschedule_metrics,\ndecode_prepared
@enduml
```

The diagram leaves out the two heuristics, drawn in [Heuristic Interface](./heuristic-interface.md#components), and the use of the environment and version predicates by the command.

## Method

1. Take one dataset. Every method receives the same instance: tables, pizzas, durations, employees and ovens.
2. Enumerate the N! sequences. The best one is the reference.
3. Run the acceptance order (the `baseline` algorithm), the constructive heuristic and the insertion heuristic with its default budget.
4. Check each heuristic schedule with `check_schedule/3`. A schedule with a problem, or better than the enumeration, stops the command: both would be errors in the code.
5. Report the two objectives, each table and the time.

| Measure | Rule |
| ------- | ---- |
| Difference | Method - best enumerated, in seconds, for each objective and each table |
| Percentage | Only of the total waiting. With a zero reference there is no percentage, only the difference |
| Time | Median of 5 measurements after one warm-up run. It includes the preparation of the instance and the decoding. A run under 20 ms is repeated inside each measurement and the time divided |

- The waiting difference is never negative.
- The readiness gap difference can be negative: the gap only decides between sequences with equal waiting.
- The difference of one table can be negative: another sequence can serve that table sooner and the others later.
- The datasets have no replanning, so the stable sequence of the [Heuristic Interface](./heuristic-interface.md) never replaces an answer in these results.

## Gap to best enumerated, not optimality gap

The enumeration finds the best **sequence** for the shared decoder. That is not a proof of the global optimum, because the decoder never keeps an oven slot free for a pizza that comes later.

Example, checked by a test: one table with three pizzas, two employees and two slots. Assembly and cooking are `a` 30 and 120 s, `b` 90 and 90 s, `c` 40 and 60 s. The best of the 6 sequences waits 210 s. A plan with 190 s is feasible: `b` waits 10 s for the slot of `c`, and `a` takes the other slot at 70 s. The decoder never does it, because `b` takes the free slot as soon as it is assembled.

Every sequence, the reference included, already has the [Readiness-Gap Post-Optimization](./readiness-gap.md).

The results therefore say "gap to best enumerated". When the enumeration does not finish within the limit there is no reference, and the dataset is listed apart without differences.

## Why each size can be enumerated

| Pizzas | N! | Sequences evaluated | Mean time of one enumeration (ms) |
| -----: | --: | --: | --: |
| 4 | 24 | 24 | 0.162 |
| 5 | 120 | 120 | 0.669 |
| 6 | 720 | 720 | 4.177 |
| 7 | 5,040 | 5,040 | 32.956 |
| 8 | 40,320 | 40,320 | 295.006 |
| 9 | 362,880 | 362,880 | 2,972.536 |

The number of evaluated sequences is N! in every dataset, so no sequence was left out. With 10 pizzas one enumeration would take about 33 s (estimated), and each dataset needs six.

## Results

Run of 2026-12-30, SWI-Prolog 11.1.2, Apple M5 Pro. Every dataset and table is in `ai-scheduling/benchmark/comparison.md`.

| Method | Equal to the best enumerated | Mean waiting difference (s) | Largest (s) | Mean (%) | Largest (%) |
| ------ | --: | --: | --: | --: | --: |
| Acceptance order | 1 of 23 | 42.2 | 160 | 5.9 | 15.9 |
| Constructive | 3 of 23 | 53.4 | 256 | 8.2 | 34.4 |
| Insertion with local search | 20 of 23 | 2.2 | 26 | 0.3 | 4.2 |

- **Insertion** misses the reference in `ai10-n8` (+6 s), `small-n6-s3` (+26 s) and `small-n9-s3` (+18 s). It stopped in a local optimum in all datasets, never because of the budget. With 9 pizzas it takes 2.0 ms, against 3.0 s of the enumeration.
- **Constructive** takes at most about 0.04 ms, but on average it is worse than the acceptance order in these datasets. It puts the tables with less work first and ignores when they were confirmed, so a large table confirmed early can wait for later ones.
- With 4 pizzas the insertion heuristic saves no time: it evaluates 24 to 37 sequences, and the enumeration 24.

## Limits of these results

- 23 datasets from 4 to 9 pizzas, in one kitchen with 2 employees and 3 slots. They do not say how the heuristics behave with more pizzas.
- The times belong to one computer. The objectives do not depend on it.

## Tests

`ai-scheduling/test/heuristic_comparison.plt` (13 tests, included in `./run-tests.sh`): hand-calculated differences of the totals and of each table, zero reference, summary, the example above, label, enumeration that does not finish, statistics, and the committed results equal to the ones of the current code up to 6 pizzas (times excluded).
