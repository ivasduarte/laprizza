# AI07 - Scheduling Scenarios: Input Data and Expected Results

The two demonstration cases of AI07: a small case solved by exhaustive search, and a case with several employees, ovens and pizzas cooking at the same time. Together they include two multi-pizza tables, a single-pizza table, dough of 1, 2 and 3 units, different recipes, a BOM with two separate topping entries, and a tie in total waiting resolved by the readiness gap.

| Scenario | Fixture | Tests |
|---|---|---|
| Small exhaustive case | `ai-scheduling/fixtures/scenario-small-exhaustive.json` | `test/schedule_scenarios.plt`, group `small_exhaustive_case` |
| Multi-resource case | `ai-scheduling/fixtures/scenario-multi-resource.json` | `test/schedule_scenarios.plt`, group `multi_resource_case` |

Each fixture holds the request, the snapshot and the `expected` values. The durations and the baselines were calculated by hand (below). The tests also check every plan with a verifier written in the test file, which works on the result JSON only (durations add up, cooking after assembly, one pizza per employee, slots never exceeded, no start before release), so an error of the production checker cannot hide an error of the plan. The group `verifier_is_not_vacuous` shows that this verifier rejects a tampered plan.

## 1. Common data

- **Plan origin:** `2026-12-10T10:00:00+00:00` (offset 0). All times below are seconds from the origin.
- **Timing rule** (rule version 2, size `size-m`): assembly 20/5, sauce 10/3, 3 per cheese or topping entry; cooking 60, +10 per dough unit above one, +5 per topping entry.
- **Recipes** (D = dough units, S/C/T = sauce, cheese and topping entries):

| Recipe | D | S | C | T | Assembly | Cooking |
|---|---:|---:|---:|---:|---|---|
| 2 dough, sauce, cheese, 2 toppings | 2 | 1 | 1 | 2 | 20+10 + 10+6 + 3·3 = **55** | 60+10 + 5·2 = **80** |
| 1 dough, sauce, cheese | 1 | 1 | 1 | 0 | 20+5 + 10+3 + 3 = **41** | 60 = **60** |
| 1 dough, cheese (no sauce) | 1 | 0 | 1 | 0 | 20+5 + 3 = **28** | 60 = **60** |
| 3 dough, sauce, cheese, 2 toppings | 3 | 1 | 1 | 2 | 20+15 + 10+9 + 3·3 = **63** | 60+20 + 5·2 = **90** |
| 2 dough, sauce, cheese, 3 toppings | 2 | 1 | 1 | 3 | 20+10 + 10+6 + 3·4 = **58** | 60+10 + 5·3 = **85** |
| 1 dough, cheese, 1 topping (no sauce) | 1 | 0 | 1 | 1 | 20+5 + 3·2 = **31** | 60 + 5 = **65** |

The first, fourth and fifth rows are the examples of the statement (55/80, 63/90, 58/85).

## 2. Small exhaustive case

One employee (`emp-1`), one oven with 3 slots (`oven-1`, so no pizza waits for the oven). All orders confirmed and released at 0.

| Pizza | Table (marker) | `acceptanceSeq` | Recipe | Assembly | Cooking |
|---|---|---:|---|---:|---:|
| `p1` | `grp-t1` (M07) | 1 | 1 dough, sauce, cheese | 41 | 60 |
| `m1` | `grp-t1` (M07) | 2 | 1 dough, cheese | 28 | 60 |
| `b1` | `grp-t2` (M12) | 3 | 2 dough, sauce, cheese, **two separate topping entries** | 55 | 80 |

**Baseline** (acceptance order `p1, m1, b1`):

| Pizza | Employee | Assembly | Oven / slot | Cooking |
|---|---|---|---|---|
| `p1` | emp-1 | 0 → 41 | oven-1 / 1 | 41 → 101 |
| `m1` | emp-1 | 41 → 69 | oven-1 / 2 | 69 → 129 |
| `b1` | emp-1 | 69 → 124 | oven-1 / 1 | 124 → 204 |

`grp-t1` waits 129 with gap 129 − 101 = 28; `grp-t2` waits 204 with gap 0. **Total waiting 333, total gap 28, plan finish 204.**

**Every sequence** (3! = 6), decoded with the same rule:

| Sequence | Total waiting | Total gap | |
|---|---:|---:|---|
| `b1, p1, m1` | **319** | **28** | Best |
| `b1, m1, p1` | 319 | 41 | Same waiting, larger gap |
| `p1, m1, b1` | 333 | 28 | Baseline |
| `m1, p1, b1` | 333 | 41 | |
| `m1, b1, p1` | 347 | 96 | |
| `p1, b1, m1` | 360 | 83 | |

**Exhaustive** (`evaluated: 6`, `theoreticalPermutations: 6`, `status: complete`): `b1, p1, m1`.

| Pizza | Employee | Assembly | Oven / slot | Cooking |
|---|---|---|---|---|
| `b1` | emp-1 | 0 → 55 | oven-1 / 1 | 55 → 135 |
| `p1` | emp-1 | 55 → 96 | oven-1 / 2 | 96 → 156 |
| `m1` | emp-1 | 96 → 124 | oven-1 / 3 | 124 → 184 |

`grp-t1` waits 184 with gap 28; `grp-t2` waits 135. **Total waiting 319, total gap 28, plan finish 184.** The tie at 319 (and the one at 333) is decided by the readiness gap: serving `p1` before `m1` brings the two pizzas of M07 closer together (28 instead of 41).

## 3. Multi-resource case

Two employees (`emp-1`, `emp-2`), `oven-1` with 2 slots and `oven-2` with 1 slot. Table M15 is confirmed and released 30 s after the others.

| Pizza | Table (marker) | `acceptanceSeq` | Release | Recipe | Assembly | Cooking |
|---|---|---:|---:|---|---:|---:|
| `a1` | `grp-t1` (M07) | 1 | 0 | 2 dough, sauce, cheese, 2 toppings | 55 | 80 |
| `b1` | `grp-t2` (M12) | 2 | 0 | 1 dough, sauce, cheese | 41 | 60 |
| `a2` | `grp-t1` (M07) | 3 | 0 | 3 dough, sauce, cheese, 2 toppings | 63 | 90 |
| `b2` | `grp-t2` (M12) | 4 | 0 | 2 dough, sauce, cheese, 3 toppings | 58 | 85 |
| `c` | `grp-t3` (M15) | 5 | 30 | 1 dough, cheese, 1 topping | 31 | 65 |

**Baseline** (acceptance order `a1, b1, a2, b2, c`), operation by operation:

| Pizza | Employee | Assembly | Oven / slot | Cooking | Choice |
|---|---|---|---|---|---|
| `a1` | emp-1 | 0 → 55 | oven-1 / 1 | 55 → 135 | Both employees free at 0: declaration order |
| `b1` | emp-2 | 0 → 41 | oven-1 / 2 | 41 → 101 | Only emp-2 free |
| `a2` | emp-2 | 41 → 104 | oven-1 / 2 | 104 → 194 | Free at 104: oven-1/2 (free at 101) and oven-2 (free at 0); best fit takes the one freed last |
| `b2` | emp-1 | 55 → 113 | oven-2 / 1 | 113 → 198 | Only oven-2 free at 113 |
| `c` | emp-2 | 104 → 135 | oven-1 / 1 | 135 → 200 | Released at 30, emp-2 free first (104); oven-1/1 free at 135 |

From 113 to 135, `a1`, `a2` and `b2` cook at the same time in both ovens.

| Table | Confirmed | First ready | Last ready | Waiting | Gap |
|---|---:|---:|---:|---:|---:|
| `grp-t1` (M07) | 0 | 135 | 194 | 194 | 59 |
| `grp-t2` (M12) | 0 | 101 | 198 | 198 | 97 |
| `grp-t3` (M15) | 30 | 200 | 200 | 170 | 0 |

**Total waiting 562, total gap 156, plan finish 200.** The single-pizza table waits from its own confirmation (200 − 30) and has no gap.

**Exhaustive** (`evaluated: 120`, `theoreticalPermutations: 120`, `status: complete`): total waiting **467**, total gap **48**, plan finish 217. Two sequences tie on both objectives, `b1, b2, c, a2, a1` and `b2, b1, c, a2, a1`; the first in enumeration order is kept. This optimum was found by complete enumeration and cross-checked with an independent implementation of the decoder, not by hand.

| Pizza | Employee | Assembly | Oven / slot | Cooking |
|---|---|---|---|---|
| `b1` | emp-1 | 0 → 41 | oven-1 / 1 | 41 → 101 |
| `b2` | emp-2 | 0 → 58 | oven-1 / 2 | 58 → 143 |
| `c` | emp-1 | 41 → 72 | oven-2 / 1 | 72 → 137 |
| `a2` | emp-2 | 58 → 121 | oven-1 / 1 | 121 → 211 |
| `a1` | emp-1 | 72 → 127 | oven-2 / 1 | 137 → 217 |

| Table | Waiting | Gap |
|---|---:|---:|
| `grp-t1` (M07) | 217 | 6 |
| `grp-t2` (M12) | 143 | 42 |
| `grp-t3` (M15) | 107 | 0 |

The exhaustive plan is 95 s better in total waiting than the baseline, but finishes 17 s later (217 instead of 200): the objective is the table waiting, not the plan finish time. `a1` waits 10 s for `oven-2` after its assembly (127 → 137), which the decoder allows because cooking starts at `max(assembly end, slot free)`.

## 4. Contract example

`ai-scheduling/fixtures/schedule-example.json` is the example of the [Scheduling Contract](./schedule-contract.md#3-result): two employees, `oven-1` (2 slots), `oven-2` (1 slot), M03 already started (one pizza ready at -14 and one in the oven until 20, confirmed 120 s before the origin), M07 with two pizzas (2 and 3 dough units) and M12 with one pizza confirmed 10 s later. Baseline: total waiting 439 (140 + 153 + 146), total gap 52 (34 + 18 + 0), plan finish 156. Release offsets -120, -120, 0, 0 and 10. Without the started order the waiting pizzas have the same activities and the totals are 299 and 18 (`waiting_pizzas_have_the_same_activities_without_the_started_order`). The two availability overrides (a blocking interval of `emp-2` that ended before the origin, `oven-2` back in service before it) change nothing (`overrides_of_the_past_change_nothing`).

## 5. Worked example of the Sprint 3 guide

The step-by-step guide of the sprint (chapter 4) calculates two pizzas by hand. They are regression tests of the model (`schedule_model.plt`):

| Pizza | D | S | C | T | Assembly | Cooking | Test |
|---|---:|---:|---:|---:|---:|---:|---|
| 2 dough, sauce, cheese, 2 toppings | 2 | 1 | 1 | 2 | 20+10 + 10+6 + 3·3 = **55** | 60+10 + 5·2 = **80** | `guide_worked_example_durations` |
| 1 dough, sauce | 1 | 1 | 0 | 0 | 20+5 + 10+3 = **38** | **60** | `guide_worked_example_durations` |

Timeline (`guide_worked_example_timeline`): the simple pizza released at 0 and the other at 30, one employee, one oven with 2 slots. Simple: assembly 0 → 38, cooking 38 → 98. Other: assembly 38 → 93 (the employee is busy until 38), cooking 93 → 173. Ready at 98 and 173, as in the guide.

The guide always adds the sauce step `(10 + 3·D)`. The model adds it only when the BOM has a sauce entry, as the statement says, so a pizza without sauce has no sauce step: 1 dough unit and nothing else = 25 / 60 (`guide_simple_pizza_without_sauce`). Both give the same values whenever the pizza has sauce.

## 6. Planning never changes the inputs

The tests compare the request before and after the calculation (`planning_changes_nothing_in_the_input`, `the_result_changes_nothing_in_the_request`). A presentation speed of the viewer sent in the request (`playbackSpeed: 10`) gives exactly the same plan (`viewer_acceleration_does_not_change_the_plan`): acceleration changes the playback, never the planned times.

## 7. Reproducing

```bash
cd ai-scheduling
./run-tests.sh                                              # every suite
swipl -q -g run_tests -t halt test/schedule_scenarios.plt   # only these scenarios
```
