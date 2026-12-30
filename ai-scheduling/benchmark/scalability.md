# Scalability of the heuristics (AI12.9)

- Generated: 2026-12-30T18:35:17+00:00 by `swipl benchmark/ai12_scalability.pl`
- Environment: SWI-Prolog 11.1.2, arm64-darwin, Apple M5 Pro
- Datasets: version 1 (`datasets.csv`), family `large`
- Times: 5 measurements of each method and dataset, after one warm-up run
- Feasible: `check_schedule/3` finds no problem in the schedule
- These results do not measure quality: no complete enumeration exists for these sizes. See `comparison.md`

## By number of pizzas

Median: mean of the medians of the datasets. Variation: standard deviation / mean, between the repetitions of one dataset (the largest) and between the datasets of the size.

| Method | Pizzas | Feasible | Ended before the budget | Median (ms) | Min (ms) | Max (ms) | Variation between repetitions | Variation between datasets | Time per sequence (us) |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| Acceptance order | 20 | 3 of 3 | 3 of 3 | 0.045 | 0.044 | 0.047 | 2.0% | 1.6% | 45.0 |
| Acceptance order | 50 | 3 of 3 | 3 of 3 | 0.109 | 0.103 | 0.116 | 3.1% | 4.6% | 108.8 |
| Acceptance order | 100 | 3 of 3 | 3 of 3 | 0.246 | 0.234 | 0.257 | 1.1% | 3.4% | 246.4 |
| Acceptance order | 200 | 3 of 3 | 3 of 3 | 0.589 | 0.579 | 0.618 | 1.3% | 1.7% | 589.3 |
| Constructive | 20 | 3 of 3 | 3 of 3 | 0.058 | 0.056 | 0.060 | 1.7% | 1.3% | 58.4 |
| Constructive | 50 | 3 of 3 | 3 of 3 | 0.145 | 0.138 | 0.162 | 6.0% | 5.7% | 145.0 |
| Constructive | 100 | 3 of 3 | 3 of 3 | 0.322 | 0.310 | 0.333 | 1.5% | 2.5% | 322.1 |
| Constructive | 200 | 3 of 3 | 3 of 3 | 0.755 | 0.740 | 0.773 | 0.6% | 1.9% | 755.0 |
| Insertion with local search | 20 | 3 of 3 | 3 of 3 | 40.527 | 17.370 | 82.838 | 1.0% | 88.4% | 17.2 |
| Insertion with local search | 50 | 3 of 3 | 0 of 3 | 854.355 | 820.778 | 912.981 | 2.0% | 3.6% | 42.7 |
| Insertion with local search | 100 | 3 of 3 | 0 of 3 | 1611.088 | 1547.413 | 1676.570 | 0.9% | 3.2% | 80.6 |
| Insertion with local search | 200 | 3 of 3 | 0 of 3 | 2588.205 | 2561.986 | 2614.677 | 0.4% | 0.8% | 129.4 |

## By dataset

Every repetition gave the same schedule. The objectives describe the schedule obtained; they have no reference.

| Dataset | Method | Feasible | Sequences evaluated | Search | Median (ms) | Std dev (ms) | Total waiting (s) | Total readiness gap (s) |
|---|---|---|--:|---|--:|--:|--:|--:|
| `large-n20-s1` | Acceptance order | yes | 1 | complete | 0.045 | 0.001 | 2327 | 385 |
| `large-n20-s1` | Constructive | yes | 1 | complete | 0.059 | 0.001 | 2491 | 243 |
| `large-n20-s1` | Insertion with local search | yes | 1298 | local_optimum | 22.335 | 0.176 | 2061 | 255 |
| `large-n20-s2` | Acceptance order | yes | 1 | complete | 0.046 | 0.000 | 3711 | 279 |
| `large-n20-s2` | Constructive | yes | 1 | complete | 0.059 | 0.001 | 4198 | 173 |
| `large-n20-s2` | Insertion with local search | yes | 1020 | local_optimum | 17.454 | 0.167 | 3088 | 816 |
| `large-n20-s3` | Acceptance order | yes | 1 | complete | 0.044 | 0.000 | 2667 | 397 |
| `large-n20-s3` | Constructive | yes | 1 | complete | 0.057 | 0.001 | 3330 | 231 |
| `large-n20-s3` | Insertion with local search | yes | 4725 | local_optimum | 81.791 | 0.506 | 2148 | 292 |
| `large-n50-s1` | Acceptance order | yes | 1 | complete | 0.108 | 0.001 | 11309 | 869 |
| `large-n50-s1` | Constructive | yes | 1 | complete | 0.143 | 0.009 | 14938 | 496 |
| `large-n50-s1` | Insertion with local search | yes | 20000 | budget_exhausted | 843.948 | 4.990 | 10339 | 1086 |
| `large-n50-s2` | Acceptance order | yes | 1 | complete | 0.104 | 0.001 | 12427 | 862 |
| `large-n50-s2` | Constructive | yes | 1 | complete | 0.138 | 0.001 | 14068 | 442 |
| `large-n50-s2` | Insertion with local search | yes | 20000 | budget_exhausted | 830.533 | 5.891 | 10326 | 2747 |
| `large-n50-s3` | Acceptance order | yes | 1 | complete | 0.114 | 0.003 | 12480 | 779 |
| `large-n50-s3` | Constructive | yes | 1 | complete | 0.154 | 0.003 | 15634 | 511 |
| `large-n50-s3` | Insertion with local search | yes | 20000 | budget_exhausted | 888.583 | 18.165 | 9619 | 2034 |
| `large-n100-s1` | Acceptance order | yes | 1 | complete | 0.238 | 0.003 | 34268 | 1821 |
| `large-n100-s1` | Constructive | yes | 1 | complete | 0.314 | 0.005 | 47292 | 1260 |
| `large-n100-s1` | Insertion with local search | yes | 20000 | budget_exhausted | 1554.863 | 8.505 | 34047 | 1993 |
| `large-n100-s2` | Acceptance order | yes | 1 | complete | 0.255 | 0.002 | 39086 | 1718 |
| `large-n100-s2` | Constructive | yes | 1 | complete | 0.330 | 0.001 | 68773 | 1030 |
| `large-n100-s2` | Insertion with local search | yes | 20000 | budget_exhausted | 1653.956 | 14.137 | 38495 | 1814 |
| `large-n100-s3` | Acceptance order | yes | 1 | complete | 0.246 | 0.002 | 35287 | 1504 |
| `large-n100-s3` | Constructive | yes | 1 | complete | 0.322 | 0.001 | 67324 | 1003 |
| `large-n100-s3` | Insertion with local search | yes | 20000 | budget_exhausted | 1624.445 | 7.273 | 30543 | 10069 |
| `large-n200-s1` | Acceptance order | yes | 1 | complete | 0.584 | 0.005 | 161824 | 3332 |
| `large-n200-s1` | Constructive | yes | 1 | complete | 0.750 | 0.005 | 215660 | 1957 |
| `large-n200-s1` | Insertion with local search | yes | 20000 | budget_exhausted | 2580.296 | 9.187 | 145038 | 59421 |
| `large-n200-s2` | Acceptance order | yes | 1 | complete | 0.583 | 0.003 | 139585 | 3768 |
| `large-n200-s2` | Constructive | yes | 1 | complete | 0.744 | 0.005 | 219961 | 2005 |
| `large-n200-s2` | Insertion with local search | yes | 20000 | budget_exhausted | 2573.360 | 7.473 | 139585 | 3768 |
| `large-n200-s3` | Acceptance order | yes | 1 | complete | 0.601 | 0.008 | 145825 | 3479 |
| `large-n200-s3` | Constructive | yes | 1 | complete | 0.771 | 0.002 | 271322 | 1950 |
| `large-n200-s3` | Insertion with local search | yes | 20000 | budget_exhausted | 2610.960 | 2.676 | 142050 | 57084 |
