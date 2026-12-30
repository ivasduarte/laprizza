# Scalability of the Heuristics (AI12.9)

| Attribute | Value |
| --------- | ----- |
| C4 view | Component, Level 3 (Logical View) |
| Command | `swipl benchmark/ai12_scalability.pl` (from `ai-scheduling/`, about 1.5 minutes; with `-- --reps 3`, about 1 minute) |
| Code | `ai-scheduling/benchmark/scalability.pl`, `benchmark_run.pl` and `ai12_scalability.pl` |
| Input | Family `large` of the [Benchmark Datasets](./benchmark-datasets.md), version 1: 20, 50, 100 and 200 pizzas, 3 seeds each |
| Result | `benchmark/scalability.md` and `scalability.csv` (one line per dataset and method) |

The experiments answer two questions: how long each heuristic takes with many pizzas, and whether its schedules are feasible. They do not measure quality, because these sizes cannot be enumerated. The quality is in [Comparison with the Exhaustive Search](./heuristic-comparison.md), with other datasets and other result files.

## Components

```plantuml
@startuml
!pragma layout smetana
title AI12.9 - Scalability of the Heuristics - C4 Component, Level 3 (Logical View)
skinparam componentStyle rectangle
skinparam shadowing false

rectangle "AI Scheduling Module\n[Container: SWI-Prolog]" as ai {
  component "**Scalability Command**\n[Component: ai12_scalability.pl]" as command
  component "**Benchmark Datasets**\n[Component: benchmark_datasets.pl]" as datasets
  component "**Scalability**\n[Component: scalability.pl]" as scalability
  component "**Benchmark Run**\n[Component: benchmark_run.pl]" as run
  component "**Heuristic Comparison**\n[Component: heuristic_comparison.pl]" as comparison
  component "**Schedule Model**\n[Component: schedule_model.pl]" as model
  interface " " as iDatasets
  interface " " as iScalability
  interface " " as iRun
  interface " " as iMethods
  interface " " as iModel
}

command --( iDatasets
iDatasets -- datasets : benchmark_dataset
command --( iScalability
iScalability -- scalability : scale_instance
scalability --( iRun
iRun -- run : measure, time_stats
scalability --( iMethods
iMethods -- comparison : comparison_method,\nmethod_solution
scalability --( iModel
iModel -- model : check_schedule,\nobjective
@enduml
```

The Heuristic Comparison only gives the list of methods and the way to run one, so both experiments measure the same thing.

## Method

1. Take one dataset and one method: acceptance order, constructive, or insertion with its default budget (20,000 sequences, no time limit).
2. Run it once as warm-up and then measure it 5 times. A run under 20 ms is repeated inside each measurement and the time divided.
3. Compare the schedule of every repetition with the first one. A different schedule stops the command.
4. Check the schedule with `check_schedule/3`. A problem is counted and reported.

Variability has two parts:

- **Between repetitions:** the same dataset measured again. It shows the noise of the measurement.
- **Between datasets:** different seeds of the same size. It shows how much the time depends on the data.

## Results

Run of 2026-12-30, SWI-Prolog 11.1.2, Apple M5 Pro. The 36 schedules (12 datasets, 3 methods) are feasible, and every repetition gave the same schedule.

| Method | Pizzas | Median (ms) | Variation between repetitions | Variation between datasets | Ended before the budget |
| ------ | --: | --: | --: | --: | --: |
| Constructive | 20 | 0.056 | 1.6% | 1.2% | 3 of 3 |
| Constructive | 50 | 0.137 | 6.5% | 2.3% | 3 of 3 |
| Constructive | 100 | 0.308 | 0.6% | 3.7% | 3 of 3 |
| Constructive | 200 | 0.748 | 0.9% | 2.0% | 3 of 3 |
| Insertion with local search | 20 | 38.8 | 1.5% | 88.9% | 3 of 3 |
| Insertion with local search | 50 | 811.5 | 0.9% | 1.5% | 0 of 3 |
| Insertion with local search | 100 | 1,565.4 | 0.7% | 2.8% | 0 of 3 |
| Insertion with local search | 200 | 2,556.1 | 0.5% | 1.2% | 0 of 3 |

- **Constructive** stays under 1 ms with 200 pizzas. Ten times more pizzas take 13 times longer.
- **Insertion** depends on the data while it reaches a local optimum: with 20 pizzas it needs from 1,020 to 4,725 sequences, so the time goes from 17 to 79 ms. From 50 pizzas on, the budget ends the search and the time is almost the same for every seed.
- With the budget fixed, only the time of each sequence grows: 41 µs with 50 pizzas and 128 µs with 200.
- With 200 pizzas the median is 2.6 s, below the default time limit of a plan (10 s). On a computer four times slower that limit would end the search first, and the schedule could change between runs.

## Limits found

- **200 pizzas need more budget.** The construction alone takes 20,100 sequences, so the default budget ends before the local search starts. In `large-n200-s2` the result is the acceptance order.
- **Some tables can wait very long for their last pizza.** In `large-n200-s1` and `large-n200-s3` the total readiness gap is 59,421 s and 57,084 s, against about 3,400 s with the acceptance order. The total waiting comes first in the objective, so the search leaves the last pizzas of a few tables for the end. In `large-n200-s1`, 19 tables have more than 10 minutes between the first and the last pizza. A budget of 40,000 sequences does not solve it (18 tables). It follows from the objective of the statement, not from an error in the schedule.
- The datasets have one kitchen with 2 employees and 3 oven slots, all released in less than 45 minutes. The times belong to one computer.

## Tests

`ai-scheduling/test/scalability.plt` (6 tests, included in `./run-tests.sh`): one row per method, hand-calculated times and variations, infeasible schedules and exhausted budgets reported, no quality reference in the report, and the committed results with 20 pizzas equal to the ones of the current code (times excluded).
