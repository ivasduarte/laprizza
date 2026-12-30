# Benchmark Datasets (AI12.7)

| Attribute | Value |
| --------- | ----- |
| C4 view | Component, Level 3 (Logical View) |
| Code | `ai-scheduling/benchmark/benchmark_datasets.pl` |
| Version | 1 (`dataset_version/1`) |
| Versioned file | `ai-scheduling/benchmark/datasets.csv` |
| Used by | The [Comparison with the Exhaustive Search](./heuristic-comparison.md) (AI12.8) and the [Scalability of the Heuristics](./heuristic-scalability.md) (AI12.9) |

A dataset is an instance of the shared scheduling model: tables, pizzas with their durations, employees and ovens. Every method receives the same instance.

## Families

| Family | Pizzas | Seeds | Datasets | Purpose |
| ------ | ------ | ----- | -------: | ------- |
| `ai10` | 4, 5, 6, 7, 8 | none | 5 | The instances already measured in AI10, so both studies can be compared |
| `small` | 4, 5, 6, 7, 8, 9 | 1, 2, 3 | 18 | Quality of the heuristics against the complete enumeration |
| `large` | 20, 50, 100, 200 | 1, 2, 3 | 12 | Time and feasibility of the heuristics, without a reference |

The identifier has the family, the size and the seed: `ai10-n8`, `small-n6-s2`, `large-n100-s3`.

## Components

```plantuml
@startuml
!pragma layout smetana
title AI12.7 - Benchmark Datasets - C4 Component, Level 3 (Logical View)
skinparam componentStyle rectangle
skinparam shadowing false

rectangle "AI Scheduling Module\n[Container: SWI-Prolog]" as ai {
  component "**Benchmark Datasets**\n[Component: benchmark_datasets.pl]" as datasets
  component "**Benchmark Instances**\n[Component: benchmark_instances.pl]" as instances
  component "**Schedule Model**\n[Component: schedule_model.pl]" as model
  interface " " as iInstance
  interface " " as iDurations
}

datasets --( iInstance
iInstance -- instances : benchmark_instance
datasets --( iDurations
instances --( iDurations
iDurations -- model : pizza_durations
@enduml
```

## Rules of `small` and `large`

| Element | Value |
| ------- | ----- |
| Tables | At least one with one pizza and one with 2 or 3; the others have 1 to 4 (the last one drawn takes what is left), in a drawn order |
| Pizzas of a table | Different products; consecutive pizzas have different sizes |
| Confirmation and release | First table at 0, each of the others 0 to 60 s after the previous one |
| Sizes | `small`, `medium` and `family`: 1, 2 and 3 dough units |
| BOM | Eight pizzas of the menu, one personalized pizza without sauce and one with three cheeses |
| Durations | Timing rules of the statement (`pizza_durations/3`) |
| Resources | Those of AI10: employees `e1` and `e2`, oven `o1` with 2 slots and `o2` with 1 |

The recipes and dough units were copied from `backend/seed/menu.json`. The datasets do not read that file, so a change in the menu does not change the results already measured.

## Versions and seeds

- The numbers come from a Park-Miller generator written in the module, not from `random/1`. The same identifier gives the same instance in any SWI-Prolog version.
- The first state of the generator depends on the size and on the seed (1, 2 or 3).
- `datasets.csv` has one line per dataset: version, seed, number of tables, total durations and the SHA-1 of the instance.
- A test calculates the file again and compares it with the committed one. To change a rule: increase `dataset_version/1`, write the file and repeat the measurements.

```bash
cd ai-scheduling
swipl -g "write_manifest('benchmark/datasets.csv')" -t halt benchmark/benchmark_datasets.pl
```

To see an instance:

```bash
swipl -g "benchmark_dataset('small-n4-s1', I), print_term(I, []), nl" -t halt benchmark/benchmark_datasets.pl
```

## Why these sizes can be enumerated

The exhaustive search evaluates N! sequences. The enumeration was completed once for every dataset of `ai10` and `small` (2026-12-30, Apple M5 Pro). These times only justify the choice of the sizes; the repeated measurements are in the [comparison](./heuristic-comparison.md#why-each-size-can-be-enumerated).

| Pizzas | Sequences | Time of one dataset |
| -----: | --------: | ------------------- |
| 4 to 6 | 24 to 720 | up to 0.004 s |
| 7 | 5,040 | 0.03 s |
| 8 | 40,320 | 0.3 s |
| 9 | 362,880 | 2.9 s |
| 10 | 3,628,800 | about 32 s (estimated: 2.9 × 10 × 10/9) |

With 10 pizzas, three seeds and repeated runs would take several minutes, so `small` stops at 9.

## Tests

`ai-scheduling/test/benchmark_datasets.plt` (13 tests, included in `./run-tests.sh`): families and sizes, valid instances, `ai10` equal to AI10, same resources, tables with one and with several pizzas, different products, sizes and durations in a table, confirmations, seeds with different instances, versioned file, complete enumeration up to 7 pizzas, and an unknown identifier.
