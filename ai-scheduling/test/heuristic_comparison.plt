% Automated tests for the comparison with the exhaustive search (benchmark/heuristic_comparison.pl and
% benchmark_run.pl, AI12.8).
% How to run:  swipl -q -g run_tests -t halt test/heuristic_comparison.plt  or ./run-tests.sh

:- use_module(library(plunit)).
:- use_module(library(aggregate)).
:- use_module(library(lists)).
:- use_module(library(readutil)).
:- use_module('../schedule_model').
:- use_module('../exhaustive').
:- use_module('../benchmark/benchmark_datasets').
:- use_module('../benchmark/benchmark_instances').
:- use_module('../benchmark/benchmark_run').
:- use_module('../benchmark/heuristic_comparison').

% One employee and one oven slot. Acceptance order a, b, c: 415/60. Best: c, a, b with 330/60.
small(instance([group(g1, 0), group(g2, 10)],
               [pizza(a, g1, 0, 50, 70), pizza(b, g1, 0, 40, 60), pizza(c, g2, 10, 30, 65)],
               [employee(e1, 0)], [oven(o1, 1, 0)])).

small_row(Row) :- small(I), compare_instance(small, I, [reps(1)], Row).

method(Row, Name, M) :- member(M, Row.methods), M.name == Name, !.

:- begin_tests(comparison_values).

test(hand_calculated_differences) :-
    small_row(Row), R = Row.reference,
    assertion(R.status-R.evaluated-R.waiting-R.gap == complete-6-330-60),
    assertion(R.sequence == [c, a, b]),
    method(Row, 'acceptance-order', A),
    assertion(A.waiting-A.gap-A.waitingDiff-A.gapDiff == 415-60-85-0),
    assertion(abs(A.waitingPercent - 25.757) < 0.001),
    method(Row, constructive, C), assertion(C.waitingDiff-C.gapDiff == 0-0),
    method(Row, 'insertion-local-search', L), assertion(L.search-L.waitingDiff == local_optimum-0).

test(methods_in_order) :-
    small_row(Row), findall(N, ( member(M, Row.methods), N = M.name ), Names),
    assertion(Names == ['acceptance-order', constructive, 'insertion-local-search']).

% Acceptance order: g1 ready at 180 (gap 60), g2 at 245. Best: g2 at 105, g1 at 235 (gap 60).
% g1 is served 55 s sooner and g2 140 s later: the sum is the total difference, 85 s.
test(differences_of_each_table) :-
    small_row(Row), tables_csv([Row], Text), split_string(Text, "\n", "", Lines),
    assertion(memberchk("small,acceptance-order,g1,0,120,180,180,60,-55,0", Lines)),
    assertion(memberchk("small,acceptance-order,g2,10,245,245,235,0,140,0", Lines)),
    assertion(memberchk("small,exhaustive,g2,10,105,105,95,0,0,0", Lines)).

test(zero_reference_has_no_percentage) :-
    percentage(5, 0, P0), assertion(P0 == none),
    percentage(5, 20, P), assertion(P =:= 25).

test(summary_of_two_datasets) :-
    small_row(Row),
    compare_instance(one, instance([group(g, 0)], [pizza(p, g, 0, 50, 70)], [employee(e, 0)],
                                   [oven(o, 1, 0)]), [reps(1)], One),
    summary([Row, One], 'acceptance-order', S),
    assertion(S.datasets-S.same-S.sameWaiting == 2-1-1),
    assertion(S.meanDiff =:= 42.5), assertion(S.maxDiff =:= 85),
    assertion(abs(S.maxPercent - 25.757) < 0.001).

:- end_tests(comparison_values).

:- begin_tests(comparison_reference).

% Why the difference is not an "optimality gap": the best of the six sequences waits 210 s, but 190 s
% is feasible. There b, assembled first, waits for the slot of c and leaves the other one to a. The
% decoder never does it: b takes the free slot as soon as it is assembled.
test(best_enumerated_is_not_a_global_optimum) :-
    I = instance([group(g, 0)],
                 [pizza(a, g, 0, 30, 120), pizza(b, g, 0, 90, 90), pizza(c, g, 0, 40, 60)],
                 [employee(e1, 0), employee(e2, 0)], [oven(o, 2, 0)]),
    exhaustive_best(I, R, []), assertion(R.evaluated-R.best.waiting == 6-210),
    Better = [op(c, g, e2, 0, 40, o, 1, 40, 100), op(b, g, e1, 0, 90, o, 1, 100, 190),
              op(a, g, e2, 40, 70, o, 2, 70, 190)],
    check_schedule(I, Better, Problems), assertion(Problems == []),
    objective(I, Better, Key), assertion(Key == 190-90).

% With the post-optimization, the best sequence also starts a cooking later when that helps (AI12.15).
test(the_reference_closes_the_gaps) :-
    I = instance([group(g, 0)], [pizza(a, g, 0, 30, 60), pizza(b, g, 0, 30, 90)],
                 [employee(e1, 0), employee(e2, 0)], [oven(o, 2, 0)]),
    exhaustive_best(I, R, []), assertion(R.best.waiting-R.best.gap == 120-0).

test(label_of_the_results) :-
    small_row(Row),
    comparison_md(_{ generated: "now", environment: "test", version: 1, reps: 1, limit: 1 }, [Row], Md),
    assertion(sub_string(Md, _, _, _, "**gap to best enumerated**")),
    assertion(\+ sub_string(Md, _, _, _, "optimality gap")).

% Ten pizzas have 3 628 800 sequences: without a complete enumeration nothing is compared.
test(no_reference_when_the_enumeration_does_not_finish) :-
    benchmark_instance(10, I), compare_instance(ten, I, [reps(1), time_limit(0.05)], Row),
    assertion(Row.reference.status == timed_out),
    assertion(\+ get_dict(waiting, Row.reference, _)),
    forall(member(M, Row.methods), assertion(\+ get_dict(waitingDiff, M, _))),
    comparison_csv([Row], Csv), assertion(\+ sub_string(Csv, _, _, _, "exhaustive")),
    comparison_md(_{ generated: "now", environment: "test", version: 1, reps: 1, limit: 1 }, [Row], Md),
    assertion(sub_string(Md, _, _, _, "## Without reference")).

:- end_tests(comparison_reference).

:- begin_tests(comparison_times).

test(statistics) :-
    time_stats([4, 1, 3], stats(Median, Min, Max, Sd)),
    assertion(Median =:= 3), assertion(Min-Max == 1-4), assertion(abs(Sd - 1.5275) < 0.0001),
    time_stats([1, 2, 3, 10], stats(Even, _, _, _)), assertion(Even =:= 2.5),
    time_stats([7], stats(_, _, _, One)), assertion(One =:= 0).

test(one_time_for_each_repetition) :-
    measure(=(answer), 4, Result, Times),
    assertion(Result == answer), length(Times, N), assertion(N == 4),
    assertion(forall(member(T, Times), T > 0)).

test(a_result_that_changes_is_an_error, [throws(error(benchmark_error(result_changed), _))]) :-
    nb_setval(comparison_counter, 0), measure(next_number, 1, _, _).

next_number(N) :- nb_getval(comparison_counter, N0), N is N0 + 1, nb_setval(comparison_counter, N).

:- end_tests(comparison_times).

:- begin_tests(comparison_results).

% The committed results are the ones of this code: everything except the times, up to 6 pizzas.
test(committed_results_are_current) :-
    module_property(benchmark_datasets, file(File)), file_directory_name(File, Dir),
    directory_file_path(Dir, 'comparison.csv', Csv), committed(Csv, 11, Committed),
    directory_file_path(Dir, 'comparison-tables.csv', TablesCsv), committed(TablesCsv, none, Tables),
    findall(Row, ( dataset(Id, F, N, _), F \== large, N =< 6, benchmark_dataset(Id, I),
                   compare_instance(Id, I, [reps(1)], Row) ), Rows),
    comparison_csv(Rows, Text), without_times(Text, 11, [_|Lines]),
    length(Lines, Count), assertion(Count == 48),
    forall(member(L, Lines), assertion(memberchk(L, Committed))),
    tables_csv(Rows, TablesText), without_times(TablesText, none, [_|TableLines]),
    forall(member(L, TableLines), assertion(memberchk(L, Tables))).

committed(File, First, Lines) :-
    read_file_to_string(File, Text, [encoding(utf8)]), without_times(Text, First, Lines).

% without_times(+Text, +FirstTime, -Lines): the fields of each line, without the 4 times.
without_times(Text, First, Lines) :-
    split_string(Text, "\n", "\r", Raw),
    findall(Fields, ( member(L, Raw), L \== "", split_string(L, ",", "", All),
                      ( First == none -> Fields = All
                      ; K is First - 1, length(Before, K), append(Before, [_, _, _, _|After], All),
                        append(Before, After, Fields) ) ), Lines).

:- end_tests(comparison_results).
