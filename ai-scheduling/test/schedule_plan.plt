:- use_module(library(plunit)).
:- use_module(schedule_example).
:- use_module(library(http/json)).
:- use_module('../schedule_plan').
:- use_module('../schedule_model').

% The waiting orders of the shared example; the complete example is checked in started_work_example.
fixture(Doc) :- waiting_example(Doc).

body(Body) :- fixture(D), Body = _{ request: D.request, snapshot: D.snapshot }.

with_algorithm(Name, Params, B0, B) :-
    B = B0.put(request/algorithm, _{ name: Name, parameters: Params }).

% set acceptanceSeq of the three example pizzas, in their listed order
with_sequences(Seqs, B0, B) :-
    Pizzas0 = B0.snapshot.queue.pizzas,
    findall(P, ( nth1(I, Pizzas0, P0), nth1(I, Seqs, S), put_dict(acceptanceSeq, P0, S, P) ),
            Pizzas),
    B = B0.put(snapshot/queue/pizzas, Pizzas).

% Dicts have fresh anonymous tags and strings/atoms mix: compare their JSON content instead.
norm(Dict, d(Pairs)) :- is_dict(Dict), !,
    dict_pairs(Dict, _, Ps), maplist([K-V, K-N]>>norm(V, N), Ps, Pairs0), msort(Pairs0, Pairs).
norm(List, Ns) :- is_list(List), !, maplist(norm, List, Ns).
norm(Text, S) :- ( atom(Text) ; string(Text) ), !, text_to_string(Text, S).
norm(X, X).

% The runtime is measured, so it is not part of a hand-calculated result.
without_runtime(Result, Rest) :- del_dict(runtimeMs, Result.algorithm, _, A), Rest = Result.put(algorithm, A).

same_json(A, B) :- norm(A, NA), norm(B, NB), NA == NB.

table_values(T, W-G) :- W = T.waitingSeconds, G = T.readinessGapSeconds.

assembly_employee(A, E) :- E = A.assembly.employeeId.

release_and_start(A, Id-(Release-Start)) :-
    get_dict(pizzaId, A, Id), get_dict(releaseOffset, A, Release),
    get_dict(assembly, A, As), get_dict(startOffset, As, Start).

late_release(At, P0, P) :-
    (   get_dict(id, P0, "ord-0002-0-0") -> put_dict(releaseAt, P0, At, P) ; P = P0 ).

assembly_end(A, E) :- E = A.assembly.endOffset.

caught(Body, Error) :-
    catch(( plan_schedule(Body, _), Error = none ), schedule_error(Error), true).

:- begin_tests(baseline).

test(matches_the_hand_calculated_result_of_the_waiting_orders) :-
    fixture(Doc), body(B), plan_schedule(B, Result),
    without_runtime(Result, Exact),
    assertion(same_json(Exact, Doc.result)).

test(reproducible) :-
    body(B), plan_schedule(B, R1), plan_schedule(B, R2),
    assertion(same_json(R1, R2)).

test(dispatch_follows_acceptance_sequence_not_input_order) :-
    body(B0), with_sequences([3, 1, 2], B0, B),
    plan_schedule(B, R),
    assertion(R.dispatchSequence == ['ord-0001-1-0', 'ord-0002-0-0', 'ord-0001-0-0']).

test(repeated_acceptance_sequence_is_rejected) :-
    body(B0), with_sequences([7, 7, 7], B0, B),
    caught(B, invalid_snapshot(Ps)),
    assertion(Ps == [duplicate_acceptance_seq(7, ['ord-0001-0-0', 'ord-0001-1-0', 'ord-0002-0-0'])]).

test(only_the_repeated_sequence_is_reported) :-
    body(B0), with_sequences([1, 2, 2], B0, B),
    caught(B, invalid_snapshot(Ps)),
    assertion(Ps == [duplicate_acceptance_seq(2, ['ord-0001-1-0', 'ord-0002-0-0'])]).

test(acceptance_sequence_is_required) :-
    body(B0), Pizzas0 = B0.snapshot.queue.pizzas, Pizzas0 = [P0|Rest],
    del_dict(acceptanceSeq, P0, _, P),
    B = B0.put(snapshot/queue/pizzas, [P|Rest]),
    caught(B, invalid_snapshot(Ps)),
    assertion(Ps == [invalid_acceptance_seq('ord-0001-0-0')]).

% WEB11: the release offset the plan used is reported with each activity (rounded up, never
% before 0), next to the confirmation offset of its table.
test(release_offsets_are_reported_per_activity) :-
    body(B), plan_schedule(B, R),
    maplist(release_and_start, R.activities, Got),
    assertion(Got == ['ord-0001-0-0'-(0-0), 'ord-0001-1-0'-(0-0), 'ord-0002-0-0'-(10-55)]).

test(late_release_delays_the_assembly) :-
    body(B0), Pizzas0 = B0.snapshot.queue.pizzas,
    maplist(late_release("2026-12-10T10:01:30.200+00:00"), Pizzas0, Pizzas),
    B = B0.put(snapshot/queue/pizzas, Pizzas),
    plan_schedule(B, R),
    maplist(release_and_start, R.activities, Got),
    assertion(memberchk('ord-0002-0-0'-(91-91), Got)).   % 90.2 s rounded up

test(release_before_the_origin_is_offset_zero) :-
    body(B0), B = B0.put(request/planOrigin, "2026-12-10T10:00:30+00:00"),
    plan_schedule(B, R),
    maplist(release_and_start, R.activities, Got),
    assertion(forall(member(_-(Rel-_), Got), Rel == 0)).

test(table_metrics_are_per_order_group) :-
    body(B), plan_schedule(B, R),
    assertion(maplist(table_values, R.tables, [153-18, 146-0])).

test(the_result_changes_nothing_in_the_request) :-
    body(B), with_output_to(string(Before), json_write_dict(current_output, B, [width(0)])),
    plan_schedule(B, _),
    with_output_to(string(After), json_write_dict(current_output, B, [width(0)])),
    assertion(Before == After).

:- end_tests(baseline).

:- begin_tests(started_work_example).

% The complete shared example (WEB11): request, snapshot and result, with an order already started.
shared_body(Doc, Body) :-
    shared_example(Doc), Body = _{ request: Doc.request, snapshot: Doc.snapshot }.

activity_of(R, Id, A) :-
    member(A, R.activities), get_dict(pizzaId, A, P0), atom_string(P0, S), atom_string(Id, S), !.

test(matches_the_hand_calculated_result_of_the_shared_example) :-
    shared_body(Doc, B), plan_schedule(B, Result),
    without_runtime(Result, Exact),
    assertion(same_json(Exact, Doc.result)).

test(started_work_keeps_its_real_times_before_the_origin) :-
    shared_body(_, B), plan_schedule(B, R),
    activity_of(R, 'ord-0000-0-0', Ready), activity_of(R, 'ord-0000-1-0', InOven),
    assertion(Ready.cooking.state == completed),
    assertion(Ready.cooking.startOffset-Ready.cooking.endOffset == -74-(-14)),
    assertion(InOven.assembly.state-InOven.cooking.state == completed-in_progress),
    assertion(InOven.cooking.startOffset-InOven.cooking.endOffset == -60-20),
    assertion(R.objective.totalWaitingSeconds == 439),        % 140 + 153 + 146
    assertion(R.objective.totalReadinessGapSeconds == 52).    % 34 + 18 + 0

test(waiting_pizzas_have_the_same_activities_without_the_started_order) :-
    shared_body(_, B), body(B0), plan_schedule(B, R), plan_schedule(B0, R0),
    forall(( member(A0, R0.activities), get_dict(pizzaId, A0, Id) ),
           ( activity_of(R, Id, A), assertion(same_json(A, A0)) )).

test(exhaustive_search_never_moves_started_work) :-
    shared_body(_, B0), with_algorithm("exhaustive", _{ timeLimitSeconds: 5 }, B0, B),
    plan_schedule(B0, Base), plan_schedule(B, R),
    assertion(R.algorithm.search.theoreticalPermutations == 6),
    forall(member(Id, ['ord-0000-0-0', 'ord-0000-1-0']),
           ( activity_of(Base, Id, A0), activity_of(R, Id, A), assertion(same_json(A, A0)) )).

:- end_tests(started_work_example).

:- begin_tests(exhaustive_selector).

test(complete_search_is_better_than_the_baseline_on_the_lexicographic_objective) :-
    body(B0), with_algorithm("exhaustive", _{ timeLimitSeconds: 5 }, B0, B),
    plan_schedule(B, R), plan_schedule(B0, Base),
    assertion(R.objective.totalWaitingSeconds == 287),
    assertion(R.objective.totalReadinessGapSeconds == 33),
    % lower waiting wins even though the readiness gap is larger (299 / 18 for the baseline)
    assertion(Base.objective.totalWaitingSeconds == 299),
    assertion(R.objective.totalWaitingSeconds < Base.objective.totalWaitingSeconds),
    assertion(R.dispatchSequence == ['ord-0001-1-0', 'ord-0002-0-0', 'ord-0001-0-0']),
    assertion(R.algorithm.search.status == complete),
    assertion(R.algorithm.search.evaluated == 6),
    assertion(R.algorithm.search.theoreticalPermutations == 6),
    assertion(R.algorithm.search.bestOfAllPermutations == true),
    assertion(R.diagnostics.warnings == []).

test(search_does_not_depend_on_the_arrival_order_when_complete) :-
    body(B0), with_algorithm("exhaustive", _{ timeLimitSeconds: 5 }, B0, B1),
    with_sequences([1, 3, 2], B1, B2),
    plan_schedule(B1, R1), plan_schedule(B2, R2),
    assertion(same_json(R1.objective, R2.objective)).

test(default_time_limit_is_reported) :-
    body(B0), with_algorithm("exhaustive", _{}, B0, B),
    plan_schedule(B, R),
    assertion(R.algorithm.parameters.timeLimitSeconds == 10).

test(timed_out_search_is_not_claimed_to_be_the_best_of_all) :-
    body(B0), many_pizzas(12, B0, B1), with_algorithm("exhaustive", _{ timeLimitSeconds: 0.2 }, B1, B),
    plan_schedule(B, R),
    assertion(R.algorithm.search.status == timed_out),
    assertion(R.algorithm.runtimeMs >= 200),
    assertion(R.algorithm.search.bestOfAllPermutations == false),
    assertion(R.algorithm.search.evaluated < R.algorithm.search.theoreticalPermutations),
    assertion(R.diagnostics.feasible == true),
    findall(C, ( member(W, R.diagnostics.warnings), C = W.code ), Codes),
    assertion(Codes == [exhaustive_timed_out]),
    assertion(length(R.dispatchSequence, 12)).

% the last pizza belongs to the second table, released once that order was confirmed
pizza_of(N, N, P0, Id, P) :- !,
    P = P0.put(_{ id: Id, groupId: "grp-t02", acceptanceSeq: N,
                  releaseAt: "2026-12-10T10:00:10+00:00" }).
pizza_of(_, I, P0, Id, P) :-
    P = P0.put(_{ id: Id, groupId: "grp-t01", acceptanceSeq: I }).

% n pizzas of the same kind, one table, to make the permutation count explode
many_pizzas(N, B0, B) :-
    Pizzas0 = B0.snapshot.queue.pizzas, Pizzas0 = [P0|_],
    findall(P, ( between(1, N, I), format(atom(Id), 'big-~w', [I]), pizza_of(N, I, P0, Id, P) ),
            Pizzas),
    B = B0.put(snapshot/queue/pizzas, Pizzas).

:- end_tests(exhaustive_selector).

:- begin_tests(algorithm_errors).

test(missing_algorithm) :-
    body(B0), del_dict(algorithm, B0.request, _, Req), B = B0.put(request, Req),
    caught(B, invalid_algorithm(Ps)),
    assertion(Ps == [missing_field([request, algorithm, name])]).

test(unknown_algorithm) :-
    body(B0), with_algorithm("simulated-annealing", _{}, B0, B),
    caught(B, invalid_algorithm(Ps)),
    assertion(Ps == [unknown_algorithm("simulated-annealing",
                                  [baseline, exhaustive, constructive, 'insertion-local-search', 'best-of-both'])]).

% The name and the parameters are data: only the listed texts are accepted, whatever their type.
test(request_text_is_never_a_goal_nor_an_internal_error) :-
    body(B0),
    forall(member(Name, ["insertion_local_search", "insertion_local_search([])", "halt", "Constructive",
                         "constructive ", "", null, 5, ["constructive"], _{ a: 1 }]),
           ( with_algorithm(Name, _{}, B0, B), caught(B, E),
             assertion(E = invalid_algorithm([unknown_algorithm(_, _)])) )),
    forall(member(Params, [null, "halt", [1], 5]),
           ( with_algorithm("constructive", Params, B0, B), caught(B, E),
             assertion(E == invalid_algorithm([parameters_not_an_object])) )).

test(constructive_takes_no_parameters) :-
    body(B0), with_algorithm("constructive", _{ maxEvaluations: 5 }, B0, B),
    caught(B, invalid_algorithm(Ps)),
    assertion(Ps == [unexpected_parameters([maxEvaluations])]).

test(invalid_evaluation_budgets) :-
    body(B0),
    forall(member(M, [0, -1, 1.5, 1000001, "5", null]),
           ( with_algorithm("insertion-local-search", _{ maxEvaluations: M }, B0, B),
             caught(B, invalid_algorithm(Ps)),
             assertion(Ps == [invalid_parameter(maxEvaluations, M, integer_between(1, 1000000))]) )).

test(every_parameter_problem_together) :-
    body(B0),
    with_algorithm("insertion-local-search", _{ maxEvaluations: 0, timeLimitSeconds: 301, seed: 1 }, B0, B),
    caught(B, invalid_algorithm(Ps)),
    assertion(Ps == [ unexpected_parameters([seed]),
                      invalid_parameter(timeLimitSeconds, 301, between(1, 300)),
                      invalid_parameter(maxEvaluations, 0, integer_between(1, 1000000)) ]).

test(baseline_takes_no_parameters) :-
    body(B0), with_algorithm("baseline", _{ timeLimitSeconds: 5 }, B0, B),
    caught(B, invalid_algorithm(Ps)),
    assertion(Ps == [unexpected_parameters([timeLimitSeconds])]).

test(invalid_time_limits) :-
    body(B0),
    forall(member(L, [0, -1, 301, "5", null]),
           ( with_algorithm("exhaustive", _{ timeLimitSeconds: L }, B0, B),
             caught(B, invalid_algorithm(Ps)),
             assertion(Ps == [invalid_parameter(timeLimitSeconds, L, between(1, 300))]) )).

test(unexpected_exhaustive_parameter) :-
    body(B0), with_algorithm("exhaustive", _{ budget: 1 }, B0, B),
    caught(B, invalid_algorithm(Ps)),
    assertion(Ps == [unexpected_parameters([budget])]).

test(snapshot_errors_pass_through) :-
    body(B0), B = B0.put(snapshot/kitchenConfiguration/activeRuleVersion, null),
    caught(B, invalid_snapshot(Ps)),
    assertion(memberchk(missing_field([activeRuleVersion]), Ps)).

:- end_tests(algorithm_errors).

:- begin_tests(diagnostics).

test(resources_left_out_are_reported_as_warnings) :-
    body(B0),
    O = _{ id: "o1", resourceId: "emp-2", available: false, reason: "t",
           effectiveAt: "2026-12-10T09:00:00+00:00" },
    B = B0.put(snapshot/kitchenConfiguration/resourceAvailabilityOverrides, [O]),
    plan_schedule(B, R),
    assertion(R.diagnostics.feasible == true),
    assertion(same_json(R.diagnostics.warnings,
                        [_{ code: unavailable, resourceId: 'emp-2' }])),
    assertion(forall(member(A, R.activities), assembly_employee(A, 'emp-1'))).

% AI08 (#559): a period without end is a warning with endOffset null, and the result is JSON.
test(busy_periods_are_reported_as_warnings_and_respected) :-
    body(B0),
    O = _{ id: "o1", resourceId: "emp-2", available: false, reason: "t",
           effectiveAt: "2026-12-10T10:01:00+00:00" },
    B = B0.put(snapshot/kitchenConfiguration/resourceAvailabilityOverrides, [O]),
    plan_schedule(B, R),
    assertion(R.diagnostics.feasible == true),
    assertion(same_json(R.diagnostics.warnings,
                        [_{ code: unavailable_during, resourceId: 'emp-2',
                            periods: [_{ startOffset: 60, endOffset: null }] }])),
    assertion(\+ ( member(A, R.activities), assembly_employee(A, 'emp-2'),
                   assembly_end(A, End), End > 60 )),
    with_output_to(string(Json), json_write_dict(current_output, R, [width(0)])),
    assertion(\+ sub_string(Json, _, _, _, "Inf")).

:- end_tests(diagnostics).

% ---------------------------------------------------------------------------------------------
% AI08 (#560): results with fixed work (contract 1.1)
% ---------------------------------------------------------------------------------------------

later_body(B) :- body(B0), B = B0.put(request/planOrigin, "2026-12-10T10:02:00+00:00").

at(Clock, Text) :- format(string(Text), "2026-12-10T~w+00:00", [Clock]).

execution(Id, Status, Execution, B0, B) :-
    Pizzas0 = B0.snapshot.queue.pizzas,
    findall(P, ( member(P0, Pizzas0),
                 (   get_dict(id, P0, Id)
                 ->  P = P0.put(status, Status).put(execution, Execution)
                 ;   P = P0 ) ),
            Pizzas),
    B = B0.put(snapshot/queue/pizzas, Pizzas).

activity_of(R, Id, A) :- member(A, R.activities), get_dict(pizzaId, A, Id0), atom_string(Id0, S),
    atom_string(Id, S), !.

states_of(A, AS-CS) :- AS = A.assembly.state, CS = A.cooking.state.

% ord-0001-0-0 is cooking on oven-1/1 until 50; ord-0001-1-0 is being assembled by emp-2 until 33.
with_started_work(B) :-
    later_body(B0),
    at("09:59:30", S1), at("10:00:25", E1), at("10:01:30", C1), at("10:01:30", S2),
    execution("ord-0001-0-0", "IN_PROGRESS",
              _{ assembly: _{ employeeId: "emp-1", startedAt: S1, endedAt: E1 },
                 cooking: _{ ovenId: "oven-1", slot: 1, startedAt: C1, endedAt: null } }, B0, B1),
    execution("ord-0001-1-0", "IN_PROGRESS",
              _{ assembly: _{ employeeId: "emp-2", startedAt: S2, endedAt: null }, cooking: null },
              B1, B).

:- begin_tests(fixed_work_results).

test(fixed_work_comes_first_with_its_states) :-
    with_started_work(B), plan_schedule(B, R),
    assertion(R.contractVersion == "1.1"),
    assertion(R.diagnostics.feasible == true),
    assertion(R.dispatchSequence = ['ord-0001-0-0'|_]),
    assertion(length(R.activities, 3)),
    activity_of(R, 'ord-0001-0-0', A0), states_of(A0, S0),
    assertion(S0 == completed-in_progress),
    assertion(A0.cooking.startOffset-A0.cooking.endOffset == -30-50),
    activity_of(R, 'ord-0001-1-0', A1), states_of(A1, S1),
    assertion(S1 == in_progress-planned),
    assertion(A1.assembly.startOffset-A1.assembly.endOffset == -30-33),
    assertion(A1.cooking.startOffset >= 33),
    activity_of(R, 'ord-0002-0-0', A2), states_of(A2, S2),
    assertion(S2 == planned-planned).

test(planned_work_never_overlaps_fixed_work) :-
    with_started_work(B), plan_schedule(B, R),
    activity_of(R, 'ord-0002-0-0', A2),
    assertion(\+ ( A2.assembly.employeeId == 'emp-2', A2.assembly.startOffset < 33 )),
    assertion(\+ ( A2.cooking.ovenId == 'oven-1', A2.cooking.slot == 1,
                   A2.cooking.startOffset < 50 )).

test(two_started_pizzas_of_one_employee_do_not_stop_the_planning) :-
    later_body(B0), at("10:01:00", S1), at("10:01:20", S2),
    execution("ord-0001-0-0", "IN_PROGRESS",
              _{ assembly: _{ employeeId: "emp-1", startedAt: S1, endedAt: null }, cooking: null },
              B0, B1),
    execution("ord-0001-1-0", "IN_PROGRESS",
              _{ assembly: _{ employeeId: "emp-1", startedAt: S2, endedAt: null }, cooking: null },
              B1, B),
    plan_schedule(B, R),
    activity_of(R, 'ord-0001-0-0', A1), activity_of(R, 'ord-0001-1-0', A2),
    assertion(A1.assembly.employeeId == 'emp-1'),
    assertion(A2.assembly.employeeId == 'emp-1'),
    assertion(A2.assembly.startOffset < A1.assembly.endOffset).

% BCK17: the back end sends the real end of the assembly and the real cooking.
test(consecutive_cookings_in_one_slot_do_not_stop_the_planning) :-
    later_body(B0),
    at("09:59:30", S1), at("10:00:25", E1), at("10:00:30", C1), at("10:01:40.300", D1),
    at("10:00:30", S2), at("10:01:20", E2), at("10:01:40.500", C2),             % 200 ms later
    execution("ord-0001-0-0", "IN_PROGRESS",
              _{ assembly: _{ employeeId: "emp-1", startedAt: S1, endedAt: E1 },
                 cooking: _{ ovenId: "oven-1", slot: 1, startedAt: C1, endedAt: D1 } }, B0, B1),
    execution("ord-0001-1-0", "IN_PROGRESS",
              _{ assembly: _{ employeeId: "emp-2", startedAt: S2, endedAt: E2 },
                 cooking: _{ ovenId: "oven-1", slot: 1, startedAt: C2, endedAt: null } }, B1, B),
    forall(member(Name, ["baseline", "exhaustive", "constructive", "insertion-local-search", "best-of-both"]),
           ( with_algorithm(Name, _{}, B, BA), plan_schedule(BA, R),
             assertion(R.diagnostics.feasible == true),
             activity_of(R, 'ord-0001-0-0', A0), states_of(A0, States),
             assertion(States == completed-completed),          % IN_PROGRESS, but nothing to plan
             assertion(A0.cooking.startOffset-A0.cooking.endOffset == -90-(-19)) )).

test(employee_is_free_when_the_real_assembly_ended) :-
    later_body(B0),
    at("10:01:30", S), at("10:01:50", E),                       % planned to end at 10:02:25
    forall(member(Id-Employee, ["ord-0001-0-0"-"emp-1", "ord-0001-0-0"-"emp-2"]),
           ( execution(Id, "IN_PROGRESS",
                       _{ assembly: _{ employeeId: Employee, startedAt: S, endedAt: E },
                          cooking: null }, B0, B),
             plan_schedule(B, R),
             activity_of(R, 'ord-0001-1-0', A1), activity_of(R, 'ord-0002-0-0', A2),
             assertion(A1.assembly.startOffset-A2.assembly.startOffset == 0-0) )).

test(waiting_counts_from_the_original_confirmation) :-
    with_started_work(B), plan_schedule(B, R),
    member(T, R.tables), T.groupId == 'grp-t01', !,
    assertion(T.confirmedOffset == -120),
    assertion(T.waitingSeconds =:= T.lastReadyOffset + 120).

test(overrun_is_a_warning_of_the_result) :-
    later_body(B0), at("10:00:30", S),
    execution("ord-0001-0-0", "IN_PROGRESS",
              _{ assembly: _{ employeeId: "emp-1", startedAt: S, endedAt: null }, cooking: null },
              B0, B),
    plan_schedule(B, R),
    assertion(same_json(R.diagnostics.warnings,
                        [_{ code: activity_overrun, pizzaId: 'ord-0001-0-0', activity: assembly,
                            overrunSeconds: 35 }])).

test(only_fixed_work_still_gives_a_plan) :-
    later_body(B0),
    [_, G2] = B0.snapshot.queue.groups,
    B1 = B0.put(snapshot/queue/groups, [G2]),
    [_, _, P2] = B0.snapshot.queue.pizzas,
    B2 = B1.put(snapshot/queue/pizzas, [P2]),
    at("10:00:00", S), at("10:00:41", E), at("10:01:00", C),
    execution("ord-0002-0-0", "IN_PROGRESS",
              _{ assembly: _{ employeeId: "emp-1", startedAt: S, endedAt: E },
                 cooking: _{ ovenId: "oven-2", slot: 1, startedAt: C, endedAt: null } }, B2, B),
    forall(member(Name, ["baseline", "exhaustive", "constructive", "insertion-local-search", "best-of-both"]),
           ( with_algorithm(Name, _{}, B, BA), plan_schedule(BA, R),
             assertion(R.dispatchSequence == ['ord-0002-0-0']),
             assertion(R.objective.totalWaitingSeconds == 110),     % ends at 0, confirmed -110
             assertion(R.objective.totalReadinessGapSeconds == 0) )).

% WEB11 with AI08: started work keeps its real release offset (may be negative, like the
% confirmation); work still to be planned is never released before the origin.
test(release_offsets_of_started_and_planned_work) :-
    with_started_work(B), plan_schedule(B, R),
    maplist(release_and_start, R.activities, Got),
    assertion(memberchk('ord-0001-0-0'-(-120-(-150)), Got)),
    assertion(memberchk('ord-0001-1-0'-(-120-(-30)), Got)),
    memberchk('ord-0002-0-0'-(Planned-Start), Got),
    assertion(Planned == 0), assertion(Start >= 0).

test(result_with_fixed_work_is_json) :-
    with_started_work(B), plan_schedule(B, R),
    with_output_to(string(Json), json_write_dict(current_output, R, [width(0)])),
    assertion(sub_string(Json, _, _, _, "\"state\":\"in_progress\"")).

:- end_tests(fixed_work_results).

:- begin_tests(heuristic_selector).

heuristic_plan(Name, Params, Plan) :-
    body(B0), with_algorithm(Name, Params, B0, B), plan_schedule(B, Plan).

test(constructive_by_name) :-
    heuristic_plan("constructive", _{}, R),
    assertion(R.algorithm.name == "constructive"),
    ( dict_pairs(R.algorithm.parameters, _, Given), assertion(Given == []) ),
    assertion(R.algorithm.search.evaluated == 1),
    assertion(R.dispatchSequence = ['ord-0002-0-0'|_]).

test(insertion_by_name_with_the_default_budget) :-
    heuristic_plan("insertion-local-search", _{}, R),
    P = R.algorithm.parameters,
    assertion(P.maxEvaluations-P.timeLimitSeconds == 20000-10),
    assertion(R.algorithm.search.status == local_optimum),
    heuristic_plan("exhaustive", _{}, Best),
    assertion(R.objective =@= Best.objective).

test(the_budget_reaches_the_search) :-
    heuristic_plan("insertion-local-search", _{ maxEvaluations: 1 }, R),
    assertion(R.algorithm.search.status == budget_exhausted),
    assertion(R.algorithm.search.evaluated == 1),
    [W] = R.diagnostics.warnings,
    assertion(W.code-W.evaluated == search_budget_exhausted-1),
    heuristic_plan("baseline", _{}, Baseline),
    assertion(R.dispatchSequence == Baseline.dispatchSequence).

test(best_of_both_records_which_method_won) :-
    heuristic_plan("best-of-both", _{ maxEvaluations: 500 }, R),
    P = R.algorithm.parameters, S = R.algorithm.search,
    assertion(P.maxEvaluations-P.timeLimitSeconds == 500-10),
    member(W, S.candidates), W.name == S.winner, !,
    assertion(W.totalWaitingSeconds == R.objective.totalWaitingSeconds),
    assertion(W.totalReadinessGapSeconds == R.objective.totalReadinessGapSeconds),
    forall(member(Name, ["constructive", "insertion-local-search"]),
           ( heuristic_plan(Name, _{}, One), member(C, S.candidates), atom_string(C.name, Name),
             assertion(C.totalWaitingSeconds == One.objective.totalWaitingSeconds),
             assertion(R.objective.totalWaitingSeconds =< One.objective.totalWaitingSeconds) )).

test(every_algorithm_reports_its_runtime) :-
    forall(member(Name, ["baseline", "exhaustive", "constructive", "insertion-local-search", "best-of-both"]),
           ( heuristic_plan(Name, _{}, R), Ms = R.algorithm.runtimeMs,
             assertion(( integer(Ms), Ms >= 0, Ms < 10000 )) )).

:- end_tests(heuristic_selector).

% ---------------------------------------------------------------------------------------------
% AI08 (#561): replanning protects the orders of the previous plan (D11)
% ---------------------------------------------------------------------------------------------

:- use_module('../schedule_api').

with_replan(Reason, PreviousSequence, B0, B) :-
    B = B0.put(request/replan,
               _{ reason: Reason,
                  previousPlan: _{ planId: "plan-0007", planOrigin: "2026-12-10T10:00:00+00:00",
                                   dispatchSequence: PreviousSequence, activities: [] } }).

unavailable(Resource, B0, B) :-
    O = _{ id: "o1", resourceId: Resource, available: false, reason: "t",
           effectiveAt: "2026-12-10T09:00:00+00:00" },
    B = B0.put(snapshot/kitchenConfiguration/resourceAvailabilityOverrides, [O]).

last_ready(R, Group, Last) :-
    member(T, R.tables), atom_string(T.groupId, S), atom_string(Group, S), !, Last = T.lastReadyOffset.

exhaustive_body(B) :- body(B0), with_algorithm("exhaustive", _{}, B0, B).

:- begin_tests(replan_protection).

% Without protection the best plan makes grp-t01 ready at 186 (it lets grp-t02 go first);
% grp-t01 was accepted in the previous plan, whose order gives 153: that is its deadline.
test(new_orders_never_delay_an_accepted_order) :-
    exhaustive_body(B0), plan_schedule(B0, Free),
    last_ready(Free, 'grp-t01', FreeLast), assertion(FreeLast == 186),
    with_replan("NEW_WORK", ["ord-0001-0-0", "ord-0001-1-0"], B0, B),
    plan_schedule(B, R),
    last_ready(R, 'grp-t01', Last), assertion(Last == 153),
    assertion(R.objective.totalWaitingSeconds-R.objective.totalReadinessGapSeconds == 299-18),
    assertion(R.algorithm.search.rejectedByProtection == 4),
    assertion(R.algorithm.search.evaluated == 6),
    assertion(sub_string(R.algorithm.restriction, _, _, _, "delay an accepted order")).

test(delays_caused_by_a_disruption_are_allowed) :-
    exhaustive_body(B0), unavailable("emp-2", B0, B1),
    with_replan("RESOURCE_AVAILABILITY", ["ord-0001-0-0", "ord-0001-1-0"], B1, B),
    plan_schedule(B, R),
    assertion(R.diagnostics.feasible == true),
    last_ready(R, 'grp-t01', Last), assertion(Last == 198).

test(baseline_starts_from_the_previous_plan_order) :-
    body(B0), with_replan("NEW_WORK", ["ord-0002-0-0"], B0, B),
    plan_schedule(B, R),
    assertion(R.dispatchSequence == ['ord-0002-0-0', 'ord-0001-0-0', 'ord-0001-1-0']),
    assertion(sub_string(R.algorithm.restriction, _, _, _, "previous plan order")).

test(protection_holds_for_every_algorithm_and_previous_order) :-
    forall(( member(Name, ["baseline", "exhaustive", "constructive", "insertion-local-search", "best-of-both"]),
             member(Prev, [["ord-0001-0-0", "ord-0001-1-0"], ["ord-0001-1-0", "ord-0001-0-0"],
                           ["ord-0002-0-0"], ["ord-0002-0-0", "ord-0001-0-0"]]),
             member(Off, [none, "emp-2", "oven-2"]) ),
           ( body(B0), with_algorithm(Name, _{}, B0, B1),
             ( Off == none -> B2 = B1 ; unavailable(Off, B1, B2) ),
             with_replan("NEW_WORK", Prev, B2, B),
             plan_schedule(B, R),
             assertion(R.diagnostics.feasible == true) )).

test(pizzas_no_longer_in_the_snapshot_are_ignored) :-
    body(B0), with_replan("MANUAL", ["ord-9999-0-0"], B0, B),
    plan_schedule(B, R),
    assertion(R.dispatchSequence == ['ord-0001-0-0', 'ord-0001-1-0', 'ord-0002-0-0']),
    assertion(R.algorithm.restriction == "decoder best-fit, sequence = acceptanceSeq").

test(no_replan_means_no_protection) :-
    exhaustive_body(B), plan_schedule(B, R),
    assertion(\+ get_dict(rejectedByProtection, R.algorithm.search, _)).

test(invalid_replan_is_reported_together) :-
    body(B0),
    B = B0.put(request/replan, _{ reason: "BECAUSE",
                                  previousPlan: _{ planOrigin: "2026-12-10T10:00:00",
                                                   dispatchSequence: "x" } }),
    caught(B, invalid_replan(Ps)),
    assertion(Ps == [ invalid_field(reason), missing_field('previousPlan.planId'),
                      invalid_field('previousPlan.planOrigin'),
                      invalid_field('previousPlan.dispatchSequence'),
                      invalid_field('previousPlan.activities') ]),
    schedule_response(B, Status, Json),
    assertion(Status == 422),
    assertion(Json.error.details.kind == "replan").

:- end_tests(replan_protection).

% ---------------------------------------------------------------------------------------------
% AI08 (#561): comparison with the previous plan and the new table fields (contract 1.1)
% ---------------------------------------------------------------------------------------------
% The previous plan is the shared example result (origin 10:00:00, totals 299 / 18).

previous_example(Origin, Reason, B0, B) :-
    fixture(Doc),
    B = B0.put(request/replan,
               _{ reason: Reason,
                  previousPlan: _{ planId: "plan-0007", planOrigin: Origin,
                                   dispatchSequence: Doc.result.dispatchSequence,
                                   activities: Doc.result.activities } }).

table_of(R, G, T) :- member(T, R.tables), atom_string(T.groupId, S), atom_string(G, S), !.

changed(C, P, Changes) :-
    member(A, C.affectedPizzas), atom_string(A.pizzaId, S), atom_string(P, S), !,
    Changes = A.changes.

:- begin_tests(replan_comparison).

test(same_plan_compares_equal) :-
    body(B0), previous_example("2026-12-10T10:00:00+00:00", "MANUAL", B0, B),
    plan_schedule(B, R), C = R.comparison,
    assertion(C.previousPlanId == "plan-0007"),
    assertion(C.reason == "MANUAL"),
    assertion(C.sameGroups == ['grp-t01', 'grp-t02']),
    assertion(C.addedGroups-C.removedGroups == []-[]),
    assertion(C.addedPizzas-C.removedPizzas == []-[]),
    assertion(same_json(C.previous, _{ totalWaitingSeconds: 299, totalReadinessGapSeconds: 18 })),
    assertion(same_json(C.revised, C.previous)),
    assertion(C.affectedPizzas == []),
    assertion(C.delayedGroups == []),
    assertion(C.previousPlanStillFeasible == true).

test(unavailable_employee_shows_the_old_and_new_allocation) :-
    body(B0), unavailable("emp-2", B0, B1),
    previous_example("2026-12-10T10:00:00+00:00", "RESOURCE_AVAILABILITY", B1, B),
    plan_schedule(B, R), C = R.comparison,
    assertion(C.previousPlanStillFeasible == false),
    assertion(member("unknown_employee('ord-0001-1-0','emp-2')", C.previousPlanProblems)),
    changed(C, 'ord-0001-1-0', Changes), assertion(memberchk(employee, Changes)),
    assertion(C.revised.totalWaitingSeconds == R.objective.totalWaitingSeconds),
    assertion(C.revised.totalWaitingSeconds > C.previous.totalWaitingSeconds),
    assertion(C.delayedGroups \== []),
    forall(member(T, C.tables),
           assertion(T.deltaSeconds =:= T.revisedLastReadyOffset - T.previousLastReadyOffset)).

test(previous_offsets_move_to_the_new_origin) :-
    body(B0), B1 = B0.put(request/planOrigin, "2026-12-10T10:00:30+00:00"),
    previous_example("2026-12-10T10:00:00+00:00", "MANUAL", B1, B),
    plan_schedule(B, R),
    member(T, R.comparison.tables), T.groupId == 'grp-t01', !,
    assertion(T.previousLastReadyOffset == 123),                % 153 - 30
    assertion(T.previousWaitingSeconds == 153).                 % from the confirmation (-30)

test(new_and_removed_work_is_listed) :-
    fixture(Doc), body(B0),
    [A1, A2, _] = Doc.result.activities,                        % only grp-t01 was planned
    B1 = B0.put(request/replan,
                _{ reason: "NEW_WORK",
                   previousPlan: _{ planId: "plan-0006", planOrigin: "2026-12-10T10:00:00+00:00",
                                    dispatchSequence: ["ord-0001-0-0", "ord-0001-1-0", "ord-9999-0-0"],
                                    activities: [A1, A2] } }),
    plan_schedule(B1, R), C = R.comparison,
    assertion(C.sameGroups == ['grp-t01']),
    assertion(C.addedGroups == ['grp-t02']),
    assertion(C.addedPizzas == ['ord-0002-0-0']),
    assertion(C.removedPizzas == ['ord-9999-0-0']),
    assertion(same_json(C.previous, _{ totalWaitingSeconds: 153, totalReadinessGapSeconds: 18 })).

test(protected_groups_show_their_deadline) :-
    exhaustive_body(B0), with_replan("NEW_WORK", ["ord-0001-0-0", "ord-0001-1-0"], B0, B),
    plan_schedule(B, R),
    table_of(R, 'grp-t01', T1), assertion(T1.protectedDeadlineOffset == 153),
    table_of(R, 'grp-t02', T2), assertion(T2.protectedDeadlineOffset == null).

test(completed_pizzas_are_counted_per_table) :-
    later_body(B0),
    at("09:59:30", S1), at("10:00:25", E1), at("10:00:25", C1), at("10:01:45", F1),
    execution("ord-0001-0-0", "COMPLETED",
              _{ assembly: _{ employeeId: "emp-1", startedAt: S1, endedAt: E1 },
                 cooking: _{ ovenId: "oven-1", slot: 1, startedAt: C1, endedAt: F1 } }, B0, B),
    plan_schedule(B, R),
    table_of(R, 'grp-t01', T1), assertion(T1.completedPizzas == 1),
    table_of(R, 'grp-t02', T2), assertion(T2.completedPizzas == 0).

test(no_comparison_without_a_previous_plan) :-
    body(B), plan_schedule(B, R),
    assertion(\+ get_dict(comparison, R, _)).

test(malformed_previous_activity_is_rejected) :-
    body(B0),
    B = B0.put(request/replan,
               _{ reason: "MANUAL",
                  previousPlan: _{ planId: "p", planOrigin: "2026-12-10T10:00:00+00:00",
                                   dispatchSequence: [], activities: [_{ pizzaId: "x" }] } }),
    caught(B, invalid_replan(Ps)),
    assertion(Ps == [invalid_field('previousPlan.activities')]).

test(result_with_comparison_is_json) :-
    body(B0), unavailable("emp-2", B0, B1),
    previous_example("2026-12-10T10:00:00+00:00", "RESOURCE_AVAILABILITY", B1, B),
    plan_schedule(B, R),
    with_output_to(string(Json), json_write_dict(current_output, R, [width(0)])),
    assertion(sub_string(Json, _, _, _, "\"previousPlanStillFeasible\":false")).

:- end_tests(replan_comparison).

% ---------------------------------------------------------------------------------------------
% AI08 (#561): blocked work gives an infeasible plan, never an invented resource or time
% ---------------------------------------------------------------------------------------------

% oven-2 is off since 09:00 and oven-1 stops for ever at 10:02:20 (offset 140).
ovens_stop(B0, B) :-
    O1 = _{ id: "o1", resourceId: "oven-1", available: false, reason: "t",
            effectiveAt: "2026-12-10T10:02:20+00:00" },
    O2 = _{ id: "o2", resourceId: "oven-2", available: false, reason: "t",
            effectiveAt: "2026-12-10T09:00:00+00:00" },
    B = B0.put(snapshot/kitchenConfiguration/resourceAvailabilityOverrides, [O1, O2]).

blocked_ids(R, Ids) :- findall(P, ( member(X, R.diagnostics.blocked), P = X.pizzaId ), Ids).

activity_ids(R, Ids) :- findall(P, ( member(A, R.activities), P = A.pizzaId ), Ids).

:- begin_tests(blocked_work_results).

test(work_after_the_ovens_stop_is_blocked) :-
    body(B0), ovens_stop(B0, B),
    plan_schedule(B, R),
    assertion(R.diagnostics.feasible == false),
    assertion(same_json(R.diagnostics.blocked,
                        [ _{ pizzaId: 'ord-0001-1-0', groupId: 'grp-t01', activity: cooking,
                             reason: no_oven_available },
                          _{ pizzaId: 'ord-0002-0-0', groupId: 'grp-t02', activity: cooking,
                             reason: no_oven_available } ])),
    activity_ids(R, Planned), assertion(Planned == ['ord-0001-0-0']),
    assertion(R.dispatchSequence == ['ord-0001-0-0']),
    assertion(R.objective.totalWaitingSeconds == null),
    forall(member(T, R.tables),
           ( assertion(T.blocked == true), assertion(T.lastReadyOffset == null) )).

test(exhaustive_blocks_as_little_work_as_possible) :-
    body(B0), ovens_stop(B0, B1), with_algorithm("exhaustive", _{}, B1, B),
    plan_schedule(B, R),
    blocked_ids(R, Blocked), assertion(Blocked == ['ord-0001-1-0']),
    member(T, R.tables), T.groupId == 'grp-t02', !,
    assertion(\+ get_dict(blocked, T, _)),
    assertion(T.lastReadyOffset == 111).                       % released at 10, 41 + 60 s

test(every_pizza_is_planned_or_blocked_exactly_once) :-
    forall(member(Name, ["baseline", "exhaustive", "constructive", "insertion-local-search", "best-of-both"]),
           ( body(B0), ovens_stop(B0, B1), with_algorithm(Name, _{}, B1, B),
             plan_schedule(B, R),
             activity_ids(R, Planned), blocked_ids(R, Blocked),
             append(Planned, Blocked, All0), msort(All0, All),
             assertion(All == ['ord-0001-0-0', 'ord-0001-1-0', 'ord-0002-0-0']) )).

test(no_employee_available_blocks_every_assembly) :-
    body(B0),
    O1 = _{ id: "o1", resourceId: "emp-1", available: false, reason: "t",
            effectiveAt: "2026-12-10T09:00:00+00:00" },
    O2 = _{ id: "o2", resourceId: "emp-2", available: false, reason: "t",
            effectiveAt: "2026-12-10T09:00:00+00:00" },
    B = B0.put(snapshot/kitchenConfiguration/resourceAvailabilityOverrides, [O1, O2]),
    plan_schedule(B, R),
    assertion(R.activities == []),
    assertion(R.objective.planFinishSeconds == null),
    forall(member(X, R.diagnostics.blocked),
           ( assertion(X.activity == assembly), assertion(X.reason == no_employee_available) )),
    blocked_ids(R, Ids), length(Ids, 3).

test(replan_with_blocked_work_compares_what_it_can) :-
    body(B0), ovens_stop(B0, B1),
    previous_example("2026-12-10T10:00:00+00:00", "RESOURCE_AVAILABILITY", B1, B),
    plan_schedule(B, R), C = R.comparison,
    assertion(C.removedPizzas == []),
    assertion(C.previous.totalWaitingSeconds == 299),
    assertion(C.revised.totalWaitingSeconds == null),
    member(T, C.tables), T.groupId == 'grp-t01', !,
    assertion(T.previousLastReadyOffset == 153),
    assertion(T.revisedLastReadyOffset == null),
    assertion(T.deltaSeconds == null).

test(blocked_result_is_json) :-
    body(B0), ovens_stop(B0, B), plan_schedule(B, R),
    with_output_to(string(Json), json_write_dict(current_output, R, [width(0)])),
    assertion(\+ sub_string(Json, _, _, _, "Inf")).

:- end_tests(blocked_work_results).
