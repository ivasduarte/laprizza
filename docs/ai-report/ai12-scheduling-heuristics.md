# AI12 - Scheduling Heuristics

This section is part of the consolidated AI technical report (AI11, part 3). It describes the two heuristics that order the pizzas when the exhaustive search of [AI10](./ai10-exhaustive-oven-sequencing.md) is too slow, and what the experiments show. The formal model is in [AI07](./ai07-prolog-scheduling.md#1-formal-model).

| Part | Code (`ai-scheduling/`) | Design |
| ---- | ----------------------- | ------ |
| Shared interface | `schedule_heuristic.pl` | [Heuristic Interface](../flows/ai-preparation-scheduling/heuristic-interface.md) |
| Constructive rule | `constructive.pl` | [Constructive Heuristic](../flows/ai-preparation-scheduling/constructive-heuristic.md) |
| Insertion with local search | `insertion.pl` | [Insertion with Local Search](../flows/ai-preparation-scheduling/insertion-heuristic.md) |
| Readiness-gap post-optimization | `readiness_gap.pl` | [Readiness-Gap Post-Optimization](../flows/ai-preparation-scheduling/readiness-gap.md) |
| Best of both | `best_of_both.pl` | [Best of Both Heuristics](../flows/ai-preparation-scheduling/best-of-both.md) |
| Comparison of plans | `POST /planning/schedule/comparison` (back end), Gantt chart (Web Application) | [Compare the Plans of Several Methods](../flows/ai-preparation-scheduling/compare-plans.md) |
| Datasets | `benchmark/benchmark_datasets.pl`, `datasets.csv` | [Benchmark Datasets](../flows/ai-preparation-scheduling/benchmark-datasets.md) |
| Quality | `benchmark/ai12_comparison.pl`, `comparison.md` | [Comparison with the Exhaustive Search](../flows/ai-preparation-scheduling/heuristic-comparison.md) |
| Time and feasibility | `benchmark/ai12_scalability.pl`, `scalability.md` | [Scalability of the Heuristics](../flows/ai-preparation-scheduling/heuristic-scalability.md) |
| Benchmark command and summary | `benchmark/ai12_benchmark.pl`, `summary.md` | [One Command for Every Benchmark](../flows/ai-preparation-scheduling/benchmark-command.md) |
| Independent validator | `schedule_validator.pl` | [Independent Schedule Validator](../flows/ai-preparation-scheduling/schedule-validator.md) |

## 1. Main results

- **Insertion with local search** finds the best enumerated sequence in 20 of 23 small datasets. On average its total waiting is 0.3% above it. It takes 2.0 ms with 9 pizzas, when the enumeration takes 3.0 s.
- **The constructive rule** takes less than 1 ms with 200 pizzas, but its total waiting is on average 8.2% above the best enumerated, worse than the acceptance order (5.9%).
- **Every schedule is feasible,** from 4 to 200 pizzas, and every repetition gives the same schedule. A validator that shares no code with the planner accepts the plans of the 35 datasets too.
- **Delaying some cookings** cuts the mean readiness gap of the best enumerated sequence, from 61.7 to 31.9 s (-48%), with the same waiting.
- **From 50 pizzas on,** the default budget ends the insertion before a local optimum.

## 2. What the methods share

A heuristic only decides the order of the pizzas. The rest is the same for every method, so the results can be compared:

- **Decoder:** two stages, assembly by one employee and cooking in one oven slot, with best fit and availability intervals ([AI07, section 4.1](./ai07-prolog-scheduling.md#41-decoder-sequence--schedule)).
- **Readiness gap:** after the decoder, some cookings start later, only when that makes the gap smaller. The waiting never changes. It is done for every sequence of every method, the exhaustive search included ([section 5.3](#53-effect-of-the-readiness-gap-step)).
- **Objective:** total table waiting first, total readiness gap second.
- **Ties:** confirmation time, then acceptance position, then pizza identifier. No random numbers.
- **Replanning:** the ready times of the accepted orders are protected. If a heuristic breaks one, the stable sequence of the previous plan is used.

## 3. Heuristic 1: constructive table priority

1. Add the remaining work (assembly + cooking) of each table.
2. Put the tables with less work first.
3. Inside a table, put the longest cooking first.

| Property | Value |
| -------- | ----- |
| Name in the API | `constructive` |
| Termination | Fixed number of passes, no search |
| Cost | O(N log N) for the order, plus one decoding |

Flowchart: [decision rule](../flows/ai-preparation-scheduling/constructive-heuristic.md#decision-rule).

## 4. Heuristic 2: insertion with local search

1. Start from the acceptance order, or from the stable sequence when replanning.
2. Insert the pizzas one by one, each in the best position of the partial sequence.
3. Keep the better of the start and the built sequence.
4. Try to swap two pizzas or to move one. Accept the first change that is strictly better and begin again.
5. Stop when no change is better (`local_optimum`) or when the budget ends (`budget_exhausted`).

| Property | Value |
| -------- | ----- |
| Name in the API | `insertion-local-search` |
| Budget | `maxEvaluations` (default 20,000) and `timeLimitSeconds` (default 10) |
| Termination | Every change is strictly better and the sequences are finite; the budget also ends it |
| Cost of the construction | N(N + 1) / 2 sequences |
| Cost of the local search | At most (N − 1)(3N − 4) / 2 sequences for each change accepted |
| Guarantee | Never worse than the start |

Flowchart: [decision rule](../flows/ai-preparation-scheduling/insertion-heuristic.md#decision-rule).

## 5. Experiments

| | Quality | Scalability |
| --- | --- | --- |
| Question | How far from the best enumerated sequence? | How long, and is it feasible? |
| Datasets | 23, from 4 to 9 pizzas | 12, with 20, 50, 100 and 200 pizzas |
| Reference | Complete enumeration (N! sequences) | None |
| Times | Median of 5 measurements after a warm-up run | The same |

All datasets have 2 employees and 3 oven slots, tables with one and with several pizzas, and different sizes and BOMs. They are versioned (version 1) with their seeds. Both runs are of 2026-12-30, with SWI-Prolog 11.1.2 on an Apple M5 Pro. The times of AI10 were measured on another computer and must not be compared with these.

### 5.1 Quality

| Method | Equal to the best enumerated | Mean waiting difference (s) | Largest (s) | Mean (%) | Largest (%) |
| ------ | --: | --: | --: | --: | --: |
| Acceptance order | 1 of 23 | 42.2 | 160 | 5.9 | 15.9 |
| Constructive | 3 of 23 | 53.4 | 256 | 8.2 | 34.4 |
| Insertion with local search | 20 of 23 | 2.2 | 26 | 0.3 | 4.2 |

![Total waiting above the best enumerated sequence, in percentage, for the 23 datasets and the 3 methods](./images/ai12-quality.svg)

The insertion misses the reference in three datasets: `ai10-n8` (+6 s), `small-n6-s3` (+26 s) and `small-n9-s3` (+18 s). In the last one the constructive rule is better (+12 s).

The difference is a **gap to best enumerated**, not an optimality gap. The enumeration finds the best sequence for the decoder, but the decoder never keeps an oven slot free for a later pizza, so a better schedule can exist ([example](../flows/ai-preparation-scheduling/heuristic-comparison.md#gap-to-best-enumerated-not-optimality-gap)).

The mode `best-of-both` runs the two heuristics and returns the better plan, with the name of the winner. In the 23 small datasets the insertion wins 19, the constructive rule 1 (`small-n9-s3`), and 3 are equal. In the 12 large ones the insertion always wins. The mode still equals the best enumerated in 20 of 23, because in `small-n9-s3` the constructive plan is not the best one either.

### 5.2 Time

| Pizzas | Exhaustive (ms) | Constructive (ms) | Insertion (ms) | Insertion ended before the budget |
| --: | --: | --: | --: | --: |
| 4 | 0.162 | 0.025 | 0.170 | 4 of 4 |
| 9 | 2,972.5 | 0.040 | 1.964 | 3 of 3 |
| 20 | - | 0.074 | 38.5 | 3 of 3 |
| 50 | - | 0.177 | 865.5 | 0 of 3 |
| 100 | - | 0.401 | 1,764.8 | 0 of 3 |
| 200 | - | 0.918 | 3,660.0 | 0 of 3 |

![Time of one plan by number of pizzas, with both axes logarithmic, for the exhaustive search and the two heuristics](./images/ai12-time.svg)

With large queues, the times varied at most 1.2% between repetitions of the insertion and 6.2% of the constructive rule. With 20 pizzas the time of the insertion depends on the data: from 20 to 71 ms.

### 5.3 Effect of the readiness-gap step

| Method | Mean gap before (s) | Mean gap after (s) |
| ------ | --: | --: |
| Exhaustive | 61.7 | 31.9 |
| Acceptance order | 77.0 | 32.5 |
| Constructive | 71.1 | 26.9 |
| Insertion with local search | 71.4 | 41.4 |

The table has the 23 small datasets, where the waiting of every method stayed the same. With 200 pizzas there is almost nothing to gain (0.1 to 4%), and the insertion takes 41% longer. The insertion can also follow another path: its waiting changed in 7 of the 12 large datasets, lower in 6 and higher in 1. Details in [Readiness-Gap Post-Optimization](../flows/ai-preparation-scheduling/readiness-gap.md#results).

## 6. Which method to use

| Situation | Method | Reason |
| --------- | ------ | ------ |
| Up to 8 pizzas | `exhaustive` | 0.3 s on this computer, and it gives the reference itself |
| 9 pizzas or more | `insertion-local-search` | Close to the reference in the datasets that have one, and never worse than the acceptance order |
| Any size, to be safe against the cases where the insertion is worse | `best-of-both` | Never worse than either heuristic with the same `maxEvaluations`, for less than 1 ms more |
| Answer needed in about 1 ms | `constructive` | Compare it with the `baseline`, because it can be worse |

These rules come from the datasets above. With more than 9 pizzas no result says how far the insertion is from the best sequence.

## 7. Limitations

- **No proof of optimality.** The reference is restricted to the shared decoder.
- **Local optimum.** The insertion stops when no swap or move is better, even if a better sequence exists.
- **Budget with large queues.** With 200 pizzas the construction alone needs 20,100 sequences, more than the default budget. In one of the three datasets the result was the acceptance order.
- **Long readiness gaps.** The objective puts the total waiting first. In two datasets with 200 pizzas, the insertion left the last pizzas of about 20 tables for the end, with a total readiness gap over 56,000 s. A budget of 40,000 sequences did not change this.
- **The constructive rule depends on the data.** It was worse than the acceptance order in the 12 large datasets, but better in the 200-pizza instance of the AI10 generator (160,677 s against 191,724 s), where the tables are confirmed every 15 s and the queue grows faster.
- **Time limit.** With `timeLimitSeconds` the answer can change with the speed of the computer. With `maxEvaluations` it cannot.
- **One kitchen.** The datasets do not change the number of employees or slots, and have no unavailable resources and no started pizzas. These cases are covered by tests, not by measurements.

## 8. Reproducing

```bash
cd ai-scheduling
./run-tests.sh                                              # every PLUnit suite
swipl benchmark/ai12_benchmark.pl                           # every experiment, summary and plots, about 3 minutes
swipl benchmark/ai12_benchmark.pl -- --quick                # small sizes, about 15 seconds, does not replace the results
swipl -g "validate_file('fixtures/schedule-example.json')" -t halt schedule_validator.pl   # check one plan
```

| File in `ai-scheduling/benchmark/` | Content |
| ---- | ------- |
| `datasets.csv` | Version, seed and SHA-1 of each dataset |
| `comparison.md`, `comparison.csv`, `comparison-tables.csv` | Quality by method, dataset and table |
| `scalability.md`, `scalability.csv` | Time and feasibility |
| `summary.md`, `summary.csv` | Quality and time side by side, by number of pizzas and method |

The objectives are the same on any computer. The times are not, so a new run changes them, and also the time plot. The tests check that the committed plots belong to the committed CSV files.

To ask for one plan with a heuristic, choose the method in the "Preparation plan" tab of the AI page, or send `algorithm.name` in `POST /api/v2/planning/schedule` ([Selection by name](../flows/ai-preparation-scheduling/heuristic-interface.md#selection-by-name)). "Compare methods", in the same tab, shows the plans of several methods side by side.
