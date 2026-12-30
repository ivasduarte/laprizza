% Automated tests for the scalability experiments (benchmark/scalability.pl, AI12.9).
% How to run:  swipl -q -g run_tests -t halt test/scalability.plt  or ./run-tests.sh

:- use_module(library(plunit)).
:- use_module(library(lists)).
:- use_module(library(readutil)).
:- use_module('../benchmark/benchmark_datasets').
:- use_module('../benchmark/scalability').

% Two datasets of 20 pizzas with known times (seconds); the second one is not feasible.
row(a, 1, yes, 0, 10, local_optimum, [0.002, 0.001, 0.003]).
row(b, 2, no, 4, 20, budget_exhausted, [0.004, 0.004, 0.004]).

known_rows(Rows) :-
    findall(_{ id: Id, seed: Seed, n: 20, name: constructive, feasible: F, problems: P, waiting: 100,
               gap: 10, evaluated: E, search: S, times: Ts },
            row(Id, Seed, F, P, E, S, Ts), Rows).

:- begin_tests(scalability).

test(row_of_each_method) :-
    benchmark_dataset('large-n20-s1', I), scale_instance('large-n20-s1', 1, I, 2, Rows),
    findall(N, ( member(R, Rows), N = R.name ), Names),
    assertion(Names == ['acceptance-order', constructive, 'insertion-local-search']),
    forall(member(R, Rows),
           ( assertion(R.feasible-R.problems-R.n == yes-0-20),
             length(R.times, Count), assertion(Count == 2) )).

% Medians 2 and 4 ms. Repetitions of a: mean 2, deviation 1, 50%. Datasets: mean 3, deviation
% sqrt(2), 47.14%. Per sequence: 2000/10 = 200 us and 4000/20 = 200 us.
test(hand_calculated_summary) :-
    known_rows(Rows), scale_summary(Rows, 20, constructive, S),
    assertion(abs(S.medianMs - 3) < 1.0e-9),
    assertion(abs(S.minMs - 1) < 1.0e-9), assertion(abs(S.maxMs - 4) < 1.0e-9),
    assertion(abs(S.repetitions - 50) < 1.0e-6), assertion(abs(S.seeds - 47.1405) < 0.001),
    assertion(abs(S.perEvaluation - 200) < 1.0e-6).

test(infeasible_schedules_and_exhausted_budgets_are_reported) :-
    known_rows(Rows), scale_summary(Rows, 20, constructive, S),
    assertion(S.feasible-S.completed-S.datasets == 1-1-2),
    scalability_csv(Rows, Csv),
    assertion(sub_string(Csv, _, _, _, "\nb,2,20,constructive,no,4,100,10,20,budget_exhausted,4.0000,")),
    scalability_md(_{ generated: "now", environment: "test", version: 1, reps: 3 }, Rows, Md),
    assertion(sub_string(Md, _, _, _, "| Constructive | 20 | 1 of 2 | 1 of 2 |")).

test(no_summary_without_rows, [fail]) :-
    known_rows(Rows), scale_summary(Rows, 50, constructive, _).

% The report must not be read as a quality comparison.
test(results_have_no_reference) :-
    known_rows(Rows),
    scalability_md(_{ generated: "now", environment: "test", version: 1, reps: 3 }, Rows, Md),
    assertion(sub_string(Md, _, _, _, "do not measure quality")),
    assertion(\+ sub_string(Md, _, _, _, "best enumerated")).

% The committed results are the ones of this code with 20 pizzas, times excluded, and every size is
% feasible. The larger sizes take too long for a test.
test(committed_results_are_current) :-
    module_property(benchmark_datasets, file(File)), file_directory_name(File, Dir),
    directory_file_path(Dir, 'scalability.csv', Csv), read_file_to_string(Csv, Text, [encoding(utf8)]),
    without_times(Text, [_|Committed]),
    length(Committed, Count), assertion(Count == 36),
    forall(( dataset(Id, large, 20, Seed), benchmark_dataset(Id, I) ),
           ( scale_instance(Id, Seed, I, 1, Rows), scalability_csv(Rows, Now), without_times(Now, [_|Lines]),
             forall(member(L, Lines), assertion(memberchk(L, Committed))) )),
    forall(member(L, Committed), assertion(nth1(5, L, "yes"))).

without_times(Text, Lines) :-
    split_string(Text, "\n", "\r", Raw),
    findall(Fields, ( member(L, Raw), L \== "", split_string(L, ",", "", All),
                      append(Fields, [_, _, _, _], All) ), Lines).

:- end_tests(scalability).
