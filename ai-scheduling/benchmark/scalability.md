# Scalability of the heuristics (AI12.9)

- Generated: 2026-12-30T18:10:55+00:00 by `swipl benchmark/ai12_scalability.pl`
- Environment: SWI-Prolog 11.1.2, arm64-darwin, Apple M5 Pro
- Datasets: version 1 (`datasets.csv`), family `large`
- Times: 5 measurements of each method and dataset, after one warm-up run
- Feasible: `check_schedule/3` finds no problem in the schedule
- These results do not measure quality: no complete enumeration exists for these sizes. See `comparison.md`

## By number of pizzas

Median: mean of the medians of the datasets. Variation: standard deviation / mean, between the repetitions of one dataset (the largest) and between the datasets of the size.

| Method | Pizzas | Feasible | Ended before the budget | Median (ms) | Min (ms) | Max (ms) | Variation between repetitions | Variation between datasets | Time per sequence (us) |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| Acceptance order | 20 | 3 of 3 | 3 of 3 | 0.044 | 0.043 | 0.048 | 2.7% | 2.8% | 44.0 |
| Acceptance order | 50 | 3 of 3 | 3 of 3 | 0.103 | 0.099 | 0.107 | 1.1% | 3.0% | 102.8 |
| Acceptance order | 100 | 3 of 3 | 3 of 3 | 0.235 | 0.221 | 0.245 | 0.9% | 4.7% | 234.5 |
| Acceptance order | 200 | 3 of 3 | 3 of 3 | 0.578 | 0.561 | 0.602 | 0.9% | 2.2% | 578.3 |
| Constructive | 20 | 3 of 3 | 3 of 3 | 0.056 | 0.055 | 0.058 | 1.6% | 1.2% | 56.3 |
| Constructive | 50 | 3 of 3 | 3 of 3 | 0.137 | 0.133 | 0.154 | 6.5% | 2.3% | 137.0 |
| Constructive | 100 | 3 of 3 | 3 of 3 | 0.308 | 0.295 | 0.319 | 0.6% | 3.7% | 308.4 |
| Constructive | 200 | 3 of 3 | 3 of 3 | 0.748 | 0.732 | 0.771 | 0.9% | 2.0% | 748.1 |
| Insertion with local search | 20 | 3 of 3 | 3 of 3 | 38.837 | 16.564 | 80.930 | 1.5% | 88.9% | 16.5 |
| Insertion with local search | 50 | 3 of 3 | 0 of 3 | 811.517 | 797.845 | 832.058 | 0.9% | 1.5% | 40.6 |
| Insertion with local search | 100 | 3 of 3 | 0 of 3 | 1565.364 | 1499.394 | 1601.924 | 0.7% | 2.8% | 78.3 |
| Insertion with local search | 200 | 3 of 3 | 0 of 3 | 2556.126 | 2522.969 | 2600.646 | 0.5% | 1.2% | 127.8 |

## By dataset

Every repetition gave the same schedule. The objectives describe the schedule obtained; they have no reference.

| Dataset | Method | Feasible | Sequences evaluated | Search | Median (ms) | Std dev (ms) | Total waiting (s) | Total readiness gap (s) |
|---|---|---|--:|---|--:|--:|--:|--:|
| `large-n20-s1` | Acceptance order | yes | 1 | complete | 0.045 | 0.001 | 2327 | 385 |
| `large-n20-s1` | Constructive | yes | 1 | complete | 0.056 | 0.001 | 2491 | 243 |
| `large-n20-s1` | Insertion with local search | yes | 1298 | local_optimum | 21.121 | 0.308 | 2061 | 255 |
| `large-n20-s2` | Acceptance order | yes | 1 | complete | 0.044 | 0.001 | 3711 | 279 |
| `large-n20-s2` | Constructive | yes | 1 | complete | 0.057 | 0.001 | 4198 | 173 |
| `large-n20-s2` | Insertion with local search | yes | 1020 | local_optimum | 16.786 | 0.179 | 3088 | 816 |
| `large-n20-s3` | Acceptance order | yes | 1 | complete | 0.043 | 0.000 | 2667 | 397 |
| `large-n20-s3` | Constructive | yes | 1 | complete | 0.056 | 0.000 | 3330 | 231 |
| `large-n20-s3` | Insertion with local search | yes | 4725 | local_optimum | 78.606 | 1.083 | 2148 | 292 |
| `large-n50-s1` | Acceptance order | yes | 1 | complete | 0.105 | 0.001 | 11309 | 869 |
| `large-n50-s1` | Constructive | yes | 1 | complete | 0.138 | 0.007 | 14938 | 496 |
| `large-n50-s1` | Insertion with local search | yes | 20000 | budget_exhausted | 804.727 | 7.195 | 10339 | 1086 |
| `large-n50-s2` | Acceptance order | yes | 1 | complete | 0.099 | 0.000 | 12427 | 862 |
| `large-n50-s2` | Constructive | yes | 1 | complete | 0.133 | 0.009 | 14068 | 442 |
| `large-n50-s2` | Insertion with local search | yes | 20000 | budget_exhausted | 804.196 | 6.913 | 10326 | 2747 |
| `large-n50-s3` | Acceptance order | yes | 1 | complete | 0.104 | 0.001 | 12480 | 779 |
| `large-n50-s3` | Constructive | yes | 1 | complete | 0.139 | 0.006 | 15634 | 511 |
| `large-n50-s3` | Insertion with local search | yes | 20000 | budget_exhausted | 825.627 | 5.351 | 9619 | 2034 |
| `large-n100-s1` | Acceptance order | yes | 1 | complete | 0.222 | 0.002 | 34268 | 1821 |
| `large-n100-s1` | Constructive | yes | 1 | complete | 0.296 | 0.000 | 47292 | 1260 |
| `large-n100-s1` | Insertion with local search | yes | 20000 | budget_exhausted | 1516.163 | 10.662 | 34047 | 1993 |
| `large-n100-s2` | Acceptance order | yes | 1 | complete | 0.244 | 0.002 | 39086 | 1718 |
| `large-n100-s2` | Constructive | yes | 1 | complete | 0.318 | 0.001 | 68773 | 1030 |
| `large-n100-s2` | Insertion with local search | yes | 20000 | budget_exhausted | 1581.604 | 5.949 | 38495 | 1814 |
| `large-n100-s3` | Acceptance order | yes | 1 | complete | 0.237 | 0.002 | 35287 | 1504 |
| `large-n100-s3` | Constructive | yes | 1 | complete | 0.312 | 0.002 | 67324 | 1003 |
| `large-n100-s3` | Insertion with local search | yes | 20000 | budget_exhausted | 1598.326 | 3.934 | 30543 | 10069 |
| `large-n200-s1` | Acceptance order | yes | 1 | complete | 0.571 | 0.005 | 161824 | 3332 |
| `large-n200-s1` | Constructive | yes | 1 | complete | 0.735 | 0.004 | 215660 | 1957 |
| `large-n200-s1` | Insertion with local search | yes | 20000 | budget_exhausted | 2531.805 | 11.894 | 145038 | 59421 |
| `large-n200-s2` | Acceptance order | yes | 1 | complete | 0.571 | 0.005 | 139585 | 3768 |
| `large-n200-s2` | Constructive | yes | 1 | complete | 0.746 | 0.005 | 219961 | 2005 |
| `large-n200-s2` | Insertion with local search | yes | 20000 | budget_exhausted | 2546.082 | 9.752 | 139585 | 3768 |
| `large-n200-s3` | Acceptance order | yes | 1 | complete | 0.593 | 0.005 | 145825 | 3479 |
| `large-n200-s3` | Constructive | yes | 1 | complete | 0.764 | 0.007 | 271322 | 1950 |
| `large-n200-s3` | Insertion with local search | yes | 20000 | budget_exhausted | 2590.491 | 8.810 | 142050 | 57084 |
