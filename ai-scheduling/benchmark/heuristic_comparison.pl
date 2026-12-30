% Comparison of the heuristics with the exhaustive search (AI12.8).
% Every method receives the same instance and uses the decoder and the objective of schedule_model.pl.
%
% The reference is the best sequence of a complete enumeration: "best enumerated". It is not a proven
% global optimum, because the decoder never delays a pizza on purpose, so some feasible schedules
% belong to no sequence. The difference is therefore a "gap to best enumerated", not an "optimality
% gap". Without a complete enumeration there is no reference and nothing is compared.
%
% Differences are method - reference, in seconds and for each objective. The one of the waiting is
% never negative; the one of the readiness gap can be, because it only decides equal waiting.

:- module(heuristic_comparison, [ comparison_method/3, compare_instance/4, percentage/3,
                                  summary/3, comparison_csv/2, tables_csv/2, comparison_md/3 ]).

:- use_module('../schedule_model').
:- use_module('../schedule_heuristic').
:- use_module('../constructive').
:- use_module('../insertion').
:- use_module('../exhaustive').
:- use_module(benchmark_run).
:- use_module(library(aggregate)).
:- use_module(library(apply)).
:- use_module(library(lists)).
:- use_module(library(option)).

% comparison_method(?Name, -Title, -Heuristic). The acceptance order is the baseline algorithm.
comparison_method('acceptance-order', "Acceptance order", heuristic_comparison:acceptance_order).
comparison_method(constructive, "Constructive", constructive).
comparison_method('insertion-local-search', "Insertion with local search", insertion_local_search([])).

acceptance_order(Problem, Sequence, _{ status: complete, evaluated: 1 }) :-
    problem_pizzas(Problem, Sequence).

% compare_instance(+Id, +Instance, +Options, -Row)
%   Options  reps(R) (5), time_limit(Seconds) of the enumeration (600)
%   Row      _{ id, n, reference, methods }
%     reference  _{ status: complete, evaluated, theoretical, waiting, gap, tables, sequence, time }
%                or _{ status: timed_out, evaluated, theoretical }
%     methods    _{ name, waiting, gap, tables, sequence, time, search, evaluated } and, with a
%                complete reference, waitingDiff, gapDiff and waitingPercent
compare_instance(Id, Instance, Options, _{ id: Id, n: N, reference: Reference, methods: Methods }) :-
    option(reps(Reps), Options, 5), option(time_limit(Limit), Options, 600),
    Instance = instance(_, Pizzas, _, _), length(Pizzas, N),
    reference(Instance, Reps, Limit, Reference),
    findall(Row, ( comparison_method(Name, _, Heuristic),
                   method_row(Id, Name, Heuristic, Instance, Reps, Reference, Row) ), Methods).

% The enumeration that reaches the limit is not repeated.
reference(Instance, Reps, Limit, Reference) :-
    catch(( measure(enumerate_all(Instance, Limit), Reps, Result, Times), Status = complete ),
          incomplete(Result), Status = timed_out),
    (   Status == complete
    ->  time_stats(Times, Time), Best = Result.best,
        Reference = _{ status: complete, evaluated: Result.evaluated, theoretical: Result.theoretical,
                       waiting: Best.waiting, gap: Best.gap, sequence: Best.sequence,
                       tables: Best.metrics.tables, time: Time }
    ;   Reference = _{ status: timed_out, evaluated: Result.evaluated, theoretical: Result.theoretical }
    ).

enumerate_all(Instance, Limit, Result) :-
    exhaustive_best(Instance, Result, [time_limit(Limit)]),
    ( Result.status == complete -> true ; throw(incomplete(Result)) ).

method_row(Id, Name, Heuristic, Instance, Reps, Reference, Row) :-
    measure(solve(Heuristic, Instance), Reps, solution(Sequence, Schedule, Search), Times),
    time_stats(Times, Time),
    check_schedule(Instance, Schedule, Problems),
    ( Problems == [] -> true ; throw(error(benchmark_error(infeasible(Id, Name, Problems)), _)) ),
    schedule_metrics(Instance, Schedule, Metrics),
    Waiting = Metrics.totalWaitingSeconds, Gap = Metrics.totalReadinessGapSeconds,
    findall(P, member(pizza(P, _, _, _, _), Sequence), Ids),
    Row0 = _{ name: Name, waiting: Waiting, gap: Gap, tables: Metrics.tables, sequence: Ids, time: Time,
              search: Search.status, evaluated: Search.evaluated },
    differences(Id, Reference, Row0, Row).

solve(Heuristic, Instance, Solution) :-
    heuristic_problem(Instance, none, Problem),
    run_heuristic(Heuristic, Problem, Solution).

differences(Id, Reference, Row0, Row) :-
    Reference.status == complete, !,
    (   key_better(Row0.waiting-Row0.gap, Reference.waiting-Reference.gap)
    ->  throw(error(benchmark_error(better_than_the_enumeration(Id, Row0.name)), _))
    ;   true
    ),
    WaitingDiff is Row0.waiting - Reference.waiting, GapDiff is Row0.gap - Reference.gap,
    percentage(WaitingDiff, Reference.waiting, Percent),
    Row = Row0.put(_{ waitingDiff: WaitingDiff, gapDiff: GapDiff, waitingPercent: Percent }).
differences(_, _, Row, Row).

% percentage(+Difference, +Reference, -Percent): none when the reference is zero; only the absolute
% difference has a meaning then.
percentage(_, 0, none) :- !.
percentage(Difference, Reference, Percent) :- Percent is 100 * Difference / Reference.

% summary(+Rows, +Method, -Summary): over the datasets with a complete reference.
summary(Rows, Name, _{ datasets: Count, same: Same, sameWaiting: SameWaiting, meanDiff: MeanDiff,
                       maxDiff: MaxDiff, meanPercent: MeanPercent, maxPercent: MaxPercent,
                       meanGapDiff: MeanGap }) :-
    findall(W-G-P, ( member(Row, Rows), Row.reference.status == complete, member(M, Row.methods),
                     M.name == Name, W = M.waitingDiff, G = M.gapDiff, P = M.waitingPercent ), All),
    length(All, Count), Count > 0,
    aggregate_all(count, member(0-0-_, All), Same),
    aggregate_all(count, member(0-_-_, All), SameWaiting),
    aggregate_all(sum(W), member(W-_-_, All), SumW), MeanDiff is SumW / Count,
    aggregate_all(max(W), member(W-_-_, All), MaxDiff),
    aggregate_all(sum(G), member(_-G-_, All), SumG), MeanGap is SumG / Count,
    findall(P, ( member(_-_-P, All), P \== none ), Ps),
    (   Ps == [] -> MeanPercent = none, MaxPercent = none
    ;   sum_list(Ps, SumP), length(Ps, CP), MeanPercent is SumP / CP, max_list(Ps, MaxPercent) ).

% ---------------------------------------------------------------------------------------------
% Output
% ---------------------------------------------------------------------------------------------

% row_entry(+Row, -Entry): the reference and then each method, with the same fields.
row_entry(Row, Entry) :-
    Row.reference.status == complete,
    Entry = Row.reference.put(_{ name: exhaustive, search: complete,
                                 waitingDiff: 0, gapDiff: 0, waitingPercent: 0 }).
row_entry(Row, Entry) :- member(Entry, Row.methods).

comparison_csv(Rows, Text) :-
    findall(Line, ( member(Row, Rows), row_entry(Row, E), csv_line(Row, E, Line) ), Lines),
    lines_text(["dataset,pizzas,method,waiting_s,readiness_gap_s,waiting_diff_s,readiness_gap_diff_s,waiting_diff_percent,evaluated,search,median_ms,min_ms,max_ms,sd_ms,sequence"|Lines], Text).

csv_line(Row, E, Line) :-
    E.time = stats(Median, Min, Max, Sd),
    maplist(ms, [Median, Min, Max, Sd], Times),
    field(E, waitingDiff, WD), field(E, gapDiff, GD), field(E, waitingPercent, P0), fixed(2, P0, P),
    atomic_list_concat(E.sequence, ' ', Sequence),
    append([Row.id, Row.n, E.name, E.waiting, E.gap, WD, GD, P, E.evaluated, E.search|Times],
           [Sequence], Fields),
    atomic_list_concat(Fields, ',', Line).

tables_csv(Rows, Text) :-
    findall(Line, ( member(Row, Rows), row_entry(Row, E), member(T, E.tables),
                    table_diff(Row, T, WD, GD),
                    atomic_list_concat([Row.id, E.name, T.groupId, T.confirmedAt, T.firstReadyAt,
                                        T.lastReadyAt, T.waitingSeconds, T.readinessGapSeconds, WD, GD],
                                       ',', Line) ), Lines),
    lines_text(["dataset,method,table,confirmed_at_s,first_ready_at_s,last_ready_at_s,waiting_s,readiness_gap_s,waiting_diff_s,readiness_gap_diff_s"|Lines], Text).

% table_diff(+Row, +Table, -WaitingDiff, -GapDiff): can be negative, a method may serve one table
% sooner and another later. Empty without a reference.
table_diff(Row, T, WD, GD) :-
    Row.reference.status == complete, !,
    member(R, Row.reference.tables), R.groupId == T.groupId, !,
    WD is T.waitingSeconds - R.waitingSeconds, GD is T.readinessGapSeconds - R.readinessGapSeconds.
table_diff(_, _, '', '').

field(Dict, Key, Value) :- ( get_dict(Key, Dict, V), V \== none -> Value = V ; Value = '' ).

fixed(_, '', '') :- !.
fixed(Digits, Number, Text) :- format(atom(Text), "~*f", [Digits, Number]).

ms(Seconds, Text) :- Ms is Seconds * 1000, fixed(4, Ms, Text).

signed(N, Text) :- ( N > 0 -> format(atom(Text), "+~d", [N]) ; format(atom(Text), "~d", [N]) ).

percent_text(none, '-') :- !.
percent_text(P, Text) :- format(atom(Text), "~1f%", [P]).

lines_text(Lines, Text) :-
    atomic_list_concat(Lines, '\n', Body), string_concat(Body, "\n", Text).

% comparison_md(+Info, +Rows, -Text): Info = _{ generated, environment, version, reps, limit }.
comparison_md(Info, Rows, Text) :-
    partition(has_reference, Rows, Complete, Partial),
    with_output_to(string(Text),
                   ( header(Info), summary_section(Complete), size_section(Complete),
                     dataset_section(Complete), tables_section(Complete), partial_section(Partial) )).

has_reference(Row) :- Row.reference.status == complete.

header(Info) :-
    format("# Heuristics against the exhaustive search (AI12.8)~n~n", []),
    format("- Generated: ~w by `swipl benchmark/ai12_comparison.pl`~n", [Info.generated]),
    format("- Environment: ~w~n", [Info.environment]),
    format("- Datasets: version ~w (`datasets.csv`), families `ai10` and `small`~n", [Info.version]),
    format("- Times: median of ~w measurements after one warm-up run; limit of the enumeration: ~w s~n",
           [Info.reps, Info.limit]),
    format("- Reference: best sequence of the complete enumeration with the shared decoder. It is not a proven global optimum, so the differences are a **gap to best enumerated**~n", []),
    format("- Differences: method - best enumerated, in seconds. Objectives: total waiting first, then total readiness gap~n", []).

summary_section(Rows) :-
    format("~n## Summary~n~n", []),
    format("| Method | Datasets | Equal to the best enumerated | Equal waiting | Mean waiting difference (s) | Largest (s) | Mean (%) | Largest (%) | Mean readiness gap difference (s) |~n|---|--:|--:|--:|--:|--:|--:|--:|--:|~n", []),
    forall(( comparison_method(Name, Title, _), summary(Rows, Name, S) ),
           ( percent_text(S.meanPercent, MP), percent_text(S.maxPercent, XP),
             format("| ~w | ~d | ~d | ~d | ~1f | ~d | ~w | ~w | ~1f |~n",
                    [Title, S.datasets, S.same, S.sameWaiting, S.meanDiff, S.maxDiff, MP, XP,
                     S.meanGapDiff]) )).

size_section(Rows) :-
    format("~n## By number of pizzas~n~n", []),
    format("Every size was enumerated completely: the sequences evaluated are N!. Times are the mean of the medians of the datasets; differences are the mean of the waiting differences.~n~n", []),
    format("| Pizzas | Datasets | Sequences evaluated | Exhaustive (ms) | Acceptance order (ms) | Constructive (ms) | Insertion (ms) | Acceptance order (s) | Constructive (s) | Insertion (s) |~n|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|~n", []),
    findall(N, ( member(R, Rows), N = R.n ), Ns0), sort(Ns0, Ns),
    forall(member(N, Ns), size_row(N, Rows)).

size_row(N, Rows) :-
    findall(R, ( member(R, Rows), R.n =:= N ), Here), length(Here, Count),
    Here = [First|_],
    mean_ms(Here, exhaustive, Exhaustive),
    findall(Ms, ( comparison_method(Name, _, _), mean_ms(Here, Name, Ms) ), Times),
    findall(D, ( comparison_method(Name, _, _), summary(Here, Name, S), fixed(1, S.meanDiff, D) ), Diffs),
    append([[N, Count], [First.reference.evaluated], [Exhaustive], Times, Diffs], Cells),
    atomic_list_concat(Cells, ' | ', Line), format("| ~w |~n", [Line]).

mean_ms(Rows, Name, Text) :-
    findall(M, ( member(R, Rows), row_entry(R, E), E.name == Name, E.time = stats(M, _, _, _) ), Ms),
    sum_list(Ms, Sum), length(Ms, Count), Mean is 1000 * Sum / Count,
    fixed(3, Mean, Text).

dataset_section(Rows) :-
    format("~n## By dataset~n~n", []),
    format("Total waiting / total readiness gap, in seconds; between parentheses, the difference of each one.~n~n", []),
    format("| Dataset | Best enumerated | Acceptance order | Constructive | Insertion with local search |~n|---|--:|--:|--:|--:|~n", []),
    forall(member(Row, Rows),
           ( findall(Cell, ( member(M, Row.methods), signed(M.waitingDiff, W), signed(M.gapDiff, G),
                             format(atom(Cell), "~d / ~d (~w / ~w)", [M.waiting, M.gap, W, G]) ), Cells),
             atomic_list_concat(Cells, ' | ', Line),
             format("| `~w` | ~d / ~d | ~w |~n", [Row.id, Row.reference.waiting, Row.reference.gap, Line]) )).

tables_section(Rows) :-
    format("~n## By table~n~n", []),
    format("Waiting / readiness gap of each table, in seconds; between parentheses, the difference of each one. A negative difference is a table served sooner than in the best enumerated sequence.~n~n", []),
    format("| Dataset | Table | Best enumerated | Acceptance order | Constructive | Insertion with local search |~n|---|---|--:|--:|--:|--:|~n", []),
    forall(( member(Row, Rows), member(R, Row.reference.tables) ),
           ( findall(Cell, ( member(M, Row.methods), member(T, M.tables), T.groupId == R.groupId,
                             table_diff(Row, T, WD, GD), signed(WD, W), signed(GD, G),
                             format(atom(Cell), "~d / ~d (~w / ~w)",
                                    [T.waitingSeconds, T.readinessGapSeconds, W, G]) ), Cells),
             atomic_list_concat(Cells, ' | ', Line),
             format("| `~w` | ~w | ~d / ~d | ~w |~n",
                    [Row.id, R.groupId, R.waitingSeconds, R.readinessGapSeconds, Line]) )).

partial_section([]) :- !.
partial_section(Rows) :-
    format("~n## Without reference~n~n", []),
    format("The enumeration did not finish within the limit, so these datasets are not compared.~n~n", []),
    format("| Dataset | Evaluated | N! |~n|---|--:|--:|~n", []),
    forall(member(R, Rows),
           format("| `~w` | ~d | ~d |~n", [R.id, R.reference.evaluated, R.reference.theoretical])).
