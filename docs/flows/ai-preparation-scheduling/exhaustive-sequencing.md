# UC4 - Measure the Complexity of Exhaustive Sequencing (AI10)

| Attribute | Value |
| --------- | ----- |
| C4 view | Dynamic diagram, Level 3 (Component) |
| SAD view | Process View, Level 3 |
| Containers | AI Scheduling Module (run from the command line, without the HTTP server) |
| Command | `swipl benchmark/ai10_benchmark.pl -- --max-n 12 --reps 5 --budget 600` |
| Users | Development team; the Project Manager reads the results |
| Result | `benchmark/results.md` and `benchmark/results.csv` |
| Error handling | [Errors](#errors) |
| ADRs | [ADR-0068](../../adr/0068-streamed-exhaustive-enumeration-with-a-shared-decoder.md) |

## Description

The benchmark evaluates every permutation of N distinct pizzas and measures how the time grows with N. For each permutation, a fixed decoder builds one feasible assembly and cooking schedule. The best schedule has the smallest total table waiting and, on ties, the smallest total readiness gap.

The analysis, the results table and their discussion are in the [AI10 report](../../ai-report/ai10-exhaustive-oven-sequencing.md). This document shows how the code works.

| Option | Rule |
| ------ | ---- |
| `--min-n`, `--max-n` | Sizes to run (default 1 to 11). |
| `--reps` | Repetitions of each completed size (default 5). |
| `--budget` | Seconds per run (default 600). |
| `--out` | Base name of the two result files (default `benchmark/results`). |

## Boundary with AI07 and AI12

| Story | Uses | In the code |
| ----- | ---- | ----------- |
| **AI10** (this document) | Exhaustive search over the benchmark instances | `exhaustive.pl`, `benchmark/` |
| AI07 | The same search as the `exhaustive` algorithm of a plan, with a time limit ([UC3](./README.md#algorithms)) | `schedule_plan.pl` |
| AI08 | Adds to the search the protection of started work (`accept/1`) and the count of blocked activities | `exhaustive.pl` |
| AI12 | Closes the readiness gaps of each schedule before comparing it ([Readiness-Gap Post-Optimization](./readiness-gap.md)). This benchmark leaves that step out with `close_gaps(false)`, so it still measures the enumeration alone | `exhaustive.pl` |
| AI12 | Must compare its heuristics on the same instances, decoder and objective | [Heuristic Interface](./heuristic-interface.md) (`schedule_heuristic.pl`), [Constructive Heuristic](./constructive-heuristic.md) (`constructive.pl`) and [Insertion with Local Search](./insertion-heuristic.md) (`insertion.pl`); these instances with 4 to 8 pizzas are the `ai10` family of the [Benchmark Datasets](./benchmark-datasets.md); results in [Comparison with the Exhaustive Search](./heuristic-comparison.md) |

## States

```mermaid
---
title: "Status of one size N"
---
stateDiagram-v2
    direction LR
    [*] --> running : previous size completed
    running --> measured : all N! evaluated in every repetition
    running --> timed_out : budget reached
    measured --> [*]
    timed_out --> [*]
    [*] --> estimated : a smaller size timed out
    estimated --> [*]
```

| Status | Evaluated | Best values |
| ------ | --------- | ----------- |
| `measured` | N! | Best of all the sequences |
| `timed_out` | Partial | Best of the evaluated ones, reported as "not claimed" |
| `estimated` | 0 | None: only the time is extrapolated |

## Sequence

```mermaid
---
title: "UC4 - Measure the Complexity of Exhaustive Sequencing - C4 Dynamic, Level 3 (Component)"
---
sequenceDiagram
    autonumber
    actor dev as Developer<br/>[Person]
    box rgba(200,160,100,0.15) AI Scheduling Module [Container: SWI-Prolog]
        participant bench as Benchmark runner<br/>[Component: ai10_benchmark.pl]
        participant instances as Benchmark instances<br/>[Component: benchmark_instances.pl]
        participant search as Exhaustive search<br/>[Component: exhaustive.pl]
        participant model as Scheduling model<br/>[Component: schedule_model.pl]
    end
    participant files as results.md, results.csv<br/>[Files]

    dev->>bench: --min-n, --max-n, --reps, --budget
    activate bench
    loop Each N
        alt A smaller N timed out
            bench->>bench: estimate the time (not run)
        else
            bench->>instances: benchmark_instance(N)
            instances-->>bench: same instance every time
            loop Each repetition
                bench->>search: exhaustive_best(Instance, Result, [time_limit(Budget), close_gaps(false)])
                activate search
                search->>model: prepare(Instance): validate and read the resources
                model-->>search: prepared resources
                loop Each permutation, one at a time
                    search->>model: decode_prepared(Prepared, Sequence, Schedule)
                    model-->>search: feasible schedule
                    search->>model: schedule_key(Groups, Schedule, Key)
                    model-->>search: blocked activities, total waiting and total gap
                    search->>search: count it, keep it only if strictly better
                end
                search-->>bench: complete with best, or timed_out with bestEvaluated
                deactivate search
            end
            bench->>bench: mean, min, max and standard deviation
        end
    end
    bench->>files: table, environment and best sequences
    deactivate bench
    files-->>dev: results
```

## Decision

```mermaid
flowchart TD
    A["Next permutation (backtracking)"] --> B["decode_prepared: one schedule"]
    B --> C["evaluated + 1"]
    C --> D{"Smaller total waiting?"}
    D -->|Yes| E["Keep the key and the sequence"]
    D -->|No| F{"Same waiting and<br/>smaller total gap?"}
    F -->|Yes| E
    F -->|No| G["Discard: nothing is stored"]
    E --> H{"Budget reached?"}
    G --> H
    H -->|No, more permutations| A
    H -->|No, none left| I["complete: evaluated = N!, best"]
    H -->|Yes| J["timed_out: bestEvaluated"]
```

The decoder assigns, in sequence order, first the employee and then the oven slot. For each one it takes, among the resources already free, the one that became free last; if none is free, the first to become free. Ties follow the declaration order.

## Rules

- **Distinct pizzas.** Two pizzas with the same recipe are different work items. There is no pruning nor symmetry reduction, so a complete run evaluates exactly N! sequences.
- **Streamed.** Only the counter, the best key and the best sequence are kept, so the memory does not grow with N! ([ADR-0068](../../adr/0068-streamed-exhaustive-enumeration-with-a-shared-decoder.md)).
- **Reproducible.** The instances have no random numbers, the first of equal sequences wins, and every repetition must select the same sequence.
- **"Best" is restricted.** It is the best permutation under this decoder, not the global optimum of the problem ([report, section 5](../../ai-report/ai10-exhaustive-oven-sequencing.md#5-best-permutation-under-a-fixed-decoder-vs-the-global-optimum)).
- **Estimates are not measurements.** t(N) = t(M) × (N! / M!) × (N / M), where M is the largest completed size.
- The benchmark reads no operational data and changes nothing in the system.

## Benchmark Instance

| Element | Value |
| ------- | ----- |
| Pizzas | Six recipes, repeated in order |
| Tables | Groups of 2, 1 and 3 pizzas, repeated in order |
| Confirmation and release | 15 s apart per table |
| Employees | `e1`, `e2`, available from 0 |
| Ovens | `o1` with 2 slots, `o2` with 1 slot, available from 0 |
| Durations | Timing rules of AI07 |

## Results

Run of 2026-12-04 with SWI-Prolog 11.0.1 (hardware and full table in the [report, section 4](../../ai-report/ai10-exhaustive-oven-sequencing.md#4-results)):

| N | Permutations | Status | Mean time (s) | Total waiting (s) | Total gap (s) |
| -: | -: | --- | -: | -: | -: |
| 8 | 40,320 | measured | 1.3966 | 755 | 60 |
| 9 | 362,880 | measured | 13.4184 | 907 | 67 |
| 10 | 3,628,800 | measured | 144.9338 | 1152 | 103 |
| 11 | 39,916,800 (14,419,886 evaluated) | timed out at 600 s | 1753.7 (estimated) | not claimed | not claimed |
| 12 | 479,001,600 | not run | 22957.5 (estimated) | - | - |

With a budget of 10 minutes, the complete enumeration is practical up to N = 10 on that machine. AI08 and the later stories changed `exhaustive.pl` and `schedule_model.pl` after this run, and the times were not measured again.

## Errors

| Situation | Result |
| --------- | ------ |
| Invalid instance (for example, no employees) | `schedule_error(invalid_instance(Problems))`, with every problem found |
| N that is not a positive integer | `type_error(positive_integer, N)` |
| Budget reached | Not an error: `status: timed_out`, without `best` |
| A repetition selects another sequence, or does not finish in the budget | The benchmark stops and writes no results |

## Tests by Acceptance Criterion

| Criterion | Tests (`ai-scheduling/test/`) |
| --------- | ----- |
| AC1 All permutations of N distinct pizzas, deterministic decoder, lexicographic minimum | `exhaustive.plt` (N! evaluated, minimum equal to an independent reference, tie resolved by the gap), `schedule_model.plt` (decoder, every sequence feasible), `benchmark_instances.plt` |
| AC2 N! growth and cost explained; distinct pizzas | `exhaustive.plt` (`permutation_count`), `benchmark_instances.plt` (`same_recipe_distinct_items`); report, section 3 |
| AC3 Table with counts, times, objective values, environment and variability | `benchmark/results.md`, `results.csv`; report, section 4 |
| AC4 Time and memory budget; no claim from a partial search | `exhaustive.plt` (`timeout_never_claims_best`); report, section 4 |
| AC5 Best permutation against the global optimum; same rules for the heuristics | Report, section 5; `benchmark_instances.plt` (`deterministic`) |

```bash
cd ai-scheduling
./run-tests.sh
```
