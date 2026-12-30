% Tests of "best of both" (AI12.13): each heuristic can win, ties, budget, blocked and protected work.
% The properties common to every heuristic are in heuristics.plt.
% How to run:  swipl -q -g run_tests -t halt test/best_of_both.plt  or ./run-tests.sh

:- use_module(library(plunit)).
:- use_module(library(lists)).
:- use_module('../schedule_model').
:- use_module('../schedule_heuristic').
:- use_module('../constructive').
:- use_module('../insertion').
:- use_module('../best_of_both').
:- use_module('../benchmark/benchmark_datasets').

solve(Heuristic, Instance, Protection, Ids, Key, Search) :-
    heuristic_problem(Instance, Protection, Problem),
    run_heuristic(Heuristic, Problem, solution(Sequence, Schedule, Search)),
    findall(P, member(pizza(P, _, _, _, _), Sequence), Ids),
    objective(Instance, Schedule, Key).

both(Id, Options, Ids, Key, Search) :-
    benchmark_dataset(Id, Instance), solve(best_of_both(Options), Instance, none, Ids, Key, Search).

:- begin_tests(best_of_both).

% The values of each heuristic are the ones of the AI12.8 results.
test(the_insertion_wins) :-
    both('small-n8-s2', [], Ids, Key, S),
    assertion(Key == 744-10), assertion(S.winner-S.tie == 'insertion-local-search'-false),
    S.candidates = [C, I],
    assertion([C.name, C.totalWaitingSeconds, C.totalReadinessGapSeconds] == [constructive, 1000, 20]),
    assertion([I.name, I.totalWaitingSeconds, I.totalReadinessGapSeconds] == ['insertion-local-search', 744, 10]),
    benchmark_dataset('small-n8-s2', Instance),
    solve(insertion_local_search([]), Instance, none, Alone, _, _), assertion(Ids == Alone).

test(the_constructive_rule_wins) :-
    both('small-n9-s3', [], Ids, Key, S),
    assertion(Key == 1020-9), assertion(S.winner-S.tie == constructive-false),
    S.candidates = [_, I], assertion(I.totalWaitingSeconds == 1026),
    benchmark_dataset('small-n9-s3', Instance),
    solve(constructive, Instance, none, Alone, _, _), assertion(Ids == Alone).

test(equal_values_keep_the_constructive_plan) :-
    both('ai10-n4', [], _, Key, S),
    assertion(Key == 467-0), assertion(S.winner-S.tie == constructive-true).

% The readiness gap decides equal waiting: 340/60 against 340/0.
test(the_gap_decides_equal_waiting) :-
    Instance = instance([group(g, 0), group(h, 0)],
                        [pizza(a, g, 0, 30, 90), pizza(b, h, 0, 40, 60), pizza(c, h, 0, 90, 60)],
                        [employee(e, 0)], [oven(o, 2, 0)]),
    solve(constructive, Instance, none, _, K1, _), assertion(K1 == 340-60),
    solve(best_of_both([]), Instance, none, _, Key, S),
    assertion(Key == 340-0), assertion(S.winner-S.tie == 'insertion-local-search'-false).

test(never_worse_than_either, [forall(( dataset(Id, Family, _, _), Family \== large ))]) :-
    benchmark_dataset(Id, Instance), Budget = [max_evaluations(300)],
    solve(constructive, Instance, none, _, K1, _),
    solve(insertion_local_search(Budget), Instance, none, _, K2, _),
    solve(best_of_both(Budget), Instance, none, _, K, _),
    ( key_better(K2, K1) -> Best = K2 ; Best = K1 ),
    assertion(K == Best).

test(the_budget_is_the_one_of_the_insertion) :-
    both('small-n8-s2', [max_evaluations(1)], _, _, S),
    assertion(S.status == budget_exhausted), assertion(S.evaluated == 2),
    S.candidates = [C, I],
    assertion(C.status-C.evaluated == complete-1), assertion(I.status-I.evaluated == budget_exhausted-1),
    both('small-n8-s2', [], _, _, S2),
    assertion(S2.status == complete), S2.candidates = [_, I2], assertion(I2.status == local_optimum),
    assertion(S2.evaluated =:= I2.evaluated + 1).

% No oven works again: there are no totals to compare, and the plan is still an answer.
test(blocked_work_has_no_totals) :-
    Never is inf,
    Instance = instance([group(g, 0)], [pizza(p, g, 0, 30, 60)], [employee(e, 0)],
                        [oven(o, 1, 0, [busy(1, 0, Never)])]),
    heuristic_problem(Instance, none, Problem),
    run_heuristic(best_of_both([]), Problem, solution(_, _, S)),
    assertion(S.tie == true),
    forall(member(C, S.candidates),
           assertion(C.totalWaitingSeconds-C.totalReadinessGapSeconds == null-null)).

% Table a was accepted to be ready at 200 s and table b is new and shorter. The constructive rule
% puts b first, which would delay a: its answer is replaced by the stable sequence.
test(the_accepted_orders_are_protected) :-
    A = pizza(a, ta, 0, 60, 140), P = pizza(b, tb, 0, 30, 60),
    Instance = instance([group(ta, 0), group(tb, 0)], [A, P], [employee(e, 0)], [oven(o, 1, 0)]),
    solve(best_of_both([]), Instance, protection([ta-200], [A, P]), Ids, _, S),
    assertion(Ids == [a, b]), assertion(S.winner-S.tie == constructive-true),
    assertion(S.protectionFallback == true),
    S.candidates = [C, I],
    assertion(C.protectionFallback == true), assertion(\+ get_dict(protectionFallback, I, _)),
    solve(best_of_both([]), Instance, none, Free, _, _), assertion(Free == [b, a]).

:- end_tests(best_of_both).
