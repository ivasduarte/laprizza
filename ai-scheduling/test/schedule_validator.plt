% Tests of the independent validator (AI12.11): it accepts the right plans, and each rule rejects a
% plan with that mistake. The mistakes are made on the result, one at a time.
% How to run:  swipl -q -g run_tests -t halt test/schedule_validator.plt  or ./run-tests.sh

:- use_module(library(plunit)).
:- use_module(schedule_example).
:- use_module(library(apply)).
:- use_module(library(lists)).
:- use_module(library(readutil)).
:- use_module(library(yall)).
:- use_module('../schedule_validator').
:- use_module('../schedule_plan').
:- use_module('../benchmark/benchmark_datasets').

violations(Doc, Violations) :- validate_schedule(Doc, Doc.result, Violations).

% changed(+Path, +Value, -Violations): the shared example with one value of the result changed.
% The first key may be activity(Pizza) or table(Group), which names an item of the list.
changed(Path, Value, Violations) :-
    shared_example(Doc),
    change(Path, Value, Doc.result, Result),
    validate_schedule(Doc, Result, Violations).

change([], Value, _, Value).
change([activity(P)|Path], Value, R0, R) :- !, change_item(activities, pizzaId, P, Path, Value, R0, R).
change([table(G)|Path], Value, R0, R) :- !, change_item(tables, groupId, G, Path, Value, R0, R).
change([Key|Path], Value, D0, D) :-
    get_dict(Key, D0, V0), change(Path, Value, V0, V), put_dict(Key, D0, V, D).

change_item(List, IdKey, Id, Path, Value, R0, R) :-
    get_dict(List, R0, Items0),
    append(Before, [Item0|After], Items0), get_dict(IdKey, Item0, Id), !,
    change(Path, Value, Item0, Item),
    append(Before, [Item|After], Items),
    put_dict(List, R0, Items, R).

% with_overrides(+Overrides, -Violations): the plan of the example, with other availability.
with_overrides(Overrides, Violations) :-
    shared_example(Doc0),
    violations(Doc0.put(snapshot/kitchenConfiguration/resourceAvailabilityOverrides, Overrides), Violations).

change_at(Resource, Second, Available, Capacity,
          _{ id: "ov", resourceId: Resource, available: Available, effectiveCapacity: Capacity,
             effectiveAt: At, startAt: null, endAt: null }) :- time_text(Second, At).
interval(Resource, From, To, Available, Capacity,
         _{ id: "ov", resourceId: Resource, available: Available, effectiveCapacity: Capacity,
            effectiveAt: null, startAt: S, endAt: E }) :- time_text(From, S), time_text(To, E).

% time_text(+Seconds, -Text): the example starts at 10:00:00 UTC.
time_text(Seconds, Text) :-
    parse_time("2026-12-10T10:00:00Z", iso_8601, Origin), T is Origin + Seconds,
    format_time(string(Text), "%Y-%m-%dT%H:%M:%S+00:00", T).

:- begin_tests(validator_accepts).

test(the_example_of_the_contract) :-
    shared_example(Doc), violations(Doc, Vs), assertion(Vs == []).

test(the_plan_of_each_algorithm, [forall(member(Name, ["baseline", "exhaustive", "constructive",
                                                       "insertion-local-search", "best-of-both"])), nondet]) :-
    shared_example(Doc), Body = Doc.put(request/algorithm, _{ name: Name, parameters: _{} }),
    plan_schedule(Body, R), validate_schedule(Body, R, Vs), assertion(Vs == []).

% A pizza whose assembly started and whose cooking is still to be planned: assembly recorded as
% ended, still open, and open for longer than its 55 s. Real times have fractions of a second.
test(a_started_assembly_with_the_cooking_to_plan,
     [forall(( member(Start-End-Expected, [ "09:59:20.400"-"10:00:12.300"-(-40-13),
                                            "09:59:20.400"-null-(-40-16), "09:57:00.000"-null-(-180-0) ]),
               member(Name, ["baseline", "constructive", "insertion-local-search", "best-of-both"]) )), nondet]) :-
    shared_example(Doc),
    maplist([T, Text]>>( T == null -> Text = null ; format(string(Text), "2026-12-10T~sZ", [T]) ),
            [Start, End], [StartedAt, EndedAt]),
    append(Before, [P0|After], Doc.snapshot.queue.pizzas), get_dict(id, P0, "ord-0001-0-0"),
    P = P0.put(_{ status: "IN_PROGRESS", execution: _{
              assembly: _{ employeeId: "emp-1", startedAt: StartedAt, endedAt: EndedAt }, cooking: null } }),
    append(Before, [P|After], Pizzas),
    Body = Doc.put(snapshot/queue/pizzas, Pizzas).put(request/algorithm, _{ name: Name, parameters: _{} }),
    plan_schedule(Body, R), validate_schedule(Body, R, Vs), assertion(Vs == []),
    member(A, R.activities), A.pizzaId == 'ord-0001-0-0',
    assertion(A.assembly.startOffset-A.assembly.endOffset == Expected).

% A cleaning that ends when the first pizza starts, or starts when the last one ends, is no problem.
test(an_interval_that_only_touches_an_activity) :-
    interval("oven-2", 0, 96, false, null, Before), interval("oven-2", 156, 200, false, null, After),
    with_overrides([Before, After], Vs), assertion(Vs == []).

% A started pizza in slot 1 stays there when the oven closes; no planned pizza is in it.
test(started_work_in_a_resource_that_is_not_available) :-
    shared_example(Doc0), interval("emp-1", -115, -60, false, null, O),
    violations(Doc0.put(snapshot/kitchenConfiguration/resourceAvailabilityOverrides, [O]), Vs),
    assertion(Vs == []).

:- end_tests(validator_accepts).

:- begin_tests(validator_coverage).

test(missing_pizza) :-
    shared_example(Doc), exclude([A]>>get_dict(pizzaId, A, "ord-0002-0-0"), Doc.result.activities, As),
    changed([activities], As, Vs),
    assertion(memberchk(pizza_missing('ord-0002-0-0'), Vs)),
    assertion(memberchk(wrong_dispatch_sequence, Vs)).
test(repeated_pizza) :-
    shared_example(Doc), As = Doc.result.activities, last(As, A), append(As, [A], Twice),
    changed([activities], Twice, Vs), assertion(memberchk(pizza_repeated('ord-0002-0-0'), Vs)).
test(unknown_pizza) :-
    changed([activity("ord-0002-0-0"), pizzaId], "other", Vs),
    assertion(memberchk(pizza_unknown(other), Vs)), assertion(memberchk(pizza_missing('ord-0002-0-0'), Vs)).
test(wrong_group) :-
    changed([activity("ord-0002-0-0"), groupId], "grp-t01", Vs),
    assertion(memberchk(wrong_group('ord-0002-0-0'), Vs)).
test(malformed_activity) :-
    changed([activity("ord-0002-0-0"), cooking, startOffset], null, Vs),
    assertion(memberchk(malformed_activity(5), Vs)).
test(wrong_dispatch_sequence) :-
    changed([dispatchSequence], ["ord-0001-0-0"], Vs), assertion(Vs == [wrong_dispatch_sequence]).

:- end_tests(validator_coverage).

:- begin_tests(validator_times).

test(assembly_duration) :-
    changed([activity("ord-0002-0-0"), assembly],
            _{ employeeId: "emp-1", startOffset: 56, endOffset: 96, duration: 40, state: "planned" }, Vs),
    assertion(Vs == [wrong_duration('ord-0002-0-0', assembly)]).
test(cooking_duration) :-
    changed([activity("ord-0002-0-0"), cooking, startOffset], 97, Vs),
    assertion(Vs == [wrong_duration('ord-0002-0-0', cooking)]).
test(duration_field) :-
    changed([activity("ord-0002-0-0"), cooking, duration], 61, Vs),
    assertion(Vs == [wrong_duration('ord-0002-0-0', cooking)]).
% ord-0002-0-0 is released at 10 s; emp-1 and emp-2 are busy then, so it also overlaps.
test(before_release) :-
    changed([activity("ord-0002-0-0"), assembly],
            _{ employeeId: "emp-1", startOffset: 9, endOffset: 50, duration: 41, state: "planned" }, Vs),
    assertion(Vs == [before_release('ord-0002-0-0'),
                     overlap('emp-1', 1, 'ord-0001-0-0', 'ord-0002-0-0')]).
test(cooking_before_the_assembly_ends) :-
    changed([activity("ord-0002-0-0"), assembly],
            _{ employeeId: "emp-1", startOffset: 56, endOffset: 97, duration: 41, state: "planned" }, Vs),
    assertion(Vs == [cooking_before_assembly_end('ord-0002-0-0')]).
test(cooking_in_the_past) :-
    changed([activity("ord-0002-0-0"), cooking],
            _{ ovenId: "oven-2", slot: 1, startOffset: -1, endOffset: 59, duration: 60, state: "planned" }, Vs),
    assertion(memberchk(cooking_in_the_past('ord-0002-0-0'), Vs)).

:- end_tests(validator_times).

:- begin_tests(validator_resources).

test(unknown_oven) :-
    changed([activity("ord-0002-0-0"), cooking, ovenId], "oven-9", Vs),
    assertion(Vs == [unknown_resource('ord-0002-0-0', 'oven-9')]).
test(an_oven_is_not_an_employee) :-
    changed([activity("ord-0002-0-0"), assembly, employeeId], "oven-2", Vs),
    assertion(Vs == [unknown_resource('ord-0002-0-0', 'oven-2')]).
test(slot_that_the_oven_does_not_have, [forall(member(Slot, [0, 2]))]) :-
    changed([activity("ord-0002-0-0"), cooking, slot], Slot, Vs),
    assertion(Vs == [unknown_slot('ord-0002-0-0', 'oven-2', Slot)]).
test(two_pizzas_for_one_employee) :-
    changed([activity("ord-0001-1-0"), assembly, employeeId], "emp-1", Vs),
    assertion(Vs == [overlap('emp-1', 1, 'ord-0001-0-0', 'ord-0001-1-0'),
                     overlap('emp-1', 1, 'ord-0001-1-0', 'ord-0002-0-0')]).
test(two_pizzas_in_one_slot) :-
    changed([activity("ord-0001-1-0"), cooking, slot], 1, Vs),
    assertion(Vs == [overlap('oven-1', 1, 'ord-0001-0-0', 'ord-0001-1-0')]).
% ord-0000-1-0 is still in slot 1 of oven-1 until 20 s.
test(planned_pizza_in_the_slot_of_a_started_one) :-
    changed([activity("ord-0001-0-0"), cooking],
            _{ ovenId: "oven-1", slot: 1, startOffset: 19, endOffset: 99, duration: 80, state: "planned" }, Vs),
    assertion(memberchk(overlap('oven-1', 1, 'ord-0000-1-0', 'ord-0001-0-0'), Vs)).

test(employee_away_during_an_assembly) :-
    interval("emp-1", 95, 200, false, null, O), with_overrides([O], Vs),
    assertion(Vs == [resource_unavailable('ord-0002-0-0', 'emp-1', 95)]).
test(oven_closed_from_a_moment_on) :-
    change_at("oven-2", 100, false, null, O), with_overrides([O], Vs),
    assertion(Vs == [resource_unavailable('ord-0002-0-0', 'oven-2', 100)]).
% With one usable slot, slot 2 cannot be used and slot 1 can.
test(oven_with_fewer_slots) :-
    change_at("oven-1", 100, true, 1, O), with_overrides([O], Vs),
    assertion(Vs == [resource_unavailable('ord-0001-1-0', 'oven-1', 100)]).
test(interval_with_fewer_slots) :-
    interval("oven-1", 70, 71, true, 1, O), with_overrides([O], Vs),
    assertion(Vs == [resource_unavailable('ord-0001-1-0', 'oven-1', 70)]).
test(the_last_change_in_force_is_the_one_that_counts) :-
    change_at("oven-2", -20, true, null, Open), change_at("oven-2", -10, false, null, Closed),
    with_overrides([Closed, Open], Vs1),
    assertion(Vs1 == [resource_unavailable('ord-0002-0-0', 'oven-2', 96)]),
    change_at("oven-2", -5, true, null, Again), with_overrides([Again, Closed, Open], Vs2),
    assertion(Vs2 == []).

:- end_tests(validator_resources).

:- begin_tests(validator_started_and_blocked_work).

test(started_work_changed, [forall(member(Part-Key-Value, [ assembly-employeeId-"emp-2", cooking-slot-2,
                                                            cooking-ovenId-"oven-2" ]))]) :-
    changed([activity("ord-0000-1-0"), Part, Key], Value, Vs),
    assertion(memberchk(started_work_changed('ord-0000-1-0', Part), Vs)).
test(wrong_state) :-
    changed([activity("ord-0000-1-0"), cooking, state], "completed", Vs1),
    assertion(Vs1 == [wrong_state('ord-0000-1-0', cooking)]),
    changed([activity("ord-0002-0-0"), cooking, state], "in_progress", Vs2),
    assertion(Vs2 == [wrong_state('ord-0002-0-0', cooking)]).
test(blocked_pizza_that_could_be_planned) :-
    changed([diagnostics], _{ feasible: false, errors: [], warnings: [],
                              blocked: [_{ pizzaId: "ord-0002-0-0", groupId: "grp-t02", activity: "cooking" }] }, Vs),
    assertion(memberchk(blocked_without_reason('ord-0002-0-0'), Vs)),
    assertion(memberchk(blocked_with_activity('ord-0002-0-0'), Vs)).
test(wrong_feasible) :-
    changed([diagnostics, feasible], false, Vs), assertion(Vs == [wrong_feasible]).

:- end_tests(validator_started_and_blocked_work).

:- begin_tests(validator_values).

test(each_value_of_a_table, [forall(member(Field, [confirmedOffset, firstReadyOffset, lastReadyOffset,
                                                   completedPizzas]))]) :-
    changed([table("grp-t00"), Field], 7, Vs), assertion(Vs == [wrong_table('grp-t00', Field)]).
test(waiting_of_a_table) :-
    changed([table("grp-t00"), waitingSeconds], 139, Vs),
    assertion(Vs == [wrong_objective(totalWaitingSeconds), wrong_table('grp-t00', waitingSeconds)]).
test(gap_of_a_table) :-
    changed([table("grp-t00"), readinessGapSeconds], 0, Vs),
    assertion(Vs == [wrong_objective(totalReadinessGapSeconds), wrong_table('grp-t00', readinessGapSeconds)]).
test(each_total, [forall(member(Field, [totalWaitingSeconds, totalReadinessGapSeconds, planFinishSeconds]))]) :-
    changed([objective, Field], 1, Vs), assertion(Vs == [wrong_objective(Field)]).
test(missing_and_unknown_table) :-
    changed([table("grp-t02"), groupId], "other", Vs),
    assertion(Vs == [table_missing('grp-t02'), table_unknown(other)]).
test(protected_table_after_its_deadline) :-
    changed([table("grp-t01"), protectedDeadlineOffset], 152, Vs1),
    assertion(Vs1 == [deadline_missed('grp-t01')]),
    changed([table("grp-t01"), protectedDeadlineOffset], 153, Vs2), assertion(Vs2 == []).

:- end_tests(validator_values).

% ---------------------------------------------------------------------------------------------
% The benchmark datasets (AI12.7), planned through the whole service
% ---------------------------------------------------------------------------------------------

% dataset_body(+Id, -Body): the request with the pizzas of a dataset. Each pizza has its own size,
% whose rule gives exactly the durations of the dataset.
dataset_body(Id, _{ request: _{ planOrigin: "2026-12-10T10:00:00+00:00" },
                    snapshot: _{ meta: _{ snapshotId: Id },
                                 kitchenConfiguration: _{ id: "kc", resourceConfigVersion: 1,
                                     operationalResources: Resources, resourceAvailabilityOverrides: [],
                                     activeRuleVersion: _{ version: 1, sizeRules: Rules } },
                                 queue: _{ groups: GroupDicts, pizzas: PizzaDicts } } }) :-
    benchmark_dataset(Id, instance(Groups, Pizzas, Employees, Ovens)),
    findall(_{ id: E, type: "ASSEMBLY_EMPLOYEE", capacity: 1, availability: true },
            member(employee(E, 0), Employees), Es),
    findall(_{ id: O, type: "OVEN", capacity: N, availability: true }, member(oven(O, N, 0), Ovens), Os),
    append(Es, Os, Resources),
    findall(_{ id: G, deliveryMarker: G, confirmedAt: At }, ( member(group(G, C), Groups), time_text(C, At) ),
            GroupDicts),
    findall(_{ id: P, groupId: G, acceptanceSeq: I, releaseAt: At, status: "QUEUED", sizeId: P,
               components: [_{ id: "c-dough", role: "DOUGH", stockUnits: 1 }] },
            ( nth1(I, Pizzas, pizza(P, G, R, _, _)), time_text(R, At) ), PizzaDicts),
    findall(_{ pizzaSizeId: P,
               assemblyRule: _{ doughBaseSeconds: A, doughPerUnitSeconds: 0, sauceBaseSeconds: 0,
                                saucePerDoughUnitSeconds: 0, perToppingOrCheeseEntrySeconds: 0 },
               cookingRule: _{ baseDurationSeconds: C, perDoughUnitSeconds: 0, perToppingEntrySeconds: 0 } },
            member(pizza(P, _, _, A, C), Pizzas), Rules).

% The budget keeps the 200 pizzas short: the plan must be valid with any budget.
dataset_algorithm(_, "baseline", _{}).
dataset_algorithm(_, "constructive", _{}).
dataset_algorithm(_, "insertion-local-search", _{ maxEvaluations: 300, timeLimitSeconds: 60 }).
dataset_algorithm(_, "best-of-both", _{ maxEvaluations: 300, timeLimitSeconds: 60 }).
dataset_algorithm(N, "exhaustive", _{ timeLimitSeconds: 60 }) :- N =< 6.

:- begin_tests(validator_datasets).

test(every_plan_is_valid, [forall(( dataset(Id, _, N, _), dataset_algorithm(N, Name, Parameters) )), nondet]) :-
    dataset_body(Id, Body0),
    Body = Body0.put(request/algorithm, _{ name: Name, parameters: Parameters }),
    plan_schedule(Body, R), validate_schedule(Body, R, Vs),
    assertion(Vs == []),
    length(R.activities, Planned), assertion(Planned == N).

:- end_tests(validator_datasets).

:- begin_tests(validator_independence).

% Nothing of the project may be imported: only libraries of SWI-Prolog.
test(imports_only_libraries) :-
    read_file_to_terms('schedule_validator.pl', Terms, []),
    findall(F, member((:- use_module(F)), Terms), Files),
    assertion(Files \== []),
    forall(member(F, Files), assertion(F = library(_))),
    assertion(\+ ( member((:- D), Terms), D \= use_module(_), D \= module(_, _) )).

:- end_tests(validator_independence).
