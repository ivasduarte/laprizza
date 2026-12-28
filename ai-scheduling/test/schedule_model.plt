% Automated tests for the shared scheduling model (schedule_model.pl: AI07, AI10, AI12).
% How to run:  swipl -q -g run_tests -t halt test/schedule_model.plt  or ./run-tests.sh

:- use_module(library(plunit)).
:- use_module(library(lists)).
:- use_module(library(http/json)).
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

% Worked example of the Sprint 3 step-by-step guide (chapter 4), used as a regression case:
% 2 dough units + sauce + cheese + 2 toppings = 55 / 80; 1 dough unit + sauce only = 38 / 60.
test(guide_worked_example_durations) :-
    pizza_durations(recipe(2, 1, 1, 2), A1, C1),
    pizza_durations(recipe(1, 1, 0, 0), A2, C2),
    assertion(A1-C1 == 55-80),
    assertion(A2-C2 == 38-60).

% The guide always adds the sauce step; the model adds it only when the BOM has a sauce entry.
test(guide_simple_pizza_without_sauce) :-
    pizza_durations(recipe(1, 0, 0, 0), A, C),
    assertion(A-C == 25-60).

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

% Guide timeline: simple pizza (38 / 60) released at 0, the other (55 / 80) at 30; one employee,
% one oven with 2 slots. Ready at 0 + 38 + 60 = 98 and 38 + 55 + 80 = 173.
test(guide_worked_example_timeline) :-
    I = instance([group(g1, 0), group(g2, 30)],
                 [pizza(simple, g1, 0, 38, 60), pizza(toppings, g2, 30, 55, 80)],
                 [employee(e1, 0)], [oven(o1, 2, 0)]),
    instance_pizzas(I, Seq), decode(I, Seq, S),
    assertion(S == [ op(simple, g1, e1, 0, 38, o1, 1, 38, 98),
                     op(toppings, g2, e1, 38, 93, o1, 2, 93, 173) ]),
    check_schedule(I, S, Problems), assertion(Problems == []).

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
    schedule_model:best_fit([s1-res(0, []), s2-res(50, [])], 60, 10, R, Start),
    assertion(R-Start == s2-60).

test(best_fit_when_none_free_takes_earliest) :-
    schedule_model:best_fit([s1-res(90, []), s2-res(70, []), s3-res(70, [])], 60, 10, R, Start),
    assertion(R-Start == s2-70).

test(best_fit_ties_keep_declaration_order) :-
    schedule_model:best_fit([s1-res(0, []), s2-res(0, [])], 10, 10, R, _),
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

% ---------------------------------------------------------------------------------------------
% AI07.2: durations from the versioned size rules and the pizza components
% ---------------------------------------------------------------------------------------------

size_rule_dict(_{ pizzaSizeId: "size-m",
                  assemblyRule: _{ doughBaseSeconds: 20, doughPerUnitSeconds: 5,
                                   sauceBaseSeconds: 10, saucePerDoughUnitSeconds: 3,
                                   perToppingOrCheeseEntrySeconds: 3 },
                  cookingRule: _{ baseDurationSeconds: 60, perDoughUnitSeconds: 10,
                                  perToppingEntrySeconds: 5 } }).

comp(Id, Role, Units, _{ id: Id, role: Role, stockUnits: Units }).

components(Dough, Sauce, Cheese, Toppings, Components) :-
    comp(dough, "DOUGH", Dough, D),
    findall(C, ( Sauce > 0, comp(sauce, "SAUCE", 1, C) ), Ss),
    findall(C, ( Cheese > 0, comp(cheese, "CHEESE", 1, C) ), Cs),
    findall(C, ( between(1, Toppings, I), atom_concat(top, I, Id), comp(Id, "TOPPING", 1, C) ), Ts),
    append([[D], Ss, Cs, Ts], Components).

:- begin_tests(timing_rules).

test(dict_rule_equals_statement_rule) :-
    size_rule_dict(D), timing_rule_from_dict(D, Rule), statement_rule(Statement),
    assertion(Rule == Statement).

test(rule_values_drive_the_durations) :-
    size_rule_dict(D0),
    D = D0.put(assemblyRule/doughBaseSeconds, 30).put(cookingRule/baseDurationSeconds, 100),
    timing_rule_from_dict(D, Rule),
    pizza_durations(Rule, recipe(2, 1, 1, 2), A, C),
    assertion(A == 65),                         % 55 + 10 on the dough base
    assertion(C == 120).                        % 80 + 40 on the cooking base

test(missing_group_is_reported) :-
    size_rule_dict(D0),
    del_dict(assemblyRule, D0, _, D1),
    catch(timing_rule_from_dict(D1, _), schedule_error(invalid_timing_rule(Bad)), true),
    length(Bad, N),
    assertion(N == 5).                          % the five assembly fields

test(all_invalid_fields_listed) :-
    size_rule_dict(D0),
    D = D0.put(cookingRule/baseDurationSeconds, -1).put(cookingRule/perToppingEntrySeconds, 2.5),
    catch(timing_rule_from_dict(D, _), schedule_error(invalid_timing_rule(Bad)), true),
    assertion(Bad == [cookingRule/baseDurationSeconds, cookingRule/perToppingEntrySeconds]).

test(rule_for_size_found_with_text_or_atom) :-
    size_rule_dict(D), V = _{ version: 2, sizeRules: [D] }, statement_rule(S),
    rule_for_size(V, "size-m", R1), rule_for_size(V, 'size-m', R2),
    assertion(R1 == S), assertion(R2 == S).

test(size_without_rule_is_an_error, [throws(schedule_error(missing_size_rule('size-xl')))]) :-
    size_rule_dict(D), rule_for_size(_{ version: 2, sizeRules: [D] }, 'size-xl', _).

test(no_rule_version_is_an_error, [throws(schedule_error(missing_size_rule(_)))]) :-
    rule_for_size(_{ version: 2 }, 'size-m', _).

:- end_tests(timing_rules).

:- begin_tests(recipe_from_components).

test(statement_example_two_dough_units) :-
    components(2, 1, 1, 2, Cs), recipe_from_components(Cs, R),
    assertion(R == recipe(2, 1, 1, 2)),
    pizza_durations(R, A, C), assertion(A-C == 55-80).

test(extra_topping_entry) :-
    components(2, 1, 1, 3, Cs), recipe_from_components(Cs, R),
    pizza_durations(R, A, C), assertion(A-C == 58-85).

test(three_dough_units) :-
    components(3, 1, 1, 2, Cs), recipe_from_components(Cs, R),
    pizza_durations(R, A, C), assertion(A-C == 63-90).

test(no_sauce_no_toppings) :-
    components(1, 0, 1, 0, Cs), recipe_from_components(Cs, R),
    assertion(R == recipe(1, 0, 1, 0)).

test(role_is_case_insensitive_and_text_or_atom) :-
    recipe_from_components([_{ id: d, role: dough, stockUnits: 1 }], R),
    assertion(R == recipe(1, 0, 0, 0)).

test(null_role_rejected) :-
    components(1, 1, 1, 0, Cs0), Cs = [_{ id: custom, role: null, stockUnits: 1 }|Cs0],
    catch(recipe_from_components(Cs, _), schedule_error(invalid_recipe(P)), true),
    assertion(P == [component_without_known_role([custom])]).

test(no_dough_rejected) :-
    catch(recipe_from_components([_{ id: s, role: "SAUCE", stockUnits: 1 }], _),
          schedule_error(invalid_recipe(P)), true),
    assertion(P == [dough_entries(0)]).

test(two_dough_entries_rejected) :-
    comp(a, "DOUGH", 1, A), comp(b, "DOUGH", 1, B),
    catch(recipe_from_components([A, B], _), schedule_error(invalid_recipe(P)), true),
    assertion(P == [dough_entries(2)]).

test(non_positive_or_missing_dough_units_rejected) :-
    forall(member(U, [0, -1, 1.5, "2"]),
           ( catch(recipe_from_components([_{ id: d, role: "DOUGH", stockUnits: U }], _),
                   schedule_error(invalid_recipe(P)), true),
             assertion(P == [invalid_dough_units(U)]) )),
    catch(recipe_from_components([_{ id: d, role: "DOUGH" }], _),
          schedule_error(invalid_recipe(P2)), true),
    assertion(P2 == [invalid_dough_units(none)]).

:- end_tests(recipe_from_components).

% The shared example of the contract (fixtures/schedule-example.json): all three pizzas.
:- begin_tests(contract_example).

test(durations_of_the_shared_example) :-
    setup_call_cleanup(open('fixtures/schedule-example.json', read, In, [encoding(utf8)]),
                       json_read_dict(In, Doc), close(In)),
    Kitchen = Doc.snapshot.kitchenConfiguration,
    findall(Id-(A-C),
            ( member(P, Doc.snapshot.queue.pizzas),
              rule_for_size(Kitchen.activeRuleVersion, P.sizeId, Rule),
              recipe_from_components(P.components, Recipe),
              pizza_durations(Rule, Recipe, A, C),
              Id = P.id ),
            Got),
    assertion(Got == ["ord-0001-0-0"-(55-80), "ord-0001-1-0"-(63-90), "ord-0002-0-0"-(41-60)]).

:- end_tests(contract_example).

% ---------------------------------------------------------------------------------------------
% AI07.4: "available from" of employees and oven slots, in the decoder and in the checker
% ---------------------------------------------------------------------------------------------

:- begin_tests(availability).

late_instance(instance([group(g, 0)], [pizza(p, g, 0, 55, 80)],
                       [employee(e1, 50)], [oven(o1, 1, 200)])).

test(decoder_waits_for_the_employee_and_the_oven) :-
    late_instance(I), instance_pizzas(I, Seq), decode(I, Seq, [op(p, g, e1, AS, AE, o1, 1, CS, CE)]),
    assertion(AS-AE == 50-105),                 % never before the employee is available
    assertion(CS-CE == 200-280),                % cooking waits for the oven, after assembly
    check_schedule(I, [op(p, g, e1, AS, AE, o1, 1, CS, CE)], Problems),
    assertion(Problems == []).

test(checker_rejects_work_before_availability) :-
    late_instance(I),
    check_schedule(I, [op(p, g, e1, 10, 65, o1, 1, 100, 180)], Problems),
    assertion(memberchk(employee_unavailable(p, e1), Problems)),
    assertion(memberchk(oven_unavailable(p, o1), Problems)).

test(an_available_employee_is_preferred_over_one_still_unavailable) :-
    I = instance([group(g, 0)], [pizza(p, g, 0, 55, 80)],
                 [employee(late, 500), employee(ready, 0)], [oven(o1, 1, 0)]),
    instance_pizzas(I, Seq), decode(I, Seq, [op(p, g, E, AS, _, _, _, _, _)]),
    assertion(E-AS == ready-0).

:- end_tests(availability).

% ---------------------------------------------------------------------------------------------
% AI08 (#559): busy periods of employees and oven slots (blocking intervals, capacity reductions)
% ---------------------------------------------------------------------------------------------

% One pizza (assembly 55, cooking 80), one employee and one oven; busy periods given per test.
one_pizza(EmployeeBusy, OvenSlots, OvenBusy,
          instance([group(g, 0)], [pizza(p, g, 0, 55, 80)],
                   [employee(e1, 0, EmployeeBusy)], [oven(o1, OvenSlots, 0, OvenBusy)])).

decoded_one(I, Op) :-
    instance_pizzas(I, Seq), decode(I, Seq, [Op]),
    check_schedule(I, [Op], Problems),
    assertion(Problems == []).

:- begin_tests(busy_periods).

test(empty_calendars_give_the_ai07_schedule_for_every_sequence) :-
    medium(I), I = instance(Gs, Pizzas, Es, Os),
    maplist([employee(E, F), employee(E, F, [])]>>true, Es, Es1),
    maplist([oven(O, N, F), oven(O, N, F, [])]>>true, Os, Os1),
    I1 = instance(Gs, Pizzas, Es1, Os1),
    prepare(I, P), prepare(I1, P1),
    forall(permutation(Pizzas, Seq),
           ( decode_prepared(P, Seq, S), decode_prepared(P1, Seq, S1), assertion(S == S1) )).

test(assembly_waits_for_the_end_of_a_blocking_interval) :-
    one_pizza([10-100], 1, [], I),
    decoded_one(I, op(p, g, e1, AS, AE, o1, 1, CS, CE)),
    assertion(AS-AE == 100-155),               % 0..55 would overlap 10..100: never split
    assertion(CS-CE == 155-235).

test(activity_that_ends_before_the_interval_is_not_delayed) :-
    one_pizza([60-100], 1, [], I),
    decoded_one(I, op(p, g, e1, AS, AE, _, _, _, _)),
    assertion(AS-AE == 0-55).

test(activity_may_end_exactly_when_the_interval_starts) :-
    one_pizza([55-100], 1, [], I),
    decoded_one(I, op(p, g, e1, 0, 55, _, _, _, _)).

test(overlapping_intervals_are_waited_together) :-
    one_pizza([40-120, 10-50], 1, [], I),       % unsorted and overlapping
    decoded_one(I, op(p, g, e1, AS, _, _, _, _, _)),
    assertion(AS == 120).

test(intervals_in_the_past_are_ignored) :-
    one_pizza([-300- -10], 1, [], I),
    decoded_one(I, op(p, g, e1, 0, 55, _, _, _, _)).

test(blocked_slot_sends_the_pizza_to_another_slot) :-
    one_pizza([], 2, [busy(1, 0, 500)], I),      % capacity reduced from 2 to 1
    decoded_one(I, op(p, g, e1, 0, 55, o1, S, CS, CE)),
    assertion(S-CS-CE == 2-55-135).

test(whole_oven_blocked_delays_cooking) :-
    one_pizza([], 2, [busy(1, 50, 300), busy(2, 50, 300)], I),
    decoded_one(I, op(p, g, e1, 0, 55, o1, 1, CS, CE)),
    assertion(CS-CE == 300-380).

test(employee_without_interval_is_preferred) :-
    I = instance([group(g, 0)], [pizza(p, g, 0, 55, 80)],
                 [employee(blocked, 0, [10-200]), employee(free, 0)], [oven(o1, 1, 0)]),
    decoded_one(I, op(p, g, E, AS, _, _, _, _, _)),
    assertion(E-AS == free-0).

test(every_sequence_with_busy_periods_is_feasible) :-
    I = instance([group(t1, 0), group(t2, 5)],
                 [pizza(p1, t1, 0, 55, 80), pizza(p2, t1, 0, 63, 90),
                  pizza(p3, t2, 5, 49, 65), pizza(p4, t2, 5, 41, 60)],
                 [employee(e1, 0, [30-90]), employee(e2, 0)],
                 [oven(o1, 2, 0, [busy(2, 0, 400)]), oven(o2, 1, 0, [busy(1, 100, 200)])]),
    I = instance(_, Pizzas, _, _),
    prepare(I, P),
    forall(permutation(Pizzas, Seq),
           ( decode_prepared(P, Seq, S), check_schedule(I, S, Problems),
             assertion(Problems == []) )).

test(checker_rejects_work_inside_busy_periods) :-
    one_pizza([10-100], 2, [busy(1, 60, 200)], I),
    check_schedule(I, [op(p, g, e1, 0, 55, o1, 1, 55, 135)], Problems),
    assertion(memberchk(employee_busy(p, e1), Problems)),
    assertion(memberchk(oven_busy(p, o1, 1), Problems)).

test(invalid_busy_periods_are_reported_together) :-
    I = instance([group(g, 0)], [pizza(p, g, 0, 55, 80)],
                 [employee(e1, 0, [50-50, x])], [oven(o1, 2, 0, [busy(3, 0, 10), busy(1, 20, 5)])]),
    catch(validate_instance(I), schedule_error(invalid_instance(Ps)), true),
    assertion(Ps == [ invalid_busy_period(employee(e1), 50-50),
                      invalid_busy_period(employee(e1), x),
                      invalid_busy_slot(oven(o1), 3),
                      invalid_busy_period(oven(o1), 20-5) ]).

test(period_without_end_sends_the_work_to_another_employee) :-
    Inf is inf,
    I = instance([group(g, 0)], [pizza(p1, g, 0, 55, 80), pizza(p2, g, 0, 55, 80)],
                 [employee(leaving, 0, [60-Inf]), employee(staying, 30)], [oven(o1, 2, 0)]),
    instance_pizzas(I, Seq), decode(I, Seq, S),
    assertion(S = [op(p1, g, leaving, 0, 55, _, _, _, _), op(p2, g, staying, 30, 85, _, _, _, _)]),
    check_schedule(I, S, Problems),
    assertion(Problems == []).

test(checker_rejects_work_after_a_period_without_end) :-
    Inf is inf,
    one_pizza([30-Inf], 1, [], I),
    check_schedule(I, [op(p, g, e1, 40, 95, o1, 1, 95, 175)], Problems),
    assertion(Problems == [employee_busy(p, e1)]).

test(only_the_end_may_be_infinite) :-
    Inf is inf,
    I = instance([group(g, 0)], [pizza(p, g, 0, 55, 80)],
                 [employee(e1, 0, [Inf-Inf, 10-Inf])], [oven(o1, 1, 0)]),
    catch(validate_instance(I), schedule_error(invalid_instance(Ps)), true),
    assertion(Ps == [invalid_busy_period(employee(e1), Inf-Inf)]).

test(busy_must_be_a_list) :-
    I = instance([group(g, 0)], [pizza(p, g, 0, 55, 80)],
                 [employee(e1, 0, none)], [oven(o1, 1, 0)]),
    catch(validate_instance(I), schedule_error(invalid_instance(Ps)), true),
    assertion(Ps == [invalid_value(employee(e1), busy, none)]).

:- end_tests(busy_periods).

% ---------------------------------------------------------------------------------------------
% AI08 (#560): fixed work (assemblies and cookings that already started) is never moved
% ---------------------------------------------------------------------------------------------

:- use_module('../exhaustive').

% p0 was assembled and cooked before the origin (ready at -15); p1 is still to plan.
ready_before_origin(instance([group(g, -200, [fixed(p0, e1, -150, -95, o1, 1, -95, -15)])],
                             [pizza(p1, g, 0, 55, 80)],
                             [employee(e1, 0)], [oven(o1, 1, 0)])).

:- begin_tests(fixed_work).

% g: first ready -15 (p0, real), last 135 (p1, planned); waiting 135 + 200, gap 135 + 15.
test(completed_pizza_keeps_the_first_readiness_and_the_waiting) :-
    ready_before_origin(I),
    instance_pizzas(I, Seq), decode(I, Seq, S),
    assertion(S == [op(p1, g, e1, 0, 55, o1, 1, 55, 135)]),
    schedule_metrics(I, S, M),
    assertion(M.totalWaitingSeconds == 335),
    assertion(M.totalReadinessGapSeconds == 150),
    assertion(M.planFinishSeconds == 135),
    assertion(M.tables = [_{ groupId: g, confirmedAt: -200, firstReadyAt: -15, lastReadyAt: 135,
                             waitingSeconds: 335, readinessGapSeconds: 150 }]),
    check_schedule(I, S, Problems), assertion(Problems == []).

test(cooking_in_progress_keeps_its_slot) :-
    I = instance([group(g, -100, [fixed(p0, e1, -90, -30, o1, 1, -30, 50)])],
                 [pizza(p1, g, 0, 20, 60)], [employee(e1, 0)], [oven(o1, 1, 0)]),
    instance_pizzas(I, Seq), decode(I, Seq, S),
    assertion(S == [op(p1, g, e1, 0, 20, o1, 1, 50, 110)]),     % waits for the slot
    check_schedule(I, S, Problems), assertion(Problems == []).

test(assembly_in_progress_keeps_its_employee_and_only_cooking_is_planned) :-
    I = instance([group(g, -20)],
                 [pizza(p1, g, 0, assembled(e1, -10, 45), 80), pizza(p2, g, 0, 30, 60)],
                 [employee(e1, 0)], [oven(o1, 2, 0)]),
    instance_pizzas(I, Seq), decode(I, Seq, S),
    assertion(S == [op(p1, g, e1, -10, 45, o1, 1, 45, 125),
                    op(p2, g, e1, 45, 75, o1, 2, 75, 135)]),     % e1 is busy until 45
    check_schedule(I, S, Problems), assertion(Problems == []).

test(assembly_done_before_the_origin_cooks_from_the_origin) :-
    I = instance([group(g, -200)], [pizza(p1, g, 0, assembled(e1, -100, -40), 80)],
                 [employee(e1, 0)], [oven(o1, 1, 0)]),
    instance_pizzas(I, Seq), decode(I, Seq, [op(p1, g, e1, -100, -40, o1, 1, CS, CE)]),
    assertion(CS-CE == 0-80).

test(only_fixed_work_is_a_valid_instance) :-
    I = instance([group(g, -300, [fixed(p0, e1, -200, -150, o1, 1, -150, -60)])], [],
                 [employee(e1, 0)], [oven(o1, 1, 0)]),
    validate_instance(I),
    decode(I, [], S), assertion(S == []),
    schedule_metrics(I, S, M),
    assertion(M.totalWaitingSeconds == 240),
    assertion(M.totalReadinessGapSeconds == 0),
    assertion(M.planFinishSeconds == -60).

test(group_with_only_fixed_work_is_not_empty) :-
    I = instance([group(g1, -300, [fixed(p0, e1, -200, -150, o1, 1, -150, -60)]), group(g2, 0)],
                 [pizza(p1, g2, 0, 55, 80)], [employee(e1, 0)], [oven(o1, 1, 0)]),
    validate_instance(I).

test(every_sequence_with_fixed_work_is_feasible) :-
    I = instance([group(t1, -120, [fixed(p0, e2, -110, -60, o1, 1, -60, 30)]), group(t2, 0)],
                 [pizza(p1, t1, 0, assembled(e1, -20, 35), 80), pizza(p2, t1, 0, 63, 90),
                  pizza(p3, t2, 0, 49, 65), pizza(p4, t2, 0, 41, 60)],
                 [employee(e1, 0), employee(e2, 0, [100-160])],
                 [oven(o1, 2, 0), oven(o2, 1, 0, [busy(1, 0, 40)])]),
    I = instance(_, Pizzas, _, _),
    prepare(I, P),
    forall(permutation(Pizzas, Seq),
           ( decode_prepared(P, Seq, S), check_schedule(I, S, Problems),
             assertion(Problems == []) )).

test(exhaustive_search_only_permutes_the_work_still_to_plan) :-
    I = instance([group(g, -200, [fixed(p0, e1, -150, -95, o1, 1, -95, -15)])],
                 [pizza(p1, g, 0, 55, 80), pizza(p2, g, 0, 41, 60)],
                 [employee(e1, 0)], [oven(o1, 1, 0)]),
    exhaustive_best(I, R, []),
    assertion(R.theoretical == 2),
    assertion(R.evaluated == 2),
    assertion(\+ memberchk(p0, R.best.sequence)).

test(checker_rejects_changes_to_fixed_work) :-
    I = instance([group(g, -100, [fixed(p0, e1, -90, -30, o1, 1, -30, 50)])],
                 [pizza(p1, g, 0, assembled(e1, -10, 20), 60)],
                 [employee(e1, 0)], [oven(o1, 1, 0)]),
    check_schedule(I, [op(p1, g, e1, -5, 20, o1, 1, 20, 80)], Problems),
    assertion(memberchk(fixed_assembly_changed(p1), Problems)),
    assertion(memberchk(overlap(slot, o1/1, p0, p1), Problems)).

% One employee with two pizzas started and none recorded as finished: a fact, not an error.
test(real_assemblies_of_one_employee_may_overlap) :-
    I = instance([group(g, -200)],
                 [pizza(p1, g, 0, assembled(e1, -40, 100), 80),
                  pizza(p2, g, 0, assembled(e1, -10, 45), 60), pizza(p3, g, 0, 30, 60)],
                 [employee(e1, 0)], [oven(o1, 3, 0)]),
    Real1 = op(p1, g, e1, -40, 100, o1, 1, 100, 180),
    Real2 = op(p2, g, e1, -10, 45, o1, 2, 45, 105),
    check_schedule(I, [Real1, Real2, op(p3, g, e1, 100, 130, o1, 3, 130, 190)], Ok),
    assertion(Ok == []),
    check_schedule(I, [Real1, Real2, op(p3, g, e1, 60, 90, o1, 3, 90, 150)], Bad),
    assertion(Bad == [overlap(employee, e1, p1, p3)]).

% BCK17: real times are rounded outwards, so consecutive cookings of one slot can share a second.
test(real_cookings_of_one_slot_may_overlap) :-
    I = instance([group(g, -200, [fixed(p1, e1, -150, -95, o1, 1, -95, -9),
                                  fixed(p2, e1, -90, -40, o1, 1, -10, 60)])],
                 [pizza(p3, g, 0, 30, 60)], [employee(e1, 0)], [oven(o1, 1, 0)]),
    check_schedule(I, [op(p3, g, e1, 0, 30, o1, 1, 60, 120)], Ok),
    assertion(Ok == []),
    check_schedule(I, [op(p3, g, e1, 0, 30, o1, 1, 30, 90)], Bad),
    assertion(Bad == [overlap(slot, o1/1, p2, p3)]).

test(checker_rejects_cooking_in_the_past) :-
    I = instance([group(g, -200)], [pizza(p1, g, 0, assembled(e1, -100, -40), 80)],
                 [employee(e1, 0)], [oven(o1, 1, 0)]),
    check_schedule(I, [op(p1, g, e1, -100, -40, o1, 1, -40, 40)], Problems),
    assertion(memberchk(cooking_in_the_past(p1), Problems)),
    assertion(\+ memberchk(wrong_assembly_duration(p1), Problems)).

test(invalid_fixed_work_is_reported_together) :-
    I = instance([group(g, -100, [fixed(p0, e1, -90, -30, o1, 1, -40, 50), not_fixed]),
                  group(h, 0, none)],
                 [pizza(p0, g, 0, 55, 80), pizza(p2, g, 0, assembled(e1, 30, 30), 60),
                  pizza(p3, h, 0, 41, 60)],
                 [employee(e1, 0)], [oven(o1, 1, 0)]),
    catch(validate_instance(I), schedule_error(invalid_instance(Ps)), true),
    assertion(Ps == [ invalid_fixed_work(p0),                  % cooking before assembly end
                      malformed(fixed, g, not_fixed),
                      invalid_value(group(h), fixed, none),
                      duplicate_ids(pizza, [p0]),
                      invalid_value(pizza(p2), assembly, assembled(30, 30)) ]).

:- end_tests(fixed_work).

% ---------------------------------------------------------------------------------------------
% AI08 (#561): blocked work (no resource of the needed type will ever be usable)
% ---------------------------------------------------------------------------------------------

:- begin_tests(blocked_work).

test(activity_that_no_oven_can_take_is_blocked) :-
    Inf is inf,
    I = instance([group(g, 0)], [pizza(p1, g, 0, 55, 80), pizza(p2, g, 0, 41, 60)],
                 [employee(e1, 0)], [oven(o1, 1, 0, [busy(1, 140, Inf)])]),
    instance_pizzas(I, Seq), decode(I, Seq, [Op1, Op2]),
    assertion(Op1 == op(p1, g, e1, 0, 55, o1, 1, 55, 135)),
    Op2 = op(p2, g, e1, 55, 96, o1, 1, CS, CE),                % 96 + 60 > 140: never
    assertion(CS =:= inf), assertion(CE =:= inf),
    assertion(op_blocked(Op2, cooking)),
    assertion(\+ op_blocked(Op1, _)).

test(blocked_work_takes_no_resource) :-
    Inf is inf,                                                 % p1 needs 100 s, only 90 fit
    I = instance([group(g, 0)], [pizza(p1, g, 0, 10, 100), pizza(p2, g, 0, 10, 60)],
                 [employee(e1, 0)], [oven(o1, 1, 0, [busy(1, 100, Inf)])]),
    instance_pizzas(I, Seq), decode(I, Seq, [Op1, Op2]),
    assertion(op_blocked(Op1, cooking)),
    assertion(Op2 == op(p2, g, e1, 10, 20, o1, 1, 20, 80)).    % the slot is still free

test(assembly_without_employee_is_blocked) :-
    Inf is inf,
    I = instance([group(g, 0)], [pizza(p1, g, 0, 55, 80)],
                 [employee(e1, 0, [0-Inf])], [oven(o1, 1, 0)]),
    instance_pizzas(I, Seq), decode(I, Seq, [Op]),
    assertion(op_blocked(Op, assembly)).

test(objective_and_metrics_of_blocked_work_are_infinite_not_errors) :-
    Inf is inf,
    I = instance([group(g, 0), group(h, 0)], [pizza(p1, g, 0, 55, 80), pizza(p2, h, 0, 41, 60)],
                 [employee(e1, 0)], [oven(o1, 1, 0, [busy(1, 140, Inf)])]),
    instance_pizzas(I, Seq), decode(I, Seq, S),
    objective(I, S, W-G),
    assertion(W =:= inf), assertion(G =:= inf),                  % a blocked group has no gap value
    schedule_metrics(I, S, M),
    assertion(M.planFinishSeconds =:= inf),
    maplist(op_dict, S, _).

% The oven stops for ever at 140: in acceptance order two pizzas are blocked, but putting p3
% (60 s of cooking) before p2 blocks only one.
test(exhaustive_prefers_fewer_blocked_activities) :-
    Inf is inf,
    I = instance([group(g, 0), group(h, 0)],
                 [pizza(p1, g, 0, 55, 80), pizza(p2, g, 0, 63, 90), pizza(p3, h, 0, 41, 60)],
                 [employee(e1, 0), employee(e2, 0)],
                 [oven(o1, 2, 0, [busy(1, 140, Inf), busy(2, 140, Inf)])]),
    instance_pizzas(I, Seq), decode(I, Seq, S0),
    aggregate_all(count, ( member(Op, S0), op_blocked(Op, _) ), InOrder),
    assertion(InOrder == 2),
    exhaustive_best(I, R, []),
    findall(P, ( member(Id, R.best.sequence), member(P, Seq), arg(1, P, Id) ), Best),
    decode(I, Best, S),
    aggregate_all(count, ( member(Op, S), op_blocked(Op, _) ), Blocked),
    assertion(Blocked == 1).

:- end_tests(blocked_work).
