% Automated tests for the constructive table-priority rule (constructive.pl, AI12.2).
% How to run:  swipl -q -g run_tests -t halt test/constructive.plt  or ./run-tests.sh

:- use_module(library(plunit)).
:- use_module(schedule_example).       % before yall: its lambdas share variables (as in schedule_plan.plt)
:- use_module(library(apply)).
:- use_module(library(lists)).
:- use_module(library(yall)).
:- use_module('../schedule_model').
:- use_module('../schedule_heuristic').
:- use_module('../schedule_plan').
:- use_module('../constructive').
:- use_module('../exhaustive').
:- use_module('../benchmark/benchmark_instances').

% One employee and one oven slot. Work: g1 = 40+60 + 50+70 = 220 s, g2 = 30+65 = 95 s.
small(instance([group(g1, 0), group(g2, 10)],
               [pizza(b, g1, 0, 40, 60), pizza(a, g1, 0, 50, 70), pizza(c, g2, 10, 30, 65)],
               [employee(e1, 0)], [oven(o1, 1, 0)])).

solve(Instance, Ids, Schedule) :-
    heuristic_problem(Instance, none, Problem),
    run_heuristic(constructive, Problem, solution(Sequence, Schedule, _)),
    maplist([P, Id]>>arg(1, P, Id), Sequence, Ids).

sequence(Instance, Ids) :- solve(Instance, Ids, _).

one_line(Groups, Pizzas, instance(Groups, Pizzas, [employee(e1, 0)], [oven(o1, 1, 0)])).

:- begin_tests(constructive_rule).

% c 10-40 | 40-105, a 40-90 | 105-175, b 90-130 | 175-235:
% g1 waits 235 with gap 60, g2 waits 105 - 10 = 95.
test(hand_calculated_example) :-
    small(I), solve(I, Ids, Schedule),
    assertion(Ids == [c, a, b]),
    assertion(Schedule == [ op(c, g2, e1, 10, 40, o1, 1, 40, 105),
                            op(a, g1, e1, 40, 90, o1, 1, 105, 175),
                            op(b, g1, e1, 90, 130, o1, 1, 175, 235) ]),
    objective(I, Schedule, Key),
    assertion(Key == 330-60).

test(work_of_each_table) :-
    small(instance(_, Pizzas, _, _)), table_work(Pizzas, Works),
    assertion(Works == [g1-220, g2-95]).

% The work of the whole table counts, not its number of pizzas nor its shortest pizza.
test(work_and_not_number_of_pizzas) :-
    one_line([group(g1, 0), group(g2, 0)],
             [pizza(long, g1, 0, 90, 105), pizza(s1, g2, 0, 30, 60), pizza(s2, g2, 0, 30, 65)], I),
    sequence(I, Ids),
    assertion(Ids == [s2, s1, long]).

test(tables_with_equal_work_are_not_mixed) :-
    one_line([group(g1, 0), group(g2, 0)],
             [pizza(a1, g1, 0, 30, 60), pizza(b1, g2, 0, 30, 60),
              pizza(a2, g1, 0, 20, 90), pizza(b2, g2, 0, 20, 90)], I),
    sequence(I, Ids),
    assertion(Ids == [a2, a1, b2, b1]).

test(equal_work_the_table_confirmed_first) :-
    one_line([group(g1, 20), group(g2, 5)],
             [pizza(a, g1, 20, 30, 60), pizza(b, g2, 5, 30, 60)], I),
    sequence(I, Ids),
    assertion(Ids == [b, a]).

test(equal_work_and_confirmation_the_table_accepted_first) :-
    one_line([group(g2, 0), group(g1, 0)],
             [pizza(z, g2, 0, 30, 60), pizza(a, g1, 0, 30, 60)], I),
    sequence(I, Ids),
    assertion(Ids == [z, a]).

test(equal_cooking_in_a_table_the_pizza_accepted_first) :-
    one_line([group(g, 0)],
             [pizza(z, g, 0, 30, 60), pizza(a, g, 0, 50, 60), pizza(m, g, 0, 40, 60)], I),
    sequence(I, Ids),
    assertion(Ids == [z, a, m]).

% p1 was assembled before the origin: only its cooking is left (80 < 30 + 60). p3 has 40 s left.
test(started_assembly_counts_only_what_is_left) :-
    Pizzas = [pizza(p2, t2, 0, 30, 60), pizza(p1, t1, -60, assembled(e1, -50, -5), 80),
              pizza(p3, t3, -60, assembled(e2, -5, 40), 60)],
    table_work(Pizzas, Works),
    assertion(Works == [t1-80, t2-90, t3-100]).

:- end_tests(constructive_rule).

:- begin_tests(constructive_feasibility).

check(I) :-
    solve(I, Ids, Schedule),
    check_schedule(I, Schedule, Problems), assertion(Problems == []),
    I = instance(_, Pizzas, _, _),
    length(Pizzas, N), length(Ids, N1), assertion(N == N1).

test(feasible_for_every_benchmark_size) :-
    forall(( between(1, 30, N) ; member(N, [100, 200]) ), ( benchmark_instance(N, I), check(I) )).

test(one_pizza) :-
    one_line([group(g, 0)], [pizza(p, g, 0, 50, 70)], I),
    solve(I, _, Schedule),
    assertion(Schedule == [op(p, g, e1, 0, 50, o1, 1, 50, 120)]).

test(nothing_left_to_sequence) :-
    solve(instance([group(g, -90, [fixed(p, e, -80, -30, o, 1, -30, 40)])], [],
                   [employee(e, 0)], [oven(o, 1, 0)]), Ids, Schedule),
    assertion(Ids-Schedule == []-[]).

test(busy_resources_and_several_slots) :-
    check(instance([group(t1, 0), group(t2, 5)],
                   [pizza(p1, t1, 0, 55, 80), pizza(p2, t1, 0, 63, 90), pizza(p3, t2, 5, 49, 65)],
                   [employee(e1, 0, [60-100]), employee(e2, 30)],
                   [oven(o1, 2, 0, [busy(1, 80, 150)]), oven(o2, 1, 100)])).

test(same_answer_every_time) :-
    benchmark_instance(12, I),
    findall(Ids-S, ( between(1, 5, _), solve(I, Ids, S) ), All),
    sort(All, Distinct), length(Distinct, N), assertion(N == 1).

% Same decoder and evaluator, so a heuristic can never beat the complete enumeration.
test(never_better_than_the_exhaustive_search) :-
    forall(between(1, 7, N),
           ( benchmark_instance(N, I), solve(I, _, S), objective(I, S, Key),
             exhaustive_best(I, R, []),
             assertion(\+ key_better(Key, R.best.waiting-R.best.gap)) )).

:- end_tests(constructive_feasibility).

:- begin_tests(constructive_plan).

plan(Doc, Plan) :-
    plan_with_heuristic(_{ request: Doc.request, snapshot: Doc.snapshot },
                        _{ name: "constructive", parameters: _{}, restriction: "table priority" },
                        constructive, Plan).

% Work: grp-t01 has two pizzas and grp-t02 one, so grp-t02 goes first.
test(plan_of_the_contract) :-
    waiting_example(D), plan(D, Plan),
    assertion(Plan.dispatchSequence = ['ord-0002-0-0'|_]),
    assertion(Plan.contractVersion == "1.1"),
    assertion(Plan.diagnostics.feasible == true),
    assertion(Plan.algorithm.search.status == complete),
    assertion(Plan.algorithm.search.evaluated == 1).

test(started_work_is_kept) :-
    shared_example(D), plan(D, Plan),
    assertion(Plan.diagnostics.feasible == true),
    length(Plan.activities, N), length(D.snapshot.queue.pizzas, Expected),
    assertion(N == Expected).

:- end_tests(constructive_plan).
