% Automated tests for the insertion construction with local search (insertion.pl, AI12.3).
% How to run:  swipl -q -g run_tests -t halt test/insertion.plt  or ./run-tests.sh

:- use_module(library(plunit)).
:- use_module(schedule_example).       % before yall: its lambdas share variables (as in schedule_plan.plt)
:- use_module(library(apply)).
:- use_module(library(lists)).
:- use_module(library(yall)).
:- use_module('../schedule_model').
:- use_module('../schedule_heuristic').
:- use_module('../schedule_plan').
:- use_module('../insertion').
:- use_module('../exhaustive').
:- use_module('../benchmark/benchmark_instances').

% One employee and one oven slot: a, b, c in acceptance order.
small(instance([group(g1, 0), group(g2, 10)],
               [pizza(a, g1, 0, 50, 70), pizza(b, g1, 0, 40, 60), pizza(c, g2, 10, 30, 65)],
               [employee(e1, 0)], [oven(o1, 1, 0)])).

solve(Options, Instance, Ids, Schedule, Search) :-
    heuristic_problem(Instance, none, Problem),
    run_heuristic(insertion_local_search(Options), Problem, solution(Sequence, Schedule, Search)),
    ids(Sequence, Ids).

ids(Sequence, Ids) :- maplist([P, Id]>>arg(1, P, Id), Sequence, Ids).

:- begin_tests(insertion_neighbours).

test(swaps_and_then_moves) :-
    findall(N, neighbour([a, b, c, d], N), Ns),
    assertion(Ns == [ [b, a, c, d], [c, b, a, d], [d, b, c, a],
                      [a, c, b, d], [a, d, c, b], [a, b, d, c],
                      [b, c, a, d], [b, c, d, a], [a, c, d, b],
                      [c, a, b, d], [d, a, b, c], [a, d, b, c] ]).

test(count_without_repetitions) :-
    forall(between(2, 8, N),
           ( numlist(1, N, S), findall(X, neighbour(S, X), Xs), sort(Xs, Distinct),
             length(Xs, Count), length(Distinct, DistinctCount),
             assertion(Count =:= (N - 1) * (3 * N - 4) // 2),
             assertion(Count == DistinctCount),
             assertion(\+ memberchk(S, Xs)),
             assertion(forall(member(X, Xs), msort(X, S))) )).

test(no_neighbours, [forall(member(S, [[], [a]])), fail]) :-
    neighbour(S, _).

:- end_tests(insertion_neighbours).

:- begin_tests(insertion_search).

% Construction: [a]; [a,b] 180-60 loses to [b,a] 170-70; then b,a,c 395-70, b,c,a 390 and the
% best, c,b,a 330-70. Local search: b,c,a and a,b,c are worse, c,a,b 330-60 is better (same waiting,
% smaller gap) and none of its 5 neighbours is.
% Evaluated: 1 start + 6 partial + 1 built + 3 + 5 neighbours.
test(hand_calculated_example) :-
    small(I), solve([], I, Ids, Schedule, Search),
    assertion(Ids == [c, a, b]),
    objective(I, Schedule, Key), assertion(Key == 330-60),
    assertion(Search.status == local_optimum),
    assertion(Search.evaluated == 16),
    assertion(Search.improvements == 1).

test(result_is_a_local_optimum) :-
    forall(between(2, 12, N),
           ( benchmark_instance(N, I), heuristic_problem(I, none, Pr),
             run_heuristic(insertion_local_search([]), Pr, solution(S, _, Search)),
             assertion(Search.status == local_optimum),
             evaluate_sequence(Pr, S, E),
             assertion(\+ ( neighbour(S, X), evaluate_sequence(Pr, X, EX),
                            better_evaluation(EX, E) )) )).

% The local search is needed: with 8 pizzas it improves what the construction gives.
test(local_search_improves_the_construction) :-
    benchmark_instance(8, I),
    solve([max_evaluations(38)], I, _, Built, S1),            % 1 + 36 + 1: construction only
    solve([], I, _, Final, S2),
    objective(I, Built, KeyBuilt), objective(I, Final, KeyFinal),
    assertion(S1.improvements == 0), assertion(S2.improvements > 0),
    assertion(key_better(KeyFinal, KeyBuilt)).

test(between_the_exhaustive_search_and_the_acceptance_order) :-
    forall(between(1, 7, N),
           ( benchmark_instance(N, I), solve([], I, _, S, _), objective(I, S, Key),
             instance_pizzas(I, Ps), decode(I, Ps, B), objective(I, B, Baseline),
             exhaustive_best(I, R, []),
             assertion(\+ key_better(Key, R.best.waiting-R.best.gap)),
             assertion(\+ key_better(Baseline, Key)) )).

test(equal_pizzas_keep_the_acceptance_order) :-
    I = instance([group(g, 0)], [pizza(z, g, 0, 30, 60), pizza(a, g, 0, 30, 60), pizza(m, g, 0, 30, 60)],
                 [employee(e, 0)], [oven(o, 1, 0)]),
    solve([], I, Ids, _, _),
    assertion(Ids == [z, a, m]).

test(same_answer_every_time) :-
    benchmark_instance(10, I),
    findall(Ids-N0, ( between(1, 5, _), solve([], I, Ids, _, Search), get_dict(evaluated, Search, N0) ), All),
    sort(All, Distinct), length(Distinct, N), assertion(N == 1).

test(one_pizza) :-
    solve([], instance([group(g, 0)], [pizza(p, g, 0, 50, 70)], [employee(e, 0)], [oven(o, 1, 0)]),
          _, Schedule, Search),
    assertion(Schedule == [op(p, g, e, 0, 50, o, 1, 50, 120)]),
    assertion(Search.status == local_optimum).

test(nothing_left_to_sequence) :-
    solve([], instance([group(g, -90, [fixed(p, e, -80, -30, o, 1, -30, 40)])], [],
                       [employee(e, 0)], [oven(o, 1, 0)]), Ids, _, Search),
    assertion(Ids == []), assertion(Search.status == local_optimum).

test(busy_resources_and_several_slots) :-
    I = instance([group(t1, 0), group(t2, 5)],
                 [pizza(p1, t1, 0, 55, 80), pizza(p2, t1, 0, 63, 90), pizza(p3, t2, 5, 49, 65)],
                 [employee(e1, 0, [60-100]), employee(e2, 30)],
                 [oven(o1, 2, 0, [busy(1, 80, 150)]), oven(o2, 1, 100)]),
    solve([], I, _, Schedule, _),
    check_schedule(I, Schedule, Problems), assertion(Problems == []).

:- end_tests(insertion_search).

:- begin_tests(insertion_budget).

% Every budget, whatever the phase in which it ends: feasible, complete, never exceeded and never
% worse than the acceptance order. 8 pizzas need more than 60 evaluations.
test(every_evaluation_budget) :-
    benchmark_instance(8, I), I = instance(_, Ps, _, _),
    decode(I, Ps, B), objective(I, B, Baseline),
    forall(between(1, 60, Max),
           ( solve([max_evaluations(Max)], I, _, S, Search),
             assertion(Search.status == budget_exhausted),
             assertion(Search.evaluated =< Max),
             check_schedule(I, S, Problems), assertion(Problems == []),
             objective(I, S, Key), assertion(\+ key_better(Baseline, Key)) )).

test(budget_of_one_is_the_acceptance_order) :-
    small(I), solve([max_evaluations(1)], I, Ids, _, Search),
    assertion(Ids == [a, b, c]), assertion(Search.evaluated == 1).

test(an_optimum_found_with_the_exact_budget_is_not_exhausted) :-
    small(I), solve([max_evaluations(16)], I, _, _, S1), assertion(S1.status == local_optimum),
    solve([max_evaluations(15)], I, _, _, S2), assertion(S2.status == budget_exhausted).

test(time_limit) :-
    benchmark_instance(100, I), get_time(T0),
    solve([time_limit(0.1), max_evaluations(100000000)], I, _, S, Search), get_time(T1),
    assertion(Search.status == budget_exhausted),
    check_schedule(I, S, Problems), assertion(Problems == []),
    assertion(T1 - T0 < 2).

test(invalid_budget, [forall(member(O, [max_evaluations(0), max_evaluations(1.5), time_limit(0)])),
                      throws(error(type_error(_, _), _))]) :-
    small(I), solve([O], I, _, _, _).

:- end_tests(insertion_budget).

:- begin_tests(insertion_plan).

plan(Body, Plan) :-
    plan_with_heuristic(Body, _{ name: "insertion-local-search", parameters: _{},
                                 restriction: "insertion and local search" },
                        insertion_local_search([]), Plan).

body(Doc, _{ request: Request, snapshot: Snapshot }) :-
    get_dict(request, Doc, Request), get_dict(snapshot, Doc, Snapshot).

% Three waiting pizzas: the heuristic reaches the best of the 6 sequences.
test(plan_of_the_contract) :-
    waiting_example(D), body(D, B), plan(B, Plan),
    plan_schedule(B.put(request/algorithm, _{ name: "exhaustive", parameters: _{} }), Best),
    assertion(Plan.objective =@= Best.objective),
    assertion(Plan.algorithm.search.status == local_optimum),
    assertion(Plan.diagnostics.feasible == true).

test(started_work_is_kept) :-
    shared_example(D), body(D, B), plan(B, Plan),
    assertion(Plan.diagnostics.feasible == true),
    length(Plan.activities, N), length(D.snapshot.queue.pizzas, Expected),
    assertion(N == Expected).

% grp-t01 was accepted and must be ready at 153: the search respects it, without the fallback.
test(replanning_needs_no_fallback) :-
    waiting_example(D), body(D, B0),
    B = B0.put(request/replan,
               _{ reason: "NEW_WORK",
                  previousPlan: _{ planId: "plan-0007", planOrigin: "2026-12-10T10:00:00+00:00",
                                   dispatchSequence: ["ord-0001-0-0", "ord-0001-1-0"],
                                   activities: [] } }),
    plan(B, Plan),
    assertion(\+ get_dict(protectionFallback, Plan.algorithm.search, _)),
    member(T, Plan.tables), T.groupId == 'grp-t01', !,
    assertion(T.lastReadyOffset =< 153).

% Even when the budget only allows the start, the start is the stable sequence.
test(no_fallback_with_the_smallest_budget) :-
    benchmark_instance(6, I), I = instance(_, Ps, _, _), reverse(Ps, Stable),
    decode(I, Stable, S), schedule_metrics(I, S, M),
    findall(G-L, ( member(T, M.tables), G = T.groupId, L = T.lastReadyAt ), Deadlines),
    heuristic_problem(I, protection(Deadlines, Stable), Pr),
    forall(member(Max, [1, 10, 1000]),
           ( run_heuristic(insertion_local_search([max_evaluations(Max)]), Pr, solution(_, _, X)),
             assertion(\+ get_dict(protectionFallback, X, _)) )).

:- end_tests(insertion_plan).
