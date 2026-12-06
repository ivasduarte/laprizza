% Automated tests for the shared scheduling model (schedule_model.pl: AI07, AI10, AI12).
% How to run:  swipl -q -g run_tests -t halt test/schedule_model.plt  or ./run-tests.sh

:- use_module(library(plunit)).
:- use_module(library(lists)).
:- use_module('../schedule_model').

% Two groups, one employee, one oven with one slot (hand-checked below).
small(instance([group(g1, 0), group(g2, 10)],
               [pizza(a, g1, 0, 50, 70), pizza(b, g1, 0, 40, 60), pizza(c, g2, 10, 30, 65)],
               [employee(e1, 0)],
               [oven(o1, 1, 0)])).

% Five pizzas, three groups, two employees, two ovens (2 + 1 slots), late resources.
medium(instance([group(t1, 0), group(t2, 5), group(t3, 20)],
                [pizza(p1, t1, 0, 55, 80), pizza(p2, t1, 0, 63, 90), pizza(p3, t2, 5, 49, 65),
                 pizza(p4, t2, 5, 58, 85), pizza(p5, t3, 20, 41, 60)],
                [employee(e1, 0), employee(e2, 30)],
                [oven(o1, 2, 0), oven(o2, 1, 100)])).

:- begin_tests(durations).

% Worked examples of the Sprint 3 statement (AI07).
test(two_dough_units_example) :-
    pizza_durations(recipe(2, 1, 1, 2), A, C),
    assertion(A == 55), assertion(C == 80).

test(extra_topping_entry) :-
    pizza_durations(recipe(2, 1, 1, 3), A, C),
    assertion(A == 58), assertion(C == 85).

test(three_dough_units) :-
    pizza_durations(recipe(3, 1, 1, 2), A, C),
    assertion(A == 63), assertion(C == 90).

% Cooking table of the statement: dough units 1..4 x topping entries 0..3.
test(cooking_table) :-
    Table = [1-[60, 65, 70, 75], 2-[70, 75, 80, 85], 3-[80, 85, 90, 95], 4-[90, 95, 100, 105]],
    forall(member(D-Row, Table),
           forall(nth0(T, Row, Expected),
                  ( cooking_seconds(recipe(D, 1, 1, T), Got), assertion(Got == Expected) ))).

test(sauce_and_cheese_do_not_change_cooking) :-
    cooking_seconds(recipe(2, 0, 0, 1), C1),
    cooking_seconds(recipe(2, 1, 1, 1), C2),
    assertion(C1 == C2).

test(no_sauce_entry_means_no_sauce_step) :-
    assembly_seconds(recipe(2, 0, 1, 2), A),
    assertion(A == 39).                       % 30 dough + 0 sauce + 9 ingredients

test(zero_dough_units_rejected, [throws(error(type_error(positive_integer, 0), _))]) :-
    assembly_seconds(recipe(0, 1, 1, 0), _).

test(negative_entries_rejected, [throws(error(type_error(nonneg, -1), _))]) :-
    cooking_seconds(recipe(1, 1, 1, -1), _).

:- end_tests(durations).

:- begin_tests(validation).

test(valid_instance) :-
    medium(I), validate_instance(I).

test(all_problems_reported_together) :-
    I = instance([group(g1, 0), group(g1, 0), group(g2, 5)],
                 [pizza(a, g1, 0, 0, 60), pizza(b, gx, 0, 10, 60), pizza(c, g2, 3, 10, 60)],
                 [], [oven(o1, 0, 0)]),
    catch(validate_instance(I), schedule_error(invalid_instance(Ps)), true),
    assertion(memberchk(duplicate_ids(group, [g1]), Ps)),
    assertion(memberchk(invalid_value(pizza(a), assemblySeconds, 0), Ps)),
    assertion(memberchk(unknown_group(b, gx), Ps)),
    assertion(memberchk(release_before_confirmation(c, 3, 5), Ps)),
    assertion(memberchk(no_employees, Ps)),
    assertion(memberchk(invalid_value(oven(o1), slots, 0), Ps)).

test(empty_group_rejected) :-
    I = instance([group(g1, 0), group(g2, 0)], [pizza(a, g1, 0, 10, 60)],
                 [employee(e1, 0)], [oven(o1, 1, 0)]),
    catch(validate_instance(I), schedule_error(invalid_instance(Ps)), true),
    assertion(Ps == [empty_group(g2)]).

:- end_tests(validation).

:- begin_tests(decoder).

% a: assembly 0-50, cooking 50-120; b: assembly 50-90, waits for the slot, cooking 120-180;
% c: assembly 90-120, cooking 180-245.
test(hand_checked_schedule) :-
    small(I), I = instance(_, [A, B, C], _, _),
    decode(I, [A, B, C], S),
    assertion(S == [ op(a, g1, e1, 0, 50, o1, 1, 50, 120),
                     op(b, g1, e1, 50, 90, o1, 1, 120, 180),
                     op(c, g2, e1, 90, 120, o1, 1, 180, 245) ]).

% g1: last 180 - 0 = 180, gap 180 - 120 = 60; g2: 245 - 10 = 235, gap 0 (single pizza).
test(hand_checked_objective) :-
    small(I), I = instance(_, [A, B, C], _, _),
    decode(I, [A, B, C], S),
    objective(I, S, Key),
    assertion(Key == 415-60),
    schedule_metrics(I, S, M),
    assertion(M.planFinishSeconds == 245),
    assertion(M.tables = [ _{ groupId: g1, confirmedAt: 0, firstReadyAt: 120, lastReadyAt: 180,
                               waitingSeconds: 180, readinessGapSeconds: 60 },
                            _{ groupId: g2, confirmedAt: 10, firstReadyAt: 245, lastReadyAt: 245,
                               waitingSeconds: 235, readinessGapSeconds: 0 } ]).

% Best fit: a slot freed at 50 is used for a pizza ready at 60, leaving the slot freed at 0.
test(best_fit_prefers_resource_freed_last) :-
    schedule_model:best_fit([s1-0, s2-50], 60, R, F),
    assertion(R-F == s2-50).

test(best_fit_when_none_free_takes_earliest) :-
    schedule_model:best_fit([s1-90, s2-70, s3-70], 60, R, F),
    assertion(R-F == s2-70).

test(best_fit_ties_keep_declaration_order) :-
    schedule_model:best_fit([s1-0, s2-0], 10, R, _),
    assertion(R == s1).

% Every sequence of the medium instance decodes into a feasible schedule.
test(every_sequence_is_feasible) :-
    medium(I), I = instance(_, Pizzas, _, _),
    prepare(I, P),
    forall(permutation(Pizzas, Seq),
           ( decode_prepared(P, Seq, S), check_schedule(I, S, Problems),
             assertion(Problems == []) )).

test(resources_respect_availability) :-
    medium(I), I = instance(_, Pizzas, _, _),
    decode(I, Pizzas, S),
    forall(member(op(_, _, e2, AS, _, _, _, _, _), S), assertion(AS >= 30)),
    forall(member(op(_, _, _, _, _, o2, _, CS, _), S), assertion(CS >= 100)).

test(checker_detects_overlap_and_order) :-
    small(I),
    Bad = [ op(a, g1, e1, 0, 50, o1, 1, 40, 110),
            op(b, g1, e1, 40, 80, o1, 1, 100, 160),
            op(c, g2, e1, 80, 110, o1, 1, 160, 225) ],
    check_schedule(I, Bad, Ps),
    assertion(memberchk(cooking_before_assembly_end(a), Ps)),
    assertion(memberchk(overlap(employee, e1, a, b), Ps)),
    assertion(memberchk(overlap(slot, o1/1, a, b), Ps)).

test(checker_detects_missing_pizza) :-
    small(I),
    check_schedule(I, [op(a, g1, e1, 0, 50, o1, 1, 50, 120)], Ps),
    assertion(Ps = [coverage(_, _)]).

test(key_better_is_lexicographic) :-
    assertion(key_better(100-90, 101-0)),
    assertion(key_better(100-10, 100-20)),
    assertion(\+ key_better(100-10, 100-10)),
    assertion(\+ key_better(101-0, 100-90)).

:- end_tests(decoder).
