# Summary of the AI12 benchmarks (AI12.12)

Written by `swipl benchmark/ai12_benchmark.pl` from `comparison.csv` and `scalability.csv`. The date, the computer and the options are in `comparison.md` and `scalability.md`.

- **Equal to best:** datasets where the method gives the total waiting and the readiness gap of the best enumerated sequence. Empty (-) for the sizes that were not enumerated
- **Waiting against best / against acceptance order:** mean difference of the total waiting. Negative is better
- **Median:** mean of the medians of the datasets of the size

| Pizzas | Method | Datasets | Feasible | Equal to best | Waiting against best (%) | Waiting against acceptance order (%) | Median (ms) |
|--:|---|--:|--:|--:|--:|--:|--:|
| 4 | Exhaustive | 4 | 4 | 4 | 0.00 | -3.12 | 0.130 |
| 4 | Acceptance order | 4 | 4 | 1 | 3.28 | 0.00 | 0.016 |
| 4 | Constructive | 4 | 4 | 2 | 0.53 | -2.62 | 0.019 |
| 4 | Insertion with local search | 4 | 4 | 4 | 0.00 | -3.12 | 0.124 |
| 5 | Exhaustive | 4 | 4 | 4 | 0.00 | -0.94 | 0.607 |
| 5 | Acceptance order | 4 | 4 | 0 | 0.95 | 0.00 | 0.017 |
| 5 | Constructive | 4 | 4 | 0 | 8.38 | 7.27 | 0.021 |
| 5 | Insertion with local search | 4 | 4 | 4 | 0.00 | -0.94 | 0.210 |
| 6 | Exhaustive | 4 | 4 | 4 | 0.00 | -5.65 | 4.019 |
| 6 | Acceptance order | 4 | 4 | 0 | 6.08 | 0.00 | 0.019 |
| 6 | Constructive | 4 | 4 | 0 | 10.21 | 3.93 | 0.023 |
| 6 | Insertion with local search | 4 | 4 | 3 | 1.05 | -4.66 | 0.325 |
| 7 | Exhaustive | 4 | 4 | 4 | 0.00 | -4.33 | 31.828 |
| 7 | Acceptance order | 4 | 4 | 0 | 4.65 | 0.00 | 0.021 |
| 7 | Constructive | 4 | 4 | 0 | 7.96 | 3.32 | 0.025 |
| 7 | Insertion with local search | 4 | 4 | 4 | 0.00 | -4.33 | 0.706 |
| 8 | Exhaustive | 4 | 4 | 4 | 0.00 | -9.11 | 285.232 |
| 8 | Acceptance order | 4 | 4 | 0 | 10.29 | 0.00 | 0.022 |
| 8 | Constructive | 4 | 4 | 0 | 15.12 | 4.64 | 0.027 |
| 8 | Insertion with local search | 4 | 4 | 3 | 0.20 | -8.92 | 1.066 |
| 9 | Exhaustive | 3 | 3 | 3 | 0.00 | -9.80 | 2950.547 |
| 9 | Acceptance order | 3 | 3 | 0 | 11.19 | 0.00 | 0.026 |
| 9 | Constructive | 3 | 3 | 0 | 6.42 | -3.66 | 0.031 |
| 9 | Insertion with local search | 3 | 3 | 2 | 0.60 | -9.29 | 1.692 |
| 20 | Acceptance order | 3 | 3 | - | - | 0.00 | 0.045 |
| 20 | Constructive | 3 | 3 | - | - | 15.01 | 0.058 |
| 20 | Insertion with local search | 3 | 3 | - | - | -15.89 | 40.527 |
| 50 | Acceptance order | 3 | 3 | - | - | 0.00 | 0.109 |
| 50 | Constructive | 3 | 3 | - | - | 23.52 | 0.145 |
| 50 | Insertion with local search | 3 | 3 | - | - | -16.14 | 854.355 |
| 100 | Acceptance order | 3 | 3 | - | - | 0.00 | 0.246 |
| 100 | Constructive | 3 | 3 | - | - | 68.25 | 0.322 |
| 100 | Insertion with local search | 3 | 3 | - | - | -5.20 | 1611.088 |
| 200 | Acceptance order | 3 | 3 | - | - | 0.00 | 0.589 |
| 200 | Constructive | 3 | 3 | - | - | 58.97 | 0.755 |
| 200 | Insertion with local search | 3 | 3 | - | - | -4.32 | 2588.205 |

## Best of both (AI12.13)

Which heuristic gives the better plan in each dataset, by total waiting and then readiness gap. It comes from the results above; the time is the sum of the two.

| Pizzas | Datasets | Insertion wins | Constructive wins | Equal |
|--:|--:|--:|--:|--:|
| 4 | 4 | 2 | 0 | 2 |
| 5 | 4 | 4 | 0 | 0 |
| 6 | 4 | 4 | 0 | 0 |
| 7 | 4 | 4 | 0 | 0 |
| 8 | 4 | 4 | 0 | 0 |
| 9 | 3 | 2 | 1 | 0 |
| 20 | 3 | 3 | 0 | 0 |
| 50 | 3 | 3 | 0 | 0 |
| 100 | 3 | 3 | 0 | 0 |
| 200 | 3 | 3 | 0 | 0 |

In `small-n9-s3` the constructive rule wins: 1020 s of waiting and 89 s of readiness gap, against 1026 s and 184 s of the insertion.
