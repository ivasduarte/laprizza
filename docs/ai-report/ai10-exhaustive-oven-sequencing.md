# AI10 - Complexity of Exhaustive Oven Sequencing

> *As a Project Manager, I want the complexity of enumerating oven sequences measured in Prolog, so that the practical limits of exhaustive search are understood.*

This section is part of the consolidated AI technical report (AI11, part 2). Code: `ai-scheduling/schedule_model.pl` (shared model), `ai-scheduling/exhaustive.pl` (enumeration), `ai-scheduling/benchmark/benchmark_instances.pl` (benchmark instances, shared with AI12), `ai-scheduling/benchmark/ai10_benchmark.pl` (benchmark runner). Measured results: `ai-scheduling/benchmark/results.md` and `results.csv`. How the code works: [Measure the Complexity of Exhaustive Sequencing](../flows/ai-preparation-scheduling/exhaustive-sequencing.md).

## 1. Search space and model

- **Search space:** every permutation of the N pizza work items. A permutation is the *dispatch sequence*: the order in which pizzas get an assembly employee and then an oven slot.
- **One shared model** (`schedule_model.pl`) for the exhaustive search (AI10), the scheduler (AI07) and the two heuristics (AI12), so every algorithm uses the same durations, decoder and objective.
- **Pizzas with the same recipe stay distinct work items.** No symmetry reduction and no pruning are applied, so a complete run evaluates exactly N! sequences.

### 1.1 Decoder: permutation → feasible two-stage schedule

The rule is deterministic, so each permutation has exactly one schedule (`decode_prepared/3`):

1. Pizzas are taken in sequence order. Each one is fully assigned before the next is considered, and no later pizza is inserted into an earlier idle gap.
2. **Assembly** is ready at the pizza release time. The release time equals the recorded client-submission confirmation time of its table, and `validate_instance/1` rejects a release before confirmation.
3. **Employee choice (best fit):** among the employees already free at the ready time, take the one that became free last. If none is free, take the one that becomes free first. Ties are broken by declaration order.
4. **Cooking** is ready when assembly ends. The oven slot is chosen with the same best-fit rule over all slots (ovens in declaration order, slots `1..Slots`). Cooking does not use an employee.
5. Start = max(ready time, resource free time); end = start + duration. Activities are never interrupted.

Best fit keeps the resources that became free earlier for later pizzas that are ready sooner, so fewer sequences are hurt by an avoidable wait.

### 1.2 Objective (lexicographic)

For each table-service group *g* (equal weight):

- waiting(g) = last cooking end of g − confirmation time of g
- gap(g) = last cooking end − first cooking end (0 for a single-pizza table)

A schedule is better when it has a smaller **Σ waiting**; when the totals are equal, the smaller **Σ gap** wins (`key_better/2`). When two sequences tie on both, the first one in enumeration order is kept (strict improvement only), so the result is reproducible.

### 1.3 Independent feasibility check

`check_schedule/3` verifies the rules directly, without replaying the decoder: every pizza is scheduled once; assembly starts no earlier than release, confirmation or employee availability; durations are unchanged; cooking starts after assembly; slots are valid; and there are no overlaps on any employee or oven slot. The tests decode every permutation of a 5-pizza instance and check that each schedule is feasible.

## 2. Benchmark instance (fixed rules)

`benchmark_instance(N, Instance)` in `benchmark/benchmark_instances.pl` generates the instance for each N deterministically (no random numbers, so no seed):

| Rule | Value |
|---|---|
| Recipe of pizza *i* | recipe `(i−1) mod 6` from the table below |
| Table membership | pizzas grouped in order into tables of 2, 1, 3, 2, 1, 3, … pizzas |
| Confirmation / release | table *j* confirmed at 15·(j−1) s; its pizzas are released at that time |
| Employees | `e1`, `e2`, both available from 0 |
| Ovens | `o1` with 2 slots, `o2` with 1 slot, both available from 0 |
| Durations | Sprint 3 timing rules (`assembly_seconds/2`, `cooking_seconds/2`) |

Recipes, as `recipe(DoughUnits, SauceEntries, CheeseEntries, ToppingEntries)`:

| # | Recipe | Assembly (s) | Cooking (s) |
|---|---|---:|---:|
| 1 | `recipe(2,1,1,2)` (statement example) | 55 | 80 |
| 2 | `recipe(3,1,1,2)` (statement example) | 63 | 90 |
| 3 | `recipe(1,1,1,0)` | 41 | 60 |
| 4 | `recipe(2,1,1,3)` (statement example) | 58 | 85 |
| 5 | `recipe(2,0,1,1)` (no sauce entry) | 36 | 75 |
| 6 | `recipe(1,1,1,2)` | 47 | 70 |

The resulting instances therefore contain multi-pizza and single-pizza tables, different dough quantities and different topping counts. The AI12 heuristic comparisons must use the same instances and rules. They load `benchmark_instances.pl`, which only defines the instances and runs nothing when loaded, so both experiments share one source of truth (tested in `test/benchmark_instances.plt`).

## 3. Complexity

- **Number of sequences:** N!. Each extra pizza multiplies the search space by N (10! = 3,628,800; 12! = 479,001,600).
- **Cost per sequence:**
  - generating the next permutation (`lists:permutation/2`, by backtracking);
  - decoding it: O(N·(E+S)) for E employees and S oven slots, which is O(N) for a fixed kitchen;
  - evaluating the objective: grouping the cooking ends by table (`keysort`), O(N log N);
  - checking feasibility: **not repeated for each sequence**. The decoder builds feasible schedules by construction (each start is the maximum of the ready time and the resource free time). Feasibility is verified instead by the independent checker `check_schedule/3` on every sequence of the 5-pizza test instance and on the best schedule of the 6-pizza test instance. If it ran on every sequence it would add about O(N log N) per sequence (sorting the intervals per employee and per slot), so the total order would stay O(N!·N log N) but with a larger constant.
- **Total time:** O(N!·N log N). In practice the time ratio between N and N−1 is slightly above N.
- **Memory:** the enumeration is **streamed**, not materialised. Permutations are produced on backtracking inside a failure-driven loop, and only the counter and the best sequence so far are kept in non-backtrackable state (`nb_setarg/3`). Memory is O(N) and does not grow with N!. Materialising them instead would cost about 0.9 GB for the list cells alone at N = 10 (estimate: 3,628,800 lists × 10 cells × 24 bytes on 64-bit SWI-Prolog), and about 140 GB at N = 12.

## 4. Results

Run of 2026-12-04, 15:58 (`swipl benchmark/ai10_benchmark.pl -- --max-n 12 --reps 5 --budget 600`), source: `ai-scheduling/benchmark/results.md` and `results.csv`.

- **Hardware:** Lenovo IdeaPad Slim 3 laptop, AMD Ryzen 7 5825U (8 cores, 16 logical CPUs), 13.8 GB usable RAM, on mains power. The CPU name and the RAM come from `Get-CimInstance Win32_Processor` and `Win32_ComputerSystem`, because on Windows the benchmark only records the processor family (`AMD64 Family 25 Model 80`).
- **Software:** SWI-Prolog 11.0.1 (x64-win64) on Windows 11, run from an MSYS2 UCRT64 shell.
- **Repetitions:** 5 per completed N, each starting from a fresh garbage collection.
- **Budgets:** time, 600 s per run; memory, the Prolog stack limit of 1 GiB (1,073,741,824 bytes). A size is only enumerated completely when it fits both budgets. Because the enumeration is streamed, the memory budget was never the binding limit; time was.
- **Wall time** covers the complete call: enumeration, best-sequence selection, and decoding of the best sequence into its schedule and metrics.

| N | N! (theoretical) | Evaluated | Status | Wall time mean (s) | Min (s) | Max (s) | Std dev (s) | Best total waiting (s) | Best total gap (s) |
|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|
| 1 | 1 | 1 | measured | 0.0002 | 0.0001 | 0.0005 | 0.0002 | 135 | 0 |
| 2 | 2 | 2 | measured | 0.0001 | 0.0001 | 0.0002 | 0.0000 | 153 | 18 |
| 3 | 6 | 6 | measured | 0.0004 | 0.0004 | 0.0004 | 0.0000 | 292 | 38 |
| 4 | 24 | 24 | measured | 0.0012 | 0.0011 | 0.0016 | 0.0002 | 467 | 14 |
| 5 | 120 | 120 | measured | 0.0041 | 0.0028 | 0.0052 | 0.0011 | 490 | 60 |
| 6 | 720 | 720 | measured | 0.0193 | 0.0174 | 0.0245 | 0.0031 | 496 | 30 |
| 7 | 5,040 | 5,040 | measured | 0.1920 | 0.1688 | 0.2197 | 0.0185 | 686 | 55 |
| 8 | 40,320 | 40,320 | measured | 1.3966 | 1.1939 | 1.6547 | 0.2247 | 755 | 60 |
| 9 | 362,880 | 362,880 | measured | 13.4184 | 12.4109 | 15.6397 | 1.3232 | 907 | 67 |
| 10 | 3,628,800 | 3,628,800 | measured | 144.9338 | 139.5208 | 153.6662 | 7.1053 | 1152 | 103 |
| 11 | 39,916,800 | 14,419,886 (partial) | timed out at 600 s | 1753.7 (estimated) | - | - | - | not claimed (best evaluated 1196) | not claimed (91) |
| 12 | 479,001,600 | 0 | not run | 22957.5 (estimated) | - | - | - | - | - |

Best sequences (complete runs, from `results.md`):

- N=1: p01
- N=2: p01, p02
- N=3: p02, p03, p01
- N=4: p03, p04, p02, p01
- N=5: p02, p03, p01, p04, p05
- N=6: p01, p02, p03, p04, p06, p05
- N=7: p02, p03, p01, p07, p04, p05, p06
- N=8: p01, p02, p03, p08, p07, p04, p05, p06
- N=9: p02, p03, p09, p01, p08, p07, p04, p05, p06
- N=10: p02, p03, p09, p01, p10, p08, p07, p04, p05, p06

**Memory.** The peak working set of the `swipl` process was 16.7 MB during N = 9, 16.9 MB during N = 10 (earlier run, same machine) and 16.8 MB during N = 11 in this run, read with `Get-Process swipl` (`PeakWorkingSet64`). The number of sequences grows about 110 times from N = 9 to N = 11 while the peak stays the same, which confirms that streamed enumeration does not grow with N!. The Prolog global stack in use after N = 10 was 123,640 bytes (`results.md`). The working set includes the SWI-Prolog runtime and its DLLs, so it is a constant overhead, not data kept by the search.

**Growth** (from the table): t(9)/t(8) = 13.42/1.40 ≈ 9.6 and t(10)/t(9) = 144.93/13.42 ≈ 10.8. Both ratios are close to N, as expected from N! sequences with a per-sequence cost that grows slowly with N.
- N = 11 evaluated 14,419,886 sequences (36.1 % of 11!) in 600 s. That rate projects to about 1,661 s for a full run, close to the factorial estimate of about 1,754 s (≈ 29 min).
- N = 12 is estimated at about 22,958 s (≈ 6.4 h).
- **Under a 10-minute budget, full enumeration is practical up to N = 10 on this machine.**

**Variability.** The standard deviation was 16 % of the mean for N = 8, 9.9 % for N = 9 and 4.9 % for N = 10. The larger relative spread at small N comes from the laptop: CPU frequency scaling under the Windows power plan and background processes affect runs of about one second more than runs of minutes. Every repetition selected the same sequence.

Reading the table:

- Rows marked **measured** enumerated all N! sequences (Evaluated = N!), and the best objective values are those of the best sequence in that space.
- A **timed-out** row stopped at the budget. Its *Evaluated* count is partial and its best values are **not** claimed as the best of all sequences; they are only the best among the sequences evaluated.
- **Estimated** values are extrapolations, not measurements. Estimation method: t(N) ≈ t(Nₘ) · (N!/Nₘ!) · (N/Nₘ), where Nₘ is the largest completely measured N and t(Nₘ) its mean wall time. The N/Nₘ factor accounts for the linear decode cost per sequence.
- Timing variability is reported as min, max and sample standard deviation over the repetitions. Every repetition must select the same sequence (`repeat_run/4`); a different result would stop the benchmark.

## 5. Best permutation under a fixed decoder vs. the global optimum

The exhaustive result is the best **permutation under this decoder**, not necessarily the optimum of the full multi-resource scheduling problem:

- The decoder is greedy. It never keeps a slot free for a later pizza and never lets a later pizza in the sequence use an idle gap left before an earlier one, so some feasible schedules (for example, keeping an oven slot free for a pizza of a nearly finished table) cannot be produced by any permutation.
- The resource rule is fixed (best fit, ties by declaration order). A schedule that needs a different employee or slot choice for the same sequence is outside the search space.
- One permutation orders both stages. Schedules in which the cooking order differs from the assembly order only appear when the decoder itself produces that difference (different employees finishing at different times).

The results of section 4 measure the decoder alone. Since AI12, the plans and the comparisons also delay some cookings to make the readiness gap smaller, with the same total waiting ([Readiness-Gap Post-Optimization](../flows/ai-preparation-scheduling/readiness-gap.md)). The benchmark of AI10 leaves that step out (`close_gaps(false)`), so its values can still be reproduced.

Proving global optimality would require searching start times and resource assignments too, for example with constraint programming (`clpfd`) or branch and bound over all assignments. That is outside the scope of AI10. The heuristics (AI12) are compared against the best *enumerated* reference and report a gap to that reference, not an optimality gap ([results](./ai12-scheduling-heuristics.md#51-quality)).

## 6. Reproducing

```bash
cd ai-scheduling
./run-tests.sh      # includes test/schedule_model.plt, test/exhaustive.plt, test/benchmark_instances.plt
swipl benchmark/ai10_benchmark.pl -- --max-n 12 --reps 5 --budget 600
# writes benchmark/results.md and benchmark/results.csv
```

Options: `--min-n`, `--max-n`, `--reps` (repetitions per completed N), `--budget` (seconds per run), `--out` (base name of the output files). After the first timed-out N, larger N are only estimated.

## 7. Limitations

- Wall-clock times depend on the machine, its power plan and its load. On Windows, `results.md` records only the processor family and no peak memory, so the CPU model and the peak working set were read separately (section 4).
- The time budget is checked with `call_with_time_limit/2`, so a run can overrun it by the cost of the sequence being evaluated (microseconds).
- Release times equal table confirmation times in the benchmark. Different releases per pizza are supported by the model but not exercised by the complexity benchmark.
