% Summary of the AI12 experiments: one row per method and number of pizzas, with the quality and the
% time side by side (AI12.12). It is calculated only from comparison.csv and scalability.csv, so the
% same results always give the same summary.

:- module(benchmark_summary, [ summary_rows/2, summary_csv/2, winners/2, summary_md/3 ]).

:- use_module(benchmark_run).
:- use_module(heuristic_comparison).
:- use_module('../schedule_model', [key_better/2]).
:- use_module(library(aggregate)).
:- use_module(library(apply)).
:- use_module(library(csv)).
:- use_module(library(lists)).

% summary_rows(+Dir, -Rows): Dir has the two CSV files. Each row is
%   _{ pizzas, method, datasets, feasible, best, bestPercent, orderPercent, medianMs }
%     feasible      schedules without problems (the comparison stops when one has problems)
%     best          datasets with the values of the best enumerated sequence
%     bestPercent   mean waiting difference to the best enumerated, in %
%     orderPercent  mean waiting difference to the acceptance order, in %
%     medianMs      mean of the medians of the datasets
%   best and bestPercent are none for the sizes that were not enumerated.
summary_rows(Dir, Rows) :-
    results(Dir, Results),
    findall(N, member(result(_, N, _, _, _, _, _), Results), Ns0), sort(Ns0, Ns),
    findall(Row, ( member(N, Ns), method_title(Name, _), size_row(Results, N, Name, Row) ), Rows).

method_title(exhaustive, "Exhaustive").
method_title(Name, Title) :- comparison_method(Name, Title, _).

% result(Dataset, Pizzas, Method, Feasible, Waiting, Best, Ms), Best = WaitingDiff-GapDiff-Percent | none
results(Dir, Results) :-
    rows(Dir, 'comparison.csv', Small), rows(Dir, 'scalability.csv', Large),
    findall(R, ( member(Row, Small), small_result(Row, R) ), Rs1),
    findall(R, ( member(Row, Large), large_result(Row, R) ), Rs2),
    append(Rs1, Rs2, Results).

rows(Dir, Name, Rows) :-
    directory_file_path(Dir, Name, File), csv_read_file(File, [_|Rows], [functor(row)]).

small_result(Row, result(Id, N, Name, yes, Waiting, Best, Ms)) :-
    maplist(column(Row), [1, 2, 3, 4, 6, 7, 8, 11], [Id, N, Name, Waiting, W, G, P, Ms]),
    ( number(W) -> Best = W-G-P ; Best = none ).

large_result(Row, result(Id, N, Name, Feasible, Waiting, none, Ms)) :-
    maplist(column(Row), [1, 3, 4, 5, 7, 11], [Id, N, Name, Feasible, Waiting, Ms]).

column(Row, I, Value) :- arg(I, Row, Value).

size_row(Results, N, Name, _{ pizzas: N, method: Name, datasets: Count, feasible: Feasible, best: Best,
                              bestPercent: BestPercent, orderPercent: OrderPercent, medianMs: Ms }) :-
    findall(r(F, W, B, T, Order),
            ( member(result(Id, N, Name, F, W, B, T), Results),
              memberchk(result(Id, N, 'acceptance-order', _, Order, _, _), Results) ), Here),
    length(Here, Count), Count > 0,
    aggregate_all(count, member(r(yes, _, _, _, _), Here), Feasible),
    (   member(r(_, _, none, _, _), Here)
    ->  Best = none, BestPercent = none
    ;   aggregate_all(count, member(r(_, _, 0-0-_, _, _), Here), Best),
        findall(P, ( member(r(_, _, _-_-P, _, _), Here), number(P) ), Ps), mean(Ps, BestPercent)
    ),
    findall(P, ( member(r(_, W, _, _, Order), Here), percentage(W - Order, Order, P0), number(P0), P = P0 ), Os),
    mean(Os, OrderPercent),
    findall(T, member(r(_, _, _, T, _), Here), Ts), mean(Ts, Ms).

mean([], none) :- !.
mean(Xs, Mean) :- sum_list(Xs, Sum), length(Xs, N), Mean is Sum / N.

% winners(+Dir, -Winners): what "best of both" (AI12.13) chooses in each dataset, winner(Dataset,
% Pizzas, Winner, Constructive, Insertion) with the values Waiting-Gap of each heuristic. It is read
% from the results of the two, not measured again: best_of_both.pl runs exactly those two, with the
% same objective, and its time is the sum of theirs. Winner = constructive | insertion | tie.
winners(Dir, Winners) :-
    rows(Dir, 'comparison.csv', Small), rows(Dir, 'scalability.csv', Large),
    findall(v(Id, N, Name, W-G),
            ( member(Row, Small), maplist(column(Row), [1, 2, 3, 4, 5], [Id, N, Name, W, G])
            ; member(Row, Large), maplist(column(Row), [1, 3, 4, 7, 8], [Id, N, Name, W, G]) ), Values),
    findall(winner(Id, N, Winner, C, I),
            ( member(v(Id, N, constructive, C), Values),
              memberchk(v(Id, N, 'insertion-local-search', I), Values),
              ( key_better(I, C) -> Winner = insertion ; key_better(C, I) -> Winner = constructive ; Winner = tie ) ),
            Winners).

% ---------------------------------------------------------------------------------------------
% Output
% ---------------------------------------------------------------------------------------------

summary_csv(Rows, Text) :-
    findall(Line, ( member(R, Rows), cells(R, '', Cells), atomic_list_concat([R.pizzas, R.method|Cells], ',', Line) ),
            Lines),
    lines_text(["pizzas,method,datasets,feasible,equal_to_best,waiting_vs_best_percent,waiting_vs_acceptance_order_percent,median_ms"|Lines], Text).

cells(R, Empty, [R.datasets, R.feasible, Best, BestPercent, OrderPercent, Ms]) :-
    value(R.best, 0, Empty, Best), value(R.bestPercent, 2, Empty, BestPercent),
    value(R.orderPercent, 2, Empty, OrderPercent), value(R.medianMs, 3, Empty, Ms).

% value(+Number, +Decimals, +Empty, -Text): a value that rounds to zero has no sign.
value(none, _, Empty, Empty) :- !.
value(Number, 0, _, Number) :- !.
value(Number, Digits, _, Text) :-
    fixed(Digits, Number, Text0),
    (   sub_atom(Text0, 0, 1, _, '-'), atom_number(Text0, Rounded), Rounded =:= 0
    ->  sub_atom(Text0, 1, _, 0, Text)
    ;   Text = Text0
    ).

summary_md(Rows, Winners, Text) :-
    with_output_to(string(Text),
      ( format("# Summary of the AI12 benchmarks (AI12.12)~n~n"),
        format("Written by `swipl benchmark/ai12_benchmark.pl` from `comparison.csv` and `scalability.csv`. The date, the computer and the options are in `comparison.md` and `scalability.md`.~n~n"),
        format("- **Equal to best:** datasets where the method gives the total waiting and the readiness gap of the best enumerated sequence. Empty (-) for the sizes that were not enumerated~n"),
        format("- **Waiting against best / against acceptance order:** mean difference of the total waiting. Negative is better~n"),
        format("- **Median:** mean of the medians of the datasets of the size~n~n"),
        format("| Pizzas | Method | Datasets | Feasible | Equal to best | Waiting against best (%) | Waiting against acceptance order (%) | Median (ms) |~n|--:|---|--:|--:|--:|--:|--:|--:|~n"),
        forall(member(R, Rows),
               ( cells(R, '-', Cells), method_title(R.method, Title),
                 atomic_list_concat([R.pizzas, Title|Cells], ' | ', Line), format("| ~w |~n", [Line]) )),
        winners_section(Winners) )).

winners_section(Winners) :-
    format("~n## Best of both (AI12.13)~n~n"),
    format("Which heuristic gives the better plan in each dataset, by total waiting and then readiness gap. It comes from the results above; the time is the sum of the two.~n~n"),
    format("| Pizzas | Datasets | Insertion wins | Constructive wins | Equal |~n|--:|--:|--:|--:|--:|~n"),
    findall(N, member(winner(_, N, _, _, _), Winners), Ns0), sort(Ns0, Ns),
    forall(member(N, Ns),
           ( findall(W, member(winner(_, N, W, _, _), Winners), Ws), length(Ws, Count),
             maplist(occurrences(Ws), [insertion, constructive, tie], Counts),
             atomic_list_concat([N, Count|Counts], ' | ', Line), format("| ~w |~n", [Line]) )),
    forall(member(winner(Id, _, constructive, W1-G1, W2-G2), Winners),
           format("~nIn `~w` the constructive rule wins: ~d s of waiting and ~d s of readiness gap, against ~d s and ~d s of the insertion.~n",
                  [Id, W1, G1, W2, G2])).

occurrences(List, X, Count) :- aggregate_all(count, member(X, List), Count).
