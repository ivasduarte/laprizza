# Summary of the AI12 benchmarks (AI12.12)

Written by `swipl benchmark/ai12_benchmark.pl` from `comparison.csv` and `scalability.csv`. The date, the computer and the options are in `comparison.md` and `scalability.md`.

- **Equal to best:** datasets where the method gives the total waiting and the readiness gap of the best enumerated sequence. Empty (-) for the sizes that were not enumerated
- **Waiting against best / against acceptance order:** mean difference of the total waiting. Negative is better
- **Median:** mean of the medians of the datasets of the size

| Pizzas | Method | Datasets | Feasible | Equal to best | Waiting against best (%) | Waiting against acceptance order (%) | Median (ms) |
|--:|---|--:|--:|--:|--:|--:|--:|
| 4 | Exhaustive | 4 | 4 | 4 | 0.00 | -3.12 | 0.162 |
| 4 | Acceptance order | 4 | 4 | 1 | 3.28 | 0.00 | 0.022 |
| 4 | Constructive | 4 | 4 | 3 | 0.53 | -2.62 | 0.025 |
| 4 | Insertion with local search | 4 | 4 | 4 | 0.00 | -3.12 | 0.170 |
| 5 | Exhaustive | 4 | 4 | 4 | 0.00 | -0.94 | 0.669 |
| 5 | Acceptance order | 4 | 4 | 0 | 0.95 | 0.00 | 0.024 |
| 5 | Constructive | 4 | 4 | 0 | 8.38 | 7.27 | 0.027 |
| 5 | Insertion with local search | 4 | 4 | 4 | 0.00 | -0.94 | 0.274 |
| 6 | Exhaustive | 4 | 4 | 4 | 0.00 | -5.65 | 4.177 |
| 6 | Acceptance order | 4 | 4 | 0 | 6.08 | 0.00 | 0.026 |
| 6 | Constructive | 4 | 4 | 0 | 10.21 | 3.93 | 0.030 |
| 6 | Insertion with local search | 4 | 4 | 3 | 1.05 | -4.66 | 0.426 |
| 7 | Exhaustive | 4 | 4 | 4 | 0.00 | -4.33 | 32.956 |
| 7 | Acceptance order | 4 | 4 | 0 | 4.65 | 0.00 | 0.028 |
| 7 | Constructive | 4 | 4 | 0 | 7.96 | 3.32 | 0.033 |
| 7 | Insertion with local search | 4 | 4 | 4 | 0.00 | -4.33 | 0.870 |
| 8 | Exhaustive | 4 | 4 | 4 | 0.00 | -9.11 | 295.006 |
| 8 | Acceptance order | 4 | 4 | 0 | 10.29 | 0.00 | 0.032 |
| 8 | Constructive | 4 | 4 | 0 | 15.12 | 4.64 | 0.037 |
| 8 | Insertion with local search | 4 | 4 | 3 | 0.20 | -8.92 | 1.400 |
| 9 | Exhaustive | 3 | 3 | 3 | 0.00 | -9.80 | 2972.536 |
| 9 | Acceptance order | 3 | 3 | 0 | 11.19 | 0.00 | 0.033 |
| 9 | Constructive | 3 | 3 | 0 | 6.42 | -3.66 | 0.040 |
| 9 | Insertion with local search | 3 | 3 | 2 | 0.60 | -9.29 | 1.964 |
| 20 | Acceptance order | 3 | 3 | - | - | 0.00 | 0.063 |
| 20 | Constructive | 3 | 3 | - | - | 15.01 | 0.074 |
| 20 | Insertion with local search | 3 | 3 | - | - | -15.91 | 38.482 |
| 50 | Acceptance order | 3 | 3 | - | - | 0.00 | 0.143 |
| 50 | Constructive | 3 | 3 | - | - | 23.52 | 0.177 |
| 50 | Insertion with local search | 3 | 3 | - | - | -14.95 | 865.480 |
| 100 | Acceptance order | 3 | 3 | - | - | 0.00 | 0.327 |
| 100 | Constructive | 3 | 3 | - | - | 68.25 | 0.401 |
| 100 | Insertion with local search | 3 | 3 | - | - | -5.96 | 1764.776 |
| 200 | Acceptance order | 3 | 3 | - | - | 0.00 | 0.759 |
| 200 | Constructive | 3 | 3 | - | - | 58.97 | 0.918 |
| 200 | Insertion with local search | 3 | 3 | - | - | -4.75 | 3660.035 |

## Best of both (AI12.13)

Which heuristic gives the better plan in each dataset, by total waiting and then readiness gap. It comes from the results above; the time is the sum of the two.

| Pizzas | Datasets | Insertion wins | Constructive wins | Equal |
|--:|--:|--:|--:|--:|
| 4 | 4 | 1 | 0 | 3 |
| 5 | 4 | 4 | 0 | 0 |
| 6 | 4 | 4 | 0 | 0 |
| 7 | 4 | 4 | 0 | 0 |
| 8 | 4 | 4 | 0 | 0 |
| 9 | 3 | 2 | 1 | 0 |
| 20 | 3 | 3 | 0 | 0 |
| 50 | 3 | 3 | 0 | 0 |
| 100 | 3 | 3 | 0 | 0 |
| 200 | 3 | 3 | 0 | 0 |

In `small-n9-s3` the constructive rule wins: 1020 s of waiting and 9 s of readiness gap, against 1026 s and 146 s of the insertion.
