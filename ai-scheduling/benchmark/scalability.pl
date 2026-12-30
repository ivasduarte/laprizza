% Scalability of the heuristics with many pizzas (AI12.9).
% It measures time and feasibility. There is no complete enumeration for these sizes, so nothing here
% says how good a schedule is; the quality is measured in heuristic_comparison.pl (AI12.8).

:- module(scalability, [ scale_instance/5, scale_summary/4, scalability_csv/2, scalability_md/3 ]).

:- use_module('../schedule_model').
:- use_module(benchmark_run).
:- use_module(heuristic_comparison).
:- use_module(library(aggregate)).
:- use_module(library(apply)).
:- use_module(library(lists)).

% scale_instance(+Id, +Seed, +Instance, +Reps, -Rows): one row per method of comparison_method/3
%   _{ id, seed, n, name, feasible, problems, waiting, gap, evaluated, search, times }
% A schedule that is not feasible is reported, not hidden: problems is the number that
% check_schedule/3 finds. measure/4 stops if a repetition gives another schedule.
scale_instance(Id, Seed, Instance, Reps, Rows) :-
    Instance = instance(_, Pizzas, _, _), length(Pizzas, N),
    findall(_{ id: Id, seed: Seed, n: N, name: Name, feasible: Feasible, problems: Count,
               waiting: Waiting, gap: Gap, evaluated: Evaluated, search: Status, times: Times },
            ( comparison_method(Name, _, Heuristic),
              measure(method_solution(Heuristic, Instance), Reps, solution(_, Schedule, Search), Times),
              check_schedule(Instance, Schedule, Problems), length(Problems, Count),
              ( Count =:= 0 -> Feasible = yes ; Feasible = no ),
              objective(Instance, Schedule, Waiting-Gap),
              get_dict(evaluated, Search, Evaluated), get_dict(status, Search, Status) ),
            Rows).

% scale_summary(+Rows, +N, +Method, -Summary): the datasets of one size and one method.
%   medianMs     mean of the medians of the datasets
%   minMs, maxMs every measurement of the size
%   repetitions  largest variation in one dataset: standard deviation / mean of its times, in %
%   seeds        variation between the medians of the datasets, in %
%   perEvaluation  microseconds per evaluated sequence
scale_summary(Rows, N, Name, _{ datasets: Count, feasible: Feasible, medianMs: MedianMs, minMs: MinMs,
                                maxMs: MaxMs, repetitions: Repetitions, seeds: Seeds,
                                perEvaluation: PerEvaluation, completed: Completed }) :-
    findall(R, ( member(R, Rows), get_dict(n, R, N), get_dict(name, R, Name) ), Here),
    length(Here, Count), Count > 0,
    aggregate_all(count, ( member(R, Here), get_dict(feasible, R, yes) ), Feasible),
    aggregate_all(count, ( member(R, Here), \+ get_dict(search, R, budget_exhausted) ), Completed),
    findall(M, ( member(R, Here), row_median(R, M) ), Medians),
    mean(Medians, Median), MedianMs is 1000 * Median,
    findall(T, ( member(R, Here), get_dict(times, R, Ts), member(T, Ts) ), All),
    min_list(All, Min), max_list(All, Max), MinMs is 1000 * Min, MaxMs is 1000 * Max,
    findall(V, ( member(R, Here), get_dict(times, R, Ts), variation(Ts, V) ), Vs),
    max_list(Vs, Repetitions),
    variation(Medians, Seeds),
    findall(E, ( member(R, Here), row_median(R, M), get_dict(evaluated, R, Ev), E is 1.0e6 * M / Ev ), Es),
    mean(Es, PerEvaluation).

row_median(Row, Median) :- get_dict(times, Row, Times), time_stats(Times, stats(Median, _, _, _)).

mean(Xs, Mean) :- sum_list(Xs, Sum), length(Xs, N), Mean is Sum / N.

variation(Xs, Percent) :-
    time_stats(Xs, stats(_, _, _, Sd)), mean(Xs, Mean), Percent is 100 * Sd / Mean.

% ---------------------------------------------------------------------------------------------
% Output
% ---------------------------------------------------------------------------------------------

scalability_csv(Rows, Text) :-
    findall(Line, ( member(R, Rows), csv_line(R, Line) ), Lines),
    lines_text(["dataset,seed,pizzas,method,feasible,problems,waiting_s,readiness_gap_s,evaluated,search,median_ms,min_ms,max_ms,sd_ms"|Lines], Text).

csv_line(R, Line) :-
    get_dict(times, R, Times), time_stats(Times, stats(Median, Min, Max, Sd)),
    findall(T, ( member(X, [Median, Min, Max, Sd]), Ms is 1000 * X, fixed(4, Ms, T) ), Ts),
    findall(V, ( member(K, [id, seed, n, name, feasible, problems, waiting, gap, evaluated, search]),
                 get_dict(K, R, V) ), Vs),
    append(Vs, Ts, Fields), atomic_list_concat(Fields, ',', Line).

% scalability_md(+Info, +Rows, -Text): Info = _{ generated, environment, version, reps }.
scalability_md(Info, Rows, Text) :-
    findall(N, ( member(R, Rows), get_dict(n, R, N) ), Ns0), sort(Ns0, Ns),
    with_output_to(string(Text), ( header(Info), size_section(Ns, Rows), dataset_section(Rows) )).

header(Info) :-
    format("# Scalability of the heuristics (AI12.9)~n~n", []),
    format("- Generated: ~w by `swipl benchmark/ai12_scalability.pl`~n", [Info.generated]),
    format("- Environment: ~w~n", [Info.environment]),
    format("- Datasets: version ~w (`datasets.csv`), family `large`~n", [Info.version]),
    format("- Times: ~w measurements of each method and dataset, after one warm-up run~n", [Info.reps]),
    format("- Feasible: `check_schedule/3` finds no problem in the schedule~n", []),
    format("- These results do not measure quality: no complete enumeration exists for these sizes. See `comparison.md`~n", []).

size_section(Ns, Rows) :-
    format("~n## By number of pizzas~n~n", []),
    format("Median: mean of the medians of the datasets. Variation: standard deviation / mean, between the repetitions of one dataset (the largest) and between the datasets of the size.~n~n", []),
    format("| Method | Pizzas | Feasible | Ended before the budget | Median (ms) | Min (ms) | Max (ms) | Variation between repetitions | Variation between datasets | Time per sequence (us) |~n|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|~n", []),
    forall(( comparison_method(Name, Title, _), member(N, Ns), scale_summary(Rows, N, Name, S) ),
           format("| ~w | ~d | ~d of ~d | ~d of ~d | ~3f | ~3f | ~3f | ~1f% | ~1f% | ~1f |~n",
                  [Title, N, S.feasible, S.datasets, S.completed, S.datasets, S.medianMs, S.minMs,
                   S.maxMs, S.repetitions, S.seeds, S.perEvaluation])).

dataset_section(Rows) :-
    format("~n## By dataset~n~n", []),
    format("Every repetition gave the same schedule. The objectives describe the schedule obtained; they have no reference.~n~n", []),
    format("| Dataset | Method | Feasible | Sequences evaluated | Search | Median (ms) | Std dev (ms) | Total waiting (s) | Total readiness gap (s) |~n|---|---|---|--:|---|--:|--:|--:|--:|~n", []),
    forall(member(R, Rows),
           ( get_dict(times, R, Times), time_stats(Times, stats(Median, _, _, Sd)),
             comparison_method(R.name, Title, _), M is 1000 * Median, D is 1000 * Sd,
             format("| `~w` | ~w | ~w | ~d | ~w | ~3f | ~3f | ~d | ~d |~n",
                    [R.id, Title, R.feasible, R.evaluated, R.search, M, D, R.waiting, R.gap]) )).
