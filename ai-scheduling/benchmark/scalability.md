# Scalability of the heuristics (AI12.9)

- Generated: 2026-12-30T19:16:16+00:00 by `swipl benchmark/ai12_scalability.pl`
- Environment: SWI-Prolog 11.1.2, arm64-darwin, Apple M5 Pro
- Datasets: version 1 (`datasets.csv`), family `large`
- Times: 5 measurements of each method and dataset, after one warm-up run
- Feasible: `check_schedule/3` finds no problem in the schedule
- These results do not measure quality: no complete enumeration exists for these sizes. See `comparison.md`

## By number of pizzas

Median: mean of the medians of the datasets. Variation: standard deviation / mean, between the repetitions of one dataset (the largest) and between the datasets of the size.

| Method | Pizzas | Feasible | Ended before the budget | Median (ms) | Min (ms) | Max (ms) | Variation between repetitions | Variation between datasets | Time per sequence (us) |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| Acceptance order | 20 | 3 of 3 | 3 of 3 | 0.063 | 0.061 | 0.065 | 1.8% | 1.2% | 62.6 |
| Acceptance order | 50 | 3 of 3 | 3 of 3 | 0.143 | 0.137 | 0.149 | 0.7% | 3.6% | 143.5 |
| Acceptance order | 100 | 3 of 3 | 3 of 3 | 0.327 | 0.311 | 0.354 | 1.1% | 5.4% | 327.4 |
| Acceptance order | 200 | 3 of 3 | 3 of 3 | 0.759 | 0.745 | 0.776 | 0.9% | 1.7% | 759.4 |
| Constructive | 20 | 3 of 3 | 3 of 3 | 0.074 | 0.072 | 0.078 | 1.3% | 3.0% | 74.5 |
| Constructive | 50 | 3 of 3 | 3 of 3 | 0.177 | 0.168 | 0.200 | 6.2% | 5.0% | 177.2 |
| Constructive | 100 | 3 of 3 | 3 of 3 | 0.401 | 0.393 | 0.410 | 1.0% | 1.8% | 401.3 |
| Constructive | 200 | 3 of 3 | 3 of 3 | 0.918 | 0.885 | 0.968 | 0.8% | 4.6% | 917.7 |
| Insertion with local search | 20 | 3 of 3 | 3 of 3 | 38.482 | 19.888 | 71.378 | 1.2% | 74.2% | 18.8 |
| Insertion with local search | 50 | 3 of 3 | 0 of 3 | 865.480 | 854.645 | 880.590 | 0.4% | 1.4% | 43.3 |
| Insertion with local search | 100 | 3 of 3 | 0 of 3 | 1764.776 | 1685.113 | 1834.742 | 1.1% | 2.8% | 88.2 |
| Insertion with local search | 200 | 3 of 3 | 0 of 3 | 3660.035 | 3480.987 | 3880.480 | 1.1% | 4.7% | 183.0 |

## By dataset

Every repetition gave the same schedule. The objectives describe the schedule obtained; they have no reference.

| Dataset | Method | Feasible | Sequences evaluated | Search | Median (ms) | Std dev (ms) | Total waiting (s) | Total readiness gap (s) |
|---|---|---|--:|---|--:|--:|--:|--:|
| `large-n20-s1` | Acceptance order | yes | 1 | complete | 0.063 | 0.001 | 2327 | 329 |
| `large-n20-s1` | Constructive | yes | 1 | complete | 0.076 | 0.001 | 2491 | 204 |
| `large-n20-s1` | Insertion with local search | yes | 1298 | local_optimum | 24.045 | 0.036 | 2061 | 244 |
| `large-n20-s2` | Acceptance order | yes | 1 | complete | 0.063 | 0.000 | 3711 | 276 |
| `large-n20-s2` | Constructive | yes | 1 | complete | 0.072 | 0.000 | 4198 | 173 |
| `large-n20-s2` | Insertion with local search | yes | 1020 | local_optimum | 20.040 | 0.250 | 3088 | 805 |
| `large-n20-s3` | Acceptance order | yes | 1 | complete | 0.062 | 0.000 | 2667 | 233 |
| `large-n20-s3` | Constructive | yes | 1 | complete | 0.075 | 0.001 | 3330 | 220 |
| `large-n20-s3` | Insertion with local search | yes | 3943 | local_optimum | 71.362 | 0.079 | 2147 | 490 |
| `large-n50-s1` | Acceptance order | yes | 1 | complete | 0.148 | 0.001 | 11309 | 738 |
| `large-n50-s1` | Constructive | yes | 1 | complete | 0.175 | 0.011 | 14938 | 496 |
| `large-n50-s1` | Insertion with local search | yes | 20000 | budget_exhausted | 861.475 | 1.997 | 10339 | 975 |
| `large-n50-s2` | Acceptance order | yes | 1 | complete | 0.145 | 0.001 | 12427 | 789 |
| `large-n50-s2` | Constructive | yes | 1 | complete | 0.169 | 0.002 | 14068 | 442 |
| `large-n50-s2` | Insertion with local search | yes | 20000 | budget_exhausted | 855.662 | 3.516 | 10323 | 2674 |
| `large-n50-s3` | Acceptance order | yes | 1 | complete | 0.138 | 0.001 | 12480 | 779 |
| `large-n50-s3` | Constructive | yes | 1 | complete | 0.187 | 0.001 | 15634 | 499 |
| `large-n50-s3` | Insertion with local search | yes | 20000 | budget_exhausted | 879.302 | 2.777 | 10065 | 1813 |
| `large-n100-s1` | Acceptance order | yes | 1 | complete | 0.313 | 0.001 | 34268 | 1691 |
| `large-n100-s1` | Constructive | yes | 1 | complete | 0.394 | 0.001 | 47292 | 1181 |
| `large-n100-s1` | Insertion with local search | yes | 20000 | budget_exhausted | 1709.726 | 12.260 | 34029 | 1930 |
| `large-n100-s2` | Acceptance order | yes | 1 | complete | 0.347 | 0.004 | 39086 | 1556 |
| `large-n100-s2` | Constructive | yes | 1 | complete | 0.401 | 0.004 | 68773 | 1030 |
| `large-n100-s2` | Insertion with local search | yes | 20000 | budget_exhausted | 1779.051 | 4.873 | 37661 | 9292 |
| `large-n100-s3` | Acceptance order | yes | 1 | complete | 0.322 | 0.002 | 35287 | 1400 |
| `large-n100-s3` | Constructive | yes | 1 | complete | 0.409 | 0.002 | 67324 | 986 |
| `large-n100-s3` | Insertion with local search | yes | 20000 | budget_exhausted | 1805.550 | 20.102 | 30508 | 9888 |
| `large-n200-s1` | Acceptance order | yes | 1 | complete | 0.753 | 0.007 | 161824 | 3154 |
| `large-n200-s1` | Constructive | yes | 1 | complete | 0.900 | 0.007 | 215660 | 1957 |
| `large-n200-s1` | Insertion with local search | yes | 20000 | budget_exhausted | 3831.181 | 41.523 | 145038 | 59291 |
| `large-n200-s2` | Acceptance order | yes | 1 | complete | 0.752 | 0.007 | 139585 | 3697 |
| `large-n200-s2` | Constructive | yes | 1 | complete | 0.887 | 0.003 | 219961 | 2005 |
| `large-n200-s2` | Insertion with local search | yes | 20000 | budget_exhausted | 3489.999 | 14.391 | 139585 | 3697 |
| `large-n200-s3` | Acceptance order | yes | 1 | complete | 0.774 | 0.002 | 145825 | 3336 |
| `large-n200-s3` | Constructive | yes | 1 | complete | 0.966 | 0.003 | 271322 | 1944 |
| `large-n200-s3` | Insertion with local search | yes | 20000 | budget_exhausted | 3658.924 | 7.995 | 140186 | 56632 |
