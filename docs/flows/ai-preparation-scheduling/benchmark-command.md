# AI12.12 - One Command for Every Benchmark

`ai-scheduling/benchmark/ai12_benchmark.pl` runs the [comparison with the exhaustive search](./heuristic-comparison.md) and the [scalability experiments](./heuristic-scalability.md), and writes the results in CSV and Markdown, with a summary and the plots of the [AI12 report](../../ai-report/ai12-scheduling-heuristics.md).

## Use

```bash
cd ai-scheduling
swipl benchmark/ai12_benchmark.pl                      # everything, about 3 minutes
swipl benchmark/ai12_benchmark.pl -- --quick           # up to 7 and 50 pizzas, 3 measurements, about 15 seconds
swipl benchmark/ai12_benchmark.pl -- --from-results    # only the summary and the plots, from the CSV files
```

| Option | Default | With `--quick` | Meaning |
| ------ | ------: | -------------: | ------- |
| `--max-n` | 9 | 7 | Largest dataset of the comparison |
| `--max-large` | 200 | 50 | Largest dataset of the scalability |
| `--reps` | 5 | 3 | Measurements of each method |
| `--limit` | 600 | 600 | Seconds of one enumeration |
| `--out` | see below | see below | Directory of the results |

**Where the results go:** without `--out`, a run with every default value writes in `ai-scheduling/benchmark/` and `docs/ai-report/images/`. Any other run writes in the folder `ai12-benchmark` of the temporary directory, so a partial run never replaces the results of the report.

## Process

```plantuml
@startuml
title AI12.12 - One command for every benchmark
start
:Read the options;
if (Only from the results?) then (yes)
  :Write the summary and the plots;
  stop
else (no)
endif
if (Datasets equal to datasets.csv?) then (yes)
else (no)
  :Error, nothing is replaced;
  stop
endif
:Run the comparison in its own process;
:Run the scalability in its own process;
:Write the summary and the plots;
if (Every step ended well?) then (yes)
  :Copy the files to the output directory;
else (no)
  :Error, nothing is replaced;
endif
:Remove the working directory;
stop
@enduml
```

- **One after the other.** Two experiments at the same time would share the processor and change the times.
- **One process each.** The experiments run as they do alone, so the results are the same as with their own commands.
- **All or nothing.** The files are written in a working directory and copied at the end. If a step fails, the exit code is not 0 and the old results stay.

## Components

```plantuml
@startuml
!pragma layout smetana
title AI12.12 - Benchmark Command - C4 Component, Level 3 (Logical View)
skinparam componentStyle rectangle
skinparam shadowing false

rectangle "AI Scheduling Module\n[Container: SWI-Prolog]" as ai {
  component "**Benchmark Command**\n[Component: ai12_benchmark.pl]" as command
  component "**Comparison Command**\n[Component: ai12_comparison.pl]" as comparison
  component "**Scalability Command**\n[Component: ai12_scalability.pl]" as scalability
  component "**Benchmark Summary**\n[Component: benchmark_summary.pl]" as summary
  component "**Plots**\n[Component: ai12_plots.pl]" as plots
  component "**Benchmark Datasets**\n[Component: benchmark_datasets.pl]" as datasets
  interface " " as iComparison
  interface " " as iScalability
  interface " " as iSummary
  interface " " as iPlots
  interface " " as iDatasets
}

command --( iComparison
iComparison -- comparison : command line
command --( iScalability
iScalability -- scalability : command line
command --( iSummary
iSummary -- summary : summary_rows,\nwinners, summary_csv,\nsummary_md
command --( iPlots
iPlots -- plots : write_plots
command --( iDatasets
iDatasets -- datasets : manifest
@enduml
```

The diagram leaves out `benchmark_run.pl`, which writes the files.

## Files

| File | Content |
| ---- | ------- |
| `comparison.md`, `comparison.csv`, `comparison-tables.csv` | Quality by method, dataset and table |
| `scalability.md`, `scalability.csv` | Time and feasibility |
| `summary.md`, `summary.csv` | One row per number of pizzas and method: feasible schedules, datasets equal to the best enumerated, waiting against the best and against the acceptance order, median time. `summary.md` also counts which heuristic wins ([Best of Both](./best-of-both.md#which-heuristic-wins)) |
| `ai12-quality.svg`, `ai12-time.svg` | Plots |

The summary compares every size with the acceptance order, because above 9 pizzas there is no best enumerated sequence. It is calculated only from the CSV files.

| Pizzas | Constructive against the acceptance order | Insertion against the acceptance order |
| -----: | --: | --: |
| 20 | +15.0% | -15.9% |
| 50 | +23.5% | -16.1% |
| 100 | +68.3% | -5.2% |
| 200 | +59.0% | -4.3% |

Mean difference of the total waiting in the three datasets of each size. The gain of the insertion gets smaller because the budget is the same for every size.

## Tests

`test/ai12_benchmark.plt` checks the options and where each run writes, the summary against values calculated by hand, a complete run with the smallest datasets, and a run that fails in the second experiment and replaces nothing. It also fails if the committed summary does not belong to the committed CSV files.
