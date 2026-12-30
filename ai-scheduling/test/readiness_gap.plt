% Automated tests for the readiness-gap post-optimization (readiness_gap.pl, AI12.15).
% How to run:  swipl -q -g run_tests -t halt test/readiness_gap.plt  or ./run-tests.sh

:- use_module(library(plunit)).
:- use_module(library(aggregate)).
:- use_module(library(apply)).
:- use_module(library(lists)).
:- use_module('../schedule_model').
:- use_module('../schedule_heuristic').
:- use_module('../readiness_gap').
:- use_module('../constructive').
:- use_module('../insertion').
:- use_module('../exhaustive').

% closed(+Instance, -Schedule0, -Schedule): in the order of the instance, before and after.
closed(I, S0, S) :-
    instance_pizzas(I, Seq),
    closed(I, Seq, S0, S).

closed(I, Seq, S0, S) :-
    prepare(I, Prepared), I = instance(Groups, _, _, _),
    decode_prepared(Prepared, Seq, S0),
    close_readiness_gaps(Prepared, Groups, S0, S).

cooking(S, P, CS-CE) :- once(member(op(P, _, _, _, _, _, _, CS, CE), S)).

% One table, one employee, two slots: a is ready at 80 and b at 160.
two_slots(Busy, instance([group(g, 0)], [pizza(a, g, 0, 20, 60), pizza(b, g, 0, 40, 100)],
                         [employee(e1, 0)], [oven(o1, 2, 0, Busy)])).

% Slot o1: x1 of table x, ready at 70, and then y1 of table y. The last ones, x2 and y2, are in o2.
shared_slot(instance([group(x, 0), group(y, 0)],
                     [pizza(x1, x, 0, 10, 60), pizza(x2, x, 0, 10, 110),
                      pizza(y1, y, 0, 10, 20), pizza(y2, y, 0, 110, 110)],
                     [employee(e1, 0)], [oven(o1, 1, 0), oven(o2, 1, 0)])).

% small_case(+Seed, -Instance): 2 to 4 pizzas with short times, for the search of every delay. From
% the seed: 2 tables, 1 or 2 employees, 2 slots, a busy period and, sometimes, started work.
small_case(Seed, instance([group(g1, 0, Fixed), group(g2, 0)], Pizzas, Employees,
                          [oven(o1, 2, 0, [busy(1, B0, B1)])])) :-
    draws(Seed, 20, [N0, E0, F0, B|Ds]),
    N is 2 + N0 mod 3, E is 1 + E0 mod 2, B0 is 3 + B mod 9, B1 is B0 + 2,
    findall(employee(Id, 0), ( between(1, E, K), atom_concat(e, K, Id) ), Employees),
    ( F0 mod 3 =:= 0 -> Fixed = [fixed(f, e1, -9, -4, o1, 2, -4, 2)] ; Fixed = [] ),
    findall(pizza(P, G, 0, A, C),
            ( between(1, N, K), atom_concat(p, K, P), I1 is 3 * K - 2, I2 is I1 + 1, I3 is I1 + 2,
              nth1(I1, Ds, D1), nth1(I2, Ds, D2), nth1(I3, Ds, D3),
              ( K =< 2 -> nth1(K, [g1, g2], G) ; nth0(X, [g1, g2], G), X =:= D1 mod 2 ),
              A is 1 + D2 mod 3, C is 2 + D3 mod 4 ),
            Pizzas).

draws(_, 0, []) :- !.
draws(X0, N, [D|Ds]) :-
    X is (X0 * 1103515245 + 12345) mod 2147483648, D is X >> 16, N1 is N - 1, draws(X, N1, Ds).

% every_delay(+Instance, +Schedule0, -Schedule): every feasible schedule with the same assemblies,
% slots, order in each slot and last ready times, one cooking start at a time.
every_delay(I, S0, S) :-
    I = instance(Groups, _, _, _),
    group_ready_times(Groups, S0, Ready),
    maplist(some_start(Ready), S0, S),
    check_schedule(I, S, []),
    \+ ( nth1(I1, S, op(_, _, _, _, _, O, Slot, A, _)), nth1(I2, S, op(_, _, _, _, _, O, Slot, B, _)),
         I1 < I2, A > B ).

some_start(Ready, op(P, G, E, AS, AE, O, S, CS0, CE0), op(P, G, E, AS, AE, O, S, CS, CE)) :-
    memberchk(G-(_-Last), Ready),
    Duration is CE0 - CS0, Latest is Last - Duration,
    between(CS0, Latest, CS), CE is CS + Duration.

:- begin_tests(readiness_gap_rule).

test(the_first_pizza_waits_for_the_last_one) :-
    two_slots([], I), closed(I, S0, S),
    cooking(S0, a, A0), assertion(A0 == 20-80),
    cooking(S, a, A), assertion(A == 100-160),
    cooking(S, b, B), assertion(B == 60-160),
    objective(I, S0, K0), objective(I, S, K), assertion([K0, K] == [160-80, 160-0]).

test(outside_the_busy_periods_of_the_slot) :-
    two_slots([busy(1, 130, 150)], I), closed(I, _, S),
    cooking(S, a, A), assertion(A == 70-130),
    check_schedule(I, S, Problems), assertion(Problems == []).

% x1 needs the slot until 130, so y1, after it in the slot, has to leave it free. It can: y2 is ready
% at 250.
test(the_next_pizza_of_the_slot_moves_when_its_table_can_wait) :-
    shared_slot(I), closed(I, S0, S),
    cooking(S0, x1, X0), cooking(S0, y1, Y0), assertion(X0-Y0 == (10-70)-(70-90)),
    cooking(S, x1, X), cooking(S, y1, Y), assertion(X-Y == (70-130)-(230-250)),
    objective(I, S0, K0), objective(I, S, K), assertion([K0, K] == [380-220, 380-0]),
    check_schedule(I, S, Problems), assertion(Problems == []).

test(a_single_pizza_table_never_moves) :-
    I = instance([group(x, 0), group(y, 0)],
                 [pizza(x1, x, 0, 10, 60), pizza(x2, x, 0, 10, 110), pizza(y1, y, 0, 50, 20)],
                 [employee(e1, 0)], [oven(o1, 1, 0), oven(o2, 1, 0)]),
    closed(I, S0, S),
    cooking(S0, y1, Y), cooking(S, y1, Y1), assertion(Y1 == Y),
    cooking(S, x1, X1), assertion(X1 == 10-70),               % y1 starts at 70 in the same slot
    assertion(S == S0).

test(nothing_moves_without_a_smaller_gap) :-
    I = instance([group(x, 0)],
                 [pizza(x1, x, 0, 10, 60), pizza(x2, x, 0, 10, 50), pizza(x3, x, 0, 10, 40)],
                 [employee(e1, 0)], [oven(o1, 3, 0)]),
    closed(I, S0, S), assertion(S == S0).

% The first pizza is ready since 10 and cannot be ready later: the others have no reason to wait.
test(a_pizza_already_cooked_fixes_the_first_ready_time) :-
    I = instance([group(g, 0, [fixed(done, e1, -90, -50, o1, 1, -50, 10)])],
                 [pizza(a, g, 0, 20, 60), pizza(b, g, 0, 40, 100)],
                 [employee(e1, 0)], [oven(o1, 2, 0)]),
    closed(I, S0, S), assertion(S == S0).

test(blocked_work_is_not_changed) :-
    Never is inf,
    I = instance([group(g, 0)], [pizza(a, g, 0, 20, 60), pizza(b, g, 0, 40, 100)],
                 [employee(e1, 0)], [oven(o1, 1, 0, [busy(1, 90, Never)])]),
    closed(I, S0, S), assertion(S == S0).

test(empty_schedule) :-
    closed(instance([group(g, 0, [fixed(d, e1, -9, -5, o1, 1, -5, 4)])], [], [employee(e1, 0)],
                    [oven(o1, 1, 0)]), S0, S),
    assertion(S0-S == []-[]).

:- end_tests(readiness_gap_rule).

:- begin_tests(readiness_gap_properties).

% Every start of every cooking is tried: no feasible delay has a smaller gap, and no delay with the
% same gap starts any cooking earlier.
test(no_delay_is_better_and_no_pizza_waits_more_than_needed) :-
    findall(Changed,
            ( between(1, 150, Seed), small_case(Seed, I), closed(I, S0, S),
              once(( S == S0 -> Changed = no ; Changed = yes )),
              objective(I, S0, W0-G0), objective(I, S, W-G),
              check_schedule(I, S, Problems), assertion(Seed-Problems-W == Seed-[]-W0),
              assertion(( S == S0 ; G < G0 )),
              aggregate_all(min(Gx), ( every_delay(I, S0, X), objective(I, X, _-Gx) ), Best),
              assertion(Seed-G == Seed-Best),
              forall(( every_delay(I, S0, X), objective(I, X, _-Best) ),
                     assertion(( maplist(not_earlier, S, X) ))) ),
            All),
    aggregate_all(count, member(yes, All), Moved), assertion(Moved >= 30).

not_earlier(op(_, _, _, _, _, _, _, A, _), op(_, _, _, _, _, _, _, B, _)) :- A =< B.

% better_sequence/4 is a shortcut: the same answer as the two steps.
test(the_shortcut_gives_the_same_answer) :-
    forall(( between(1, 40, Seed), small_case(Seed, I) ),
           ( heuristic_problem(I, none, Problem), instance_pizzas(I, Seq),
             evaluate_sequence(Problem, Seq, E0),
             forall(permutation(Seq, Other),
                    ( evaluate_sequence(Problem, Other, E),
                      ( better_evaluation(E, E0) -> Expected = yes(E) ; Expected = no ),
                      ( better_sequence(Problem, Other, E0, E1) -> Got = yes(E1) ; Got = no ),
                      assertion(Got == Expected) )) )).

test(an_improvement_of_one_second_is_not_skipped) :-
    two_slots([], I), closed(I, S0, _), prepare(I, Prepared), I = instance(Groups, _, _, _),
    assertion(improving_schedule(Prepared, Groups, S0, 0-(160-1), 0-(160-0), _)),
    assertion(\+ improving_schedule(Prepared, Groups, S0, 0-(160-0), _, _)),
    assertion(\+ improving_schedule(Prepared, Groups, S0, 0-(159-9), _, _)).

% The enumeration compares the closed schedules, so no method can have a smaller gap than it.
test(the_exhaustive_search_is_the_best_of_the_closed_schedules) :-
    forall(( between(1, 60, Seed), small_case(Seed, I) ),
           ( findall(K, ( instance_pizzas(I, Ps), permutation(Ps, Seq), closed(I, Seq, _, S),
                          objective(I, S, K) ), Keys),
             msort(Keys, [Best|_]),
             exhaustive_best(I, R, []), assertion(R.best.waiting-R.best.gap == Best),
             heuristic_problem(I, none, Problem),
             forall(member(H, [constructive, insertion_local_search([])]),
                    ( run_heuristic(H, Problem, solution(_, SH, _)), objective(I, SH, KH),
                      assertion(\+ key_better(KH, Best)) )) )).

test(the_ai10_benchmark_can_measure_the_decoder_alone) :-
    two_slots([], I),
    exhaustive_best(I, R, [close_gaps(false)]), exhaustive_best(I, R1, []),
    assertion(R.best.waiting == R1.best.waiting),
    assertion(R1.best.gap < R.best.gap).

:- end_tests(readiness_gap_properties).
