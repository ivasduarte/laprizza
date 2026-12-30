% Properties that every heuristic of AI12 must keep, checked on the same instances (AI12.6).
% The rules of a heuristic are tested in its own file; here only what must be true for all of them.
% The properties are checked from the statement, without check_schedule/3 or the decoder: an error
% in the shared model must not hide itself.
% How to run:  swipl -q -g run_tests -t halt test/heuristics.plt  or ./run-tests.sh

:- use_module(library(plunit)).
:- use_module(library(apply)).
:- use_module(library(lists)).
:- use_module('../schedule_model').
:- use_module('../schedule_heuristic').
:- use_module('../constructive').
:- use_module('../insertion').
:- use_module('../best_of_both').
:- use_module('../exhaustive').
:- use_module('../benchmark/benchmark_instances').

heuristic(constructive).
heuristic(insertion_local_search([max_evaluations(400)])).
heuristic(best_of_both([max_evaluations(400)])).

solve(Heuristic, Instance, Sequence, Schedule) :-
    heuristic_problem(Instance, none, Problem),
    run_heuristic(Heuristic, Problem, solution(Sequence, Schedule, _)).

% --- instances ------------------------------------------------------------------------------

% case(?Name, -Instance): the edge cases of the task and varied instances.
case(one_pizza, instance([group(g, 5)], [pizza(p, g, 5, 50, 70)],
                         [employee(e1, 0), employee(e2, 0)], [oven(o1, 2, 0)])).
case(ties, instance([group(g1, 0), group(g2, 0)],
                    [pizza(d, g1, 0, 30, 60), pizza(c, g2, 0, 30, 60),
                     pizza(b, g1, 0, 30, 60), pizza(a, g2, 0, 30, 60)],
                    [employee(e1, 0), employee(e2, 0)], [oven(o1, 2, 0)])).
case(one_employee, instance(Groups, Pizzas, [employee(e1, 0)], Ovens)) :-
    benchmark_instance(6, instance(Groups, Pizzas, _, Ovens)).
case(one_slot, instance(Groups, Pizzas, Employees, [oven(o1, 1, 0)])) :-
    benchmark_instance(6, instance(Groups, Pizzas, Employees, _)).
case(one_employee_and_one_slot, instance(Groups, Pizzas, [employee(e1, 0)], [oven(o1, 1, 0)])) :-
    benchmark_instance(6, instance(Groups, Pizzas, _, _)).
case(busy_periods, instance(Groups, Pizzas,
                            [employee(e1, 0, [60-100, 200-260]), employee(e2, 30)],
                            [oven(o1, 2, 0, [busy(1, 80, 150), busy(2, 300, 340)]), oven(o2, 1, 100)])) :-
    benchmark_instance(7, instance(Groups, Pizzas, _, _)).
% One employee and one oven never work again: all the work goes to the others.
case(resources_out_for_ever, instance(Groups, Pizzas,
                                      [employee(e1, 0, [0-Never]), employee(e2, 0)],
                                      [oven(o1, 2, 0, [busy(1, 0, Never), busy(2, 0, Never)]),
                                       oven(o2, 1, 0)])) :-
    Never is inf, benchmark_instance(6, instance(Groups, Pizzas, _, _)).
case(generated(Seed), Instance) :-
    between(1, 60, Seed), generated_instance(Seed, Instance).

% generated_instance(+Seed, -Instance): 1 to 9 pizzas in tables of 1 to 3, 1 to 3 employees and 1 to
% 3 ovens with 1 to 3 slots. The numbers come from the seed, so each instance is always the same.
generated_instance(Seed, instance(Groups, Pizzas, Employees, Ovens)) :-
    draws(Seed, 80, [NP0, NE0, NO0|Ds0]),
    NP is 1 + NP0 mod 9, NE is 1 + NE0 mod 3, NO is 1 + NO0 mod 3,
    employees(NE, Ds0, Ds1, Employees),
    ovens(NO, Ds1, Ds2, Ovens),
    tables(NP, 1, 0, Ds2, Groups, Pizzas).

draws(_, 0, []) :- !.
draws(X0, N, [D|Ds]) :-
    X is (X0 * 1103515245 + 12345) mod 2147483648,
    D is X >> 16, N1 is N - 1,
    draws(X, N1, Ds).

employees(0, Ds, Ds, []) :- !.
employees(N, [From, Start, Long|Ds0], Ds, [employee(Id, F, [S-E])|Es]) :-
    atom_concat(e, N, Id), F is From mod 40, S is 50 + Start mod 200, E is S + 10 + Long mod 60,
    N1 is N - 1, employees(N1, Ds0, Ds, Es).

ovens(0, Ds, Ds, []) :- !.
ovens(N, [Slots, From, Start|Ds0], Ds, [oven(Id, Sl, F, [busy(1, S, E)])|Os]) :-
    atom_concat(o, N, Id), Sl is 1 + Slots mod 3, F is From mod 90, S is 60 + Start mod 200, E is S + 45,
    N1 is N - 1, ovens(N1, Ds0, Ds, Os).

tables(0, _, _, _, [], []) :- !.
tables(N, T, Conf0, [Size0, Gap|Ds0], [group(G, Conf)|Gs], Pizzas) :-
    atom_concat(t, T, G), Conf is Conf0 + Gap mod 40, Size is min(N, 1 + Size0 mod 3),
    table_pizzas(Size, G, Conf, Ds0, Ds, Here),
    N1 is N - Size, T1 is T + 1,
    tables(N1, T1, Conf, Ds, Gs, Rest),
    append(Here, Rest, Pizzas).

table_pizzas(0, _, _, Ds, Ds, []) :- !.
table_pizzas(K, G, Conf, [R, A0, C0|Ds0], Ds, [pizza(P, G, Release, A, C)|Ps]) :-
    atomic_list_concat([G, '-', K], P),
    Release is Conf + R mod 25, A is 30 + A0 mod 40, C is 60 + 5 * (C0 mod 8),
    K1 is K - 1, table_pizzas(K1, G, Conf, Ds0, Ds, Ps).

% every_solution(:Check): Check(Instance, Schedule) for every heuristic and instance. A failure
% names the heuristic, the instance and the property.
:- meta_predicate every_solution(2).
every_solution(Check) :-
    forall(( heuristic(H), case(Name, I) ),
           ( solve(H, I, _, Schedule),
             ( call(Check, I, Schedule) -> Kept = yes ; Kept = no ),
             assertion(kept(H, Name, Check, Kept)) )).
kept(_, _, _, yes).

% --- properties -----------------------------------------------------------------------------

every_pizza_once(instance(_, Pizzas, _, _), Schedule) :-
    findall(P, member(pizza(P, _, _, _, _), Pizzas), Ps0), msort(Ps0, Ps),
    findall(P, member(op(P, _, _, _, _, _, _, _, _), Schedule), Got0), msort(Got0, Got),
    Ps == Got.

table_of_the_order(instance(_, Pizzas, _, _), Schedule) :-
    forall(member(op(P, G, _, _, _, _, _, _, _), Schedule),
           ( member(pizza(P, G0, _, _, _), Pizzas), G == G0 )).

durations_unchanged(instance(_, Pizzas, _, _), Schedule) :-
    forall(member(op(P, _, _, AS, AE, _, _, CS, CE), Schedule),
           ( member(pizza(P, _, _, A, C), Pizzas), AE - AS =:= A, CE - CS =:= C )).

released_then_assembled_then_cooked(instance(_, Pizzas, _, _), Schedule) :-
    forall(member(op(P, _, _, AS, AE, _, _, CS, _), Schedule),
           ( member(pizza(P, _, Release, _, _), Pizzas), AS >= Release, CS >= AE )).

% At the start of each activity, its employee or its slot has no other work, and slots exist.
capacity_respected(instance(_, _, _, Ovens), Schedule) :-
    forall(member(op(P, _, E, AS, _, O, S, CS, _), Schedule),
           ( \+ ( member(op(P1, _, E, S1, E1, _, _, _, _), Schedule), P1 \== P, S1 =< AS, AS < E1 ),
             \+ ( member(op(P2, _, _, _, _, O, S, S2, E2), Schedule), P2 \== P, S2 =< CS, CS < E2 ),
             slots(Ovens, O, Slots), between(1, Slots, S) )).

slots(Ovens, O, Slots) :- member(Oven, Ovens), arg(1, Oven, O), !, arg(2, Oven, Slots).

only_available_resources(instance(_, _, Employees, Ovens), Schedule) :-
    forall(member(op(_, _, E, AS, AE, O, S, CS, CE), Schedule),
           ( member(Employee, Employees), arg(1, Employee, E), arg(2, Employee, EFrom), AS >= EFrom,
             \+ ( arg(3, Employee, Busy), member(B0-B1, Busy), B0 < AE, AS < B1 ),
             member(Oven, Ovens), arg(1, Oven, O), arg(3, Oven, OFrom), CS >= OFrom,
             \+ ( arg(4, Oven, OBusy), member(busy(S, C0, C1), OBusy), C0 < CE, CS < C1 ) )).

:- begin_tests(heuristic_properties).

test(every_pizza_is_scheduled_once) :- every_solution(every_pizza_once).
test(pizzas_stay_in_their_table) :- every_solution(table_of_the_order).
test(durations_do_not_change) :- every_solution(durations_unchanged).
test(release_assembly_and_cooking_in_order) :- every_solution(released_then_assembled_then_cooked).
test(one_activity_at_a_time_in_each_employee_and_slot) :- every_solution(capacity_respected).
test(unavailable_resources_are_not_used) :- every_solution(only_available_resources).

% The checker of the plans agrees with the properties above.
test(the_checker_accepts_every_schedule) :-
    forall(( heuristic(H), case(Name, I) ),
           ( solve(H, I, _, S), check_schedule(I, S, Problems),
             assertion(Name-Problems == Name-[]) )).

test(same_answer_every_time) :-
    forall(( heuristic(H), case(Name, I) ),
           ( solve(H, I, Q1, S1), solve(H, I, Q2, S2),
             assertion(Name-Q1-S1 == Name-Q2-S2) )).

test(never_better_than_the_exhaustive_search) :-
    findall(I, ( between(1, 60, Seed), generated_instance(Seed, I), I = instance(_, Ps, _, _),
                 length(Ps, N), between(2, 6, N) ), Is),
    length(Is, Count), assertion(Count >= 20),
    forall(member(I, Is),
           ( exhaustive_best(I, R, []), Best = R.best.waiting-R.best.gap,
             forall(heuristic(H),
                    ( solve(H, I, _, S), objective(I, S, Key),
                      assertion(\+ key_better(Key, Best)) )) )).

% The instances are only useful if they are varied.
test(generated_instances_are_varied) :-
    findall(NP-NE, ( between(1, 60, Seed), generated_instance(Seed, instance(_, Ps, Es, _)),
                     length(Ps, NP), length(Es, NE) ), All),
    findall(NP, member(NP-_, All), NPs), sort(NPs, Sizes), assertion(Sizes == [1, 2, 3, 4, 5, 6, 7, 8, 9]),
    findall(NE, member(_-NE, All), NEs), sort(NEs, Staff), assertion(Staff == [1, 2, 3]),
    assertion(( member(Seed, [1, 2, 3, 4, 5]), generated_instance(Seed, instance(Gs, Ps1, _, _)),
                length(Gs, NG), length(Ps1, NP1), NG < NP1 )).

:- end_tests(heuristic_properties).

:- begin_tests(heuristic_edge_cases).

test(one_pizza_starts_at_its_release, [forall(heuristic(H))]) :-
    case(one_pizza, I), solve(H, I, _, S),
    assertion(S = [op(p, g, _, 5, 55, o1, _, 55, 125)]).

% Equal pizzas and tables: the acceptance order decides, not the identifiers.
test(ties_do_not_depend_on_the_identifiers, [forall(heuristic(H))]) :-
    case(ties, I), solve(H, I, Q, _), findall(P, member(pizza(P, _, _, _, _), Q), Ids),
    rename_ids(I, Renamed), solve(H, Renamed, Q2, _),
    findall(P, ( member(pizza(P2, _, _, _, _), Q2), new_id(P, P2) ), Ids2),
    assertion(Ids == Ids2).

test(one_employee_assembles_one_pizza_at_a_time, [forall(heuristic(H))]) :-
    case(one_employee, I), solve(H, I, _, S),
    findall(AS-AE, member(op(_, _, _, AS, AE, _, _, _, _), S), As0), msort(As0, As),
    assertion(\+ ( nextto(_-E1, S2-_, As), S2 < E1 )).

test(one_slot_cooks_one_pizza_at_a_time, [forall(heuristic(H))]) :-
    case(one_slot, I), solve(H, I, _, S),
    findall(CS-CE, member(op(_, _, _, _, _, _, _, CS, CE), S), Cs0), msort(Cs0, Cs),
    assertion(\+ ( nextto(_-E1, S2-_, Cs), S2 < E1 )).

test(work_goes_to_the_resources_that_still_work, [forall(heuristic(H))]) :-
    case(resources_out_for_ever, I), solve(H, I, _, S),
    findall(E-O, member(op(_, _, E, _, _, O, _, _, _), S), Used0), sort(Used0, Used),
    assertion(Used == [e2-o2]).

% No oven will ever work again: every pizza is reported as blocked, none gets an invented time.
test(without_any_oven_everything_is_blocked, [forall(heuristic(H))]) :-
    Never is inf, benchmark_instance(4, instance(Gs, Ps, Es, _)),
    solve(H, instance(Gs, Ps, Es, [oven(o1, 1, 0, [busy(1, 0, Never)])]), _, S),
    findall(A, ( member(Op, S), op_blocked(Op, A) ), Activities),
    assertion(Activities == [cooking, cooking, cooking, cooking]).

new_id(a, z1). new_id(b, k2). new_id(c, x3). new_id(d, b4).
rename_ids(instance(Gs, Ps0, Es, Os), instance(Gs, Ps, Es, Os)) :-
    findall(pizza(N, G, R, A, C), ( member(pizza(P, G, R, A, C), Ps0), new_id(P, N) ), Ps).

:- end_tests(heuristic_edge_cases).
