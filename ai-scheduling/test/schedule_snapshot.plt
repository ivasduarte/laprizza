:- use_module(library(plunit)).
:- use_module(library(http/json)).
:- use_module('../schedule_snapshot').
:- use_module('../schedule_model').

% The shared contract example; tests change copies of it.
example(Body) :-
    setup_call_cleanup(open('fixtures/schedule-example.json', read, In, [encoding(utf8)]),
                       json_read_dict(In, Doc), close(In)),
    Body = _{ request: Doc.request, snapshot: Doc.snapshot }.

with_origin(Origin, Body0, Body) :-
    Body = Body0.put(request/planOrigin, Origin).

% put_where(+Id, +Key, +Value, +Dicts0, -Dicts): sets Key in the dict whose id is Id.
put_where(Id, Key, Value, Dicts0, Dicts) :-
    maplist(put_if(Id, Key, Value), Dicts0, Dicts).

put_if(Id, Key, Value, D0, D) :-
    (   get_dict(id, D0, Id) -> put_dict(Key, D0, Value, D) ; D = D0 ).

update_pizza(Id, Key, Value, Body0, Body) :-
    Pizzas0 = Body0.snapshot.queue.pizzas,
    put_where(Id, Key, Value, Pizzas0, Pizzas),
    Body = Body0.put(snapshot/queue/pizzas, Pizzas).

update_group(Id, Key, Value, Body0, Body) :-
    Groups0 = Body0.snapshot.queue.groups,
    put_where(Id, Key, Value, Groups0, Groups),
    Body = Body0.put(snapshot/queue/groups, Groups).

update_resource(Id, Key, Value, Body0, Body) :-
    Rs0 = Body0.snapshot.kitchenConfiguration.operationalResources,
    put_where(Id, Key, Value, Rs0, Rs),
    Body = Body0.put(snapshot/kitchenConfiguration/operationalResources, Rs).

% Same JSON text: dicts have a fresh anonymous tag each time, so == cannot compare them.
json_text(Dict, Text) :-
    with_output_to(string(Text), json_write_dict(current_output, Dict, [width(0)])).

% caught(+Body, -Error): the schedule_error(Error) raised by instance_from_request/3.
caught(Body, Error) :-
    catch(( instance_from_request(Body, _, _), Error = none ),
          schedule_error(Error), true).

:- begin_tests(snapshot_to_instance).

test(shared_example_becomes_the_expected_instance) :-
    example(B), instance_from_request(B, Inst, Info),
    assertion(Inst == instance([group('grp-t01', 0), group('grp-t02', 10)],
                               [pizza('ord-0001-0-0', 'grp-t01', 0, 55, 80),
                                pizza('ord-0001-1-0', 'grp-t01', 0, 63, 90),
                                pizza('ord-0002-0-0', 'grp-t02', 10, 41, 60)],
                               [employee('emp-1', 0), employee('emp-2', 0)],
                               [oven('oven-1', 2, 0), oven('oven-2', 1, 0)])),
    assertion(Info.ruleVersion == 2),
    assertion(Info.resourceConfigVersion == 3),
    assertion(Info.kitchenConfigurationId == "kc-demo"),
    assertion(Info.snapshotId == "snap-0001"),
    assertion(Info.excludedResources == []).

test(instance_gives_the_example_result) :-
    example(B), instance_from_request(B, Inst, _),
    instance_pizzas(Inst, Seq), decode(Inst, Seq, S), schedule_metrics(Inst, S, M),
    assertion(M.totalWaitingSeconds == 299),
    assertion(M.totalReadinessGapSeconds == 18),
    assertion(M.planFinishSeconds == 156),
    check_schedule(Inst, S, Problems), assertion(Problems == []).

test(confirmation_before_the_origin_is_a_negative_offset) :-
    example(B0), with_origin("2026-12-10T10:01:00+00:00", B0, B),
    instance_from_request(B, instance(Groups, Pizzas, _, _), _),
    assertion(Groups == [group('grp-t01', -60), group('grp-t02', -50)]),
    % released before the origin: available at the origin, never in the past
    assertion(forall(member(pizza(_, _, R, _, _), Pizzas), R == 0)).

test(waiting_already_elapsed_is_kept_when_the_plan_starts_later) :-
    example(B0), with_origin("2026-12-10T10:01:00+00:00", B0, B),
    instance_from_request(B, Inst, _),
    instance_pizzas(Inst, Seq), decode(Inst, Seq, S), schedule_metrics(Inst, S, M),
    assertion(M.totalWaitingSeconds == 419),    % (153 + 60) + (156 + 50)
    assertion(M.totalReadinessGapSeconds == 18),
    assertion(M.planFinishSeconds == 156).

test(timezone_offsets_are_honoured) :-
    example(B0), with_origin("2026-12-10T11:00:00+01:00", B0, B),
    instance_from_request(B, instance(Groups, _, _, _), _),
    assertion(Groups == [group('grp-t01', 0), group('grp-t02', 10)]).

test(subsecond_times_are_rounded_conservatively) :-
    example(B0),
    update_group("grp-t02", confirmedAt, "2026-12-10T10:00:10.600+00:00", B0, B1),
    update_pizza("ord-0002-0-0", releaseAt, "2026-12-10T10:00:10.600+00:00", B1, B),
    instance_from_request(B, instance(Groups, Pizzas, _, _), _),
    memberchk(group('grp-t02', Conf), Groups),
    memberchk(pizza('ord-0002-0-0', _, Rel, _, _), Pizzas),
    assertion(Conf == 10),                      % rounded down
    assertion(Rel == 11).                       % rounded up: never before the confirmation

test(same_marker_in_two_groups_stays_two_groups) :-
    example(B0),
    update_group("grp-t02", deliveryMarker, "M07", B0, B),
    instance_from_request(B, instance(Groups, _, _, _), Info),
    assertion(length(Groups, 2)),
    assertion(Info.markers == ['grp-t01'-"M07", 'grp-t02'-"M07"]).

test(unavailable_resources_are_left_out_and_reported) :-
    example(B0), update_resource("emp-2", availability, false, B0, B),
    instance_from_request(B, instance(_, _, Employees, _), Info),
    assertion(Employees == [employee('emp-1', 0)]),
    assertion(Info.excludedResources == ['emp-2']).

:- end_tests(snapshot_to_instance).


:- begin_tests(snapshot_errors).

invalid_snapshot(Body, Problems) :-
    caught(Body, invalid_snapshot(Problems)).
invalid_instance(Body, Problems) :-
    caught(Body, invalid_instance(Problems)).

test(missing_plan_origin) :-
    example(B0), del_dict(planOrigin, B0.request, _, Req), B = B0.put(request, Req),
    invalid_snapshot(B, Ps),
    assertion(memberchk(missing_field([request, planOrigin]), Ps)).

test(plan_origin_without_timezone) :-
    example(B0), with_origin("2026-12-10T10:00:00", B0, B),
    invalid_snapshot(B, Ps),
    assertion(memberchk(invalid_plan_origin("2026-12-10T10:00:00"), Ps)).

test(missing_queue_and_kitchen) :-
    example(B0), del_dict(queue, B0.snapshot, _, S0), del_dict(kitchenConfiguration, S0, _, S),
    B = B0.put(snapshot, S),
    invalid_snapshot(B, Ps),
    assertion(memberchk(missing_field([snapshot, kitchenConfiguration]), Ps)),
    assertion(memberchk(missing_field([snapshot, queue, groups]), Ps)),
    assertion(memberchk(missing_field([snapshot, queue, pizzas]), Ps)).

test(no_active_rule_version) :-
    example(B0), B = B0.put(snapshot/kitchenConfiguration/activeRuleVersion, null),
    invalid_snapshot(B, Ps),
    assertion(memberchk(missing_field([activeRuleVersion]), Ps)).

test(size_without_rule) :-
    example(B0), update_pizza("ord-0002-0-0", sizeId, "size-xl", B0, B),
    invalid_snapshot(B, Ps),
    assertion(Ps == [pizza_timing('ord-0002-0-0', missing_size_rule("size-xl"))]).

test(custom_component_type_has_no_role) :-
    example(B0),
    update_pizza("ord-0002-0-0", components,
                 [_{ id: "c-dough", role: "DOUGH", stockUnits: 1 },
                  _{ id: "c-custom", role: null, stockUnits: 1 }], B0, B),
    invalid_snapshot(B, Ps),
    assertion(Ps == [pizza_timing('ord-0002-0-0',
                                  invalid_recipe([component_without_known_role(["c-custom"])]))]).

test(every_problem_is_reported_together) :-
    example(B0),
    update_pizza("ord-0001-0-0", sizeId, "size-xl", B0, B1),
    update_pizza("ord-0002-0-0", releaseAt, "not a time", B1, B),
    invalid_snapshot(B, Ps),
    assertion(length(Ps, 2)),
    assertion(memberchk(pizza_timing('ord-0001-0-0', missing_size_rule(_)), Ps)),
    assertion(memberchk(invalid_time(pizza('ord-0002-0-0'), releaseAt), Ps)).

test(invalid_confirmation_time) :-
    example(B0), update_group("grp-t01", confirmedAt, "garbage", B0, B),
    invalid_snapshot(B, Ps),
    assertion(Ps == [invalid_time(group('grp-t01'), confirmedAt)]).

test(release_before_confirmation) :-
    example(B0), update_pizza("ord-0002-0-0", releaseAt, "2026-12-10T10:00:05+00:00", B0, B),
    invalid_instance(B, Ps),
    assertion(Ps == [release_before_confirmation('ord-0002-0-0', 5, 10)]).

test(pizza_of_an_unknown_group) :-
    example(B0), update_pizza("ord-0002-0-0", groupId, "nope", B0, B),
    invalid_instance(B, Ps),
    assertion(memberchk(unknown_group('ord-0002-0-0', nope), Ps)),
    assertion(memberchk(empty_group('grp-t02'), Ps)).

test(no_available_employees) :-
    example(B0),
    update_resource("emp-1", availability, false, B0, B1),
    update_resource("emp-2", availability, false, B1, B),
    invalid_instance(B, Ps),
    assertion(Ps == [no_employees]).

test(oven_without_capacity) :-
    example(B0),
    update_resource("oven-2", capacity, "many", B0, B),
    invalid_instance(B, Ps),
    assertion(Ps == [invalid_value(oven('oven-2'), slots, "many")]).

test(planning_changes_nothing_in_the_input) :-
    example(B), json_text(B, Before),
    instance_from_request(B, _, _),
    json_text(B, After),
    assertion(Before == After).

:- end_tests(snapshot_errors).

% ---------------------------------------------------------------------------------------------
% AI07.4: resource availability overrides
% ---------------------------------------------------------------------------------------------

ov(Id, Resource, Available, Extra, Dict) :-
    Dict = _{ id: Id, resourceId: Resource, available: Available, reason: "test" }.put(Extra).

with_overrides(Overrides, Body0, Body) :-
    Body = Body0.put(snapshot/kitchenConfiguration/resourceAvailabilityOverrides, Overrides).

notes_of(Info, Resource, Notes) :-
    findall(N, ( member(N, Info.availabilityNotes), get_dict(resourceId, N, Resource) ), Notes).

:- begin_tests(availability_overrides).

test(no_overrides_no_notes) :-
    example(B), instance_from_request(B, _, Info),
    assertion(Info.availabilityNotes == []).

test(resource_available_only_from_a_later_instant) :-
    example(B0), update_resource("emp-2", availability, false, B0, B1),
    ov("o1", "emp-2", true, _{ effectiveAt: "2026-12-10T10:01:40+00:00" }, O),
    with_overrides([O], B1, B),
    instance_from_request(B, Inst, Info),
    Inst = instance(_, _, Employees, _),
    assertion(Employees == [employee('emp-1', 0), employee('emp-2', 100)]),
    assertion(Info.excludedResources == []),
    notes_of(Info, 'emp-2', Notes),
    assertion(Notes == [availability_note{ resourceId: 'emp-2', note: available_from, seconds: 100 }]).

test(decoder_and_checker_respect_the_availability) :-
    example(B0), update_resource("emp-2", availability, false, B0, B1),
    ov("o1", "emp-2", true, _{ effectiveAt: "2026-12-10T10:01:40+00:00" }, O),
    with_overrides([O], B1, B),
    instance_from_request(B, Inst, _),
    instance_pizzas(Inst, Seq), decode(Inst, Seq, Schedule),
    assertion(forall(member(op(_, _, 'emp-2', AS, _, _, _, _, _), Schedule), AS >= 100)),
    check_schedule(Inst, Schedule, Problems), assertion(Problems == []).

test(unavailable_since_before_the_origin_is_excluded) :-
    example(B0),
    ov("o1", "oven-2", false, _{ effectiveAt: "2026-12-10T09:00:00+00:00" }, O),
    with_overrides([O], B0, B),
    instance_from_request(B, instance(_, _, _, Ovens), Info),
    assertion(Ovens == [oven('oven-1', 2, 0)]),
    assertion(Info.excludedResources == ['oven-2']),
    notes_of(Info, 'oven-2', Notes),
    assertion(Notes == [availability_note{ resourceId: 'oven-2', note: unavailable }]).

test(the_latest_past_override_wins_whatever_the_list_order) :-
    example(B0),
    ov("o1", "oven-2", false, _{ effectiveAt: "2026-12-10T08:00:00+00:00" }, Down),
    ov("o2", "oven-2", true, _{ effectiveAt: "2026-12-10T09:00:00+00:00" }, Up),
    with_overrides([Up, Down], B0, B),
    instance_from_request(B, instance(_, _, _, Ovens), Info),
    assertion(Ovens == [oven('oven-1', 2, 0), oven('oven-2', 1, 0)]),
    assertion(Info.availabilityNotes == []).

test(reduced_capacity_lowers_the_slots) :-
    example(B0),
    ov("o1", "oven-1", true, _{ effectiveAt: "2026-12-10T09:00:00+00:00", effectiveCapacity: 1 }, O),
    with_overrides([O], B0, B),
    instance_from_request(B, instance(_, _, _, Ovens), Info),
    assertion(Ovens == [oven('oven-1', 1, 0), oven('oven-2', 1, 0)]),
    notes_of(Info, 'oven-1', Notes),
    assertion(Notes == [availability_note{ resourceId: 'oven-1', note: capacity_reduced, slots: 1 }]).

test(future_unavailability_cannot_be_represented_so_the_resource_is_left_out) :-
    example(B0),
    ov("o1", "emp-2", false, _{ effectiveAt: "2026-12-10T10:05:00+00:00" }, O),
    with_overrides([O], B0, B),
    instance_from_request(B, instance(_, _, Employees, _), Info),
    assertion(Employees == [employee('emp-1', 0)]),
    assertion(Info.excludedResources == ['emp-2']),
    notes_of(Info, 'emp-2', Notes),
    assertion(Notes == [availability_note{ resourceId: 'emp-2', note: future_change_not_supported }]).

test(active_blocking_interval_leaves_the_resource_out) :-
    example(B0),
    ov("o1", "oven-1", false,
       _{ startAt: "2026-12-10T10:02:00+00:00", endAt: "2026-12-10T10:04:00+00:00" }, O),
    with_overrides([O], B0, B),
    instance_from_request(B, instance(_, _, _, Ovens), Info),
    assertion(Ovens == [oven('oven-2', 1, 0)]),
    notes_of(Info, 'oven-1', Notes),
    assertion(Notes == [availability_note{ resourceId: 'oven-1', note: blocking_interval_not_supported }]).

test(blocking_interval_already_over_is_history) :-
    example(B0),
    ov("o1", "oven-1", false,
       _{ startAt: "2026-12-10T08:00:00+00:00", endAt: "2026-12-10T09:00:00+00:00" }, O),
    with_overrides([O], B0, B),
    instance_from_request(B, instance(_, _, _, Ovens), Info),
    assertion(Ovens == [oven('oven-1', 2, 0), oven('oven-2', 1, 0)]),
    assertion(Info.availabilityNotes == []).

test(overrides_of_other_resources_do_not_interfere) :-
    example(B0),
    ov("o1", "oven-2", false, _{ effectiveAt: "2026-12-10T09:00:00+00:00" }, O),
    with_overrides([O], B0, B),
    instance_from_request(B, instance(_, _, Employees, _), _),
    assertion(Employees == [employee('emp-1', 0), employee('emp-2', 0)]).

test(all_employees_left_out_is_an_invalid_instance) :-
    example(B0),
    ov("o1", "emp-1", false, _{ effectiveAt: "2026-12-10T09:00:00+00:00" }, O1),
    ov("o2", "emp-2", false, _{ effectiveAt: "2026-12-10T09:00:00+00:00" }, O2),
    with_overrides([O1, O2], B0, B),
    caught(B, invalid_instance(Ps)),
    assertion(Ps == [no_employees]).

test(malformed_overrides_are_reported) :-
    example(B0),
    ov("bad-time", "emp-1", true, _{ effectiveAt: "yesterday" }, O1),
    ov("bad-interval", "emp-1", false,
       _{ startAt: "2026-12-10T10:04:00+00:00", endAt: "2026-12-10T10:02:00+00:00" }, O2),
    ov("no-when", "emp-1", true, _{}, O3),
    O4 = _{ id: "no-flag", resourceId: "emp-1", reason: "test",
            effectiveAt: "2026-12-10T10:01:00+00:00" },
    with_overrides([O1, O2, O3, O4], B0, B),
    caught(B, invalid_snapshot(Ps)),
    assertion(memberchk(invalid_override('bad-time', effectiveAt), Ps)),
    assertion(memberchk(invalid_override('bad-interval', blocking_interval), Ps)),
    assertion(memberchk(invalid_override('no-when', effectiveAt_or_interval), Ps)),
    assertion(memberchk(invalid_override('no-flag', available), Ps)).

:- end_tests(availability_overrides).

% ---------------------------------------------------------------------------------------------
% Versions are required (the result reports them) and "no oven left" is an invalid instance
% ---------------------------------------------------------------------------------------------

:- begin_tests(required_versions).

invalid_snapshot_of(Body, Problems) :- caught(Body, invalid_snapshot(Problems)).

test(snapshot_id_is_required) :-
    example(B0), B = B0.put(snapshot/meta/snapshotId, null),
    invalid_snapshot_of(B, Ps),
    assertion(Ps == [missing_field([snapshot, meta, snapshotId])]).

test(kitchen_configuration_id_is_required) :-
    example(B0), B = B0.put(snapshot/kitchenConfiguration/id, null),
    invalid_snapshot_of(B, Ps),
    assertion(Ps == [missing_field([snapshot, kitchenConfiguration, id])]).

test(resource_configuration_version_is_required) :-
    example(B0), del_dict(resourceConfigVersion, B0.snapshot.kitchenConfiguration, _, K),
    B = B0.put(snapshot/kitchenConfiguration, K),
    invalid_snapshot_of(B, Ps),
    assertion(Ps == [missing_field([snapshot, kitchenConfiguration, resourceConfigVersion])]).

test(rule_version_number_is_required) :-
    example(B0), del_dict(version, B0.snapshot.kitchenConfiguration.activeRuleVersion, _, R),
    B = B0.put(snapshot/kitchenConfiguration/activeRuleVersion, R),
    invalid_snapshot_of(B, Ps),
    assertion(Ps == [missing_field([snapshot, kitchenConfiguration, activeRuleVersion, version])]).

test(every_missing_version_is_reported_together) :-
    example(B0),
    B1 = B0.put(snapshot/meta/snapshotId, null),
    B2 = B1.put(snapshot/kitchenConfiguration/id, null),
    B = B2.put(snapshot/kitchenConfiguration/resourceConfigVersion, null),
    invalid_snapshot_of(B, Ps),
    assertion(length(Ps, 3)).

test(version_zero_is_a_version) :-
    example(B0), B = B0.put(snapshot/kitchenConfiguration/resourceConfigVersion, 0),
    instance_from_request(B, _, Info),
    assertion(Info.resourceConfigVersion == 0).

test(all_ovens_left_out_is_an_invalid_instance) :-
    example(B0),
    ov("o1", "oven-1", false,
       _{ startAt: "2026-12-10T10:02:00+00:00", endAt: "2026-12-10T10:04:00+00:00" }, O1),
    ov("o2", "oven-2", false, _{ effectiveAt: "2026-12-10T10:05:00+00:00" }, O2),
    with_overrides([O1, O2], B0, B),
    caught(B, invalid_instance(Ps)),
    assertion(Ps == [no_ovens]).

:- end_tests(required_versions).
