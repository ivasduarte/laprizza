:- use_module(library(plunit)).
:- use_module(library(http/json)).
:- use_module('../schedule_plan').
:- use_module('../schedule_model').

fixture(Doc) :-
    setup_call_cleanup(open('fixtures/schedule-example.json', read, In, [encoding(utf8)]),
                       json_read_dict(In, Doc), close(In)).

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

same_json(A, B) :- norm(A, NA), norm(B, NB), NA == NB.

table_values(T, W-G) :- W = T.waitingSeconds, G = T.readinessGapSeconds.

assembly_employee(A, E) :- E = A.assembly.employeeId.

caught(Body, Error) :-
    catch(( plan_schedule(Body, _), Error = none ), schedule_error(Error), true).

:- begin_tests(baseline).

test(matches_the_hand_calculated_result_of_the_shared_example) :-
    fixture(Doc), body(B), plan_schedule(B, Result),
    assertion(same_json(Result, Doc.result)).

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

test(table_metrics_are_per_order_group) :-
    body(B), plan_schedule(B, R),
    assertion(maplist(table_values, R.tables, [153-18, 146-0])).

test(the_result_changes_nothing_in_the_request) :-
    body(B), with_output_to(string(Before), json_write_dict(current_output, B, [width(0)])),
    plan_schedule(B, _),
    with_output_to(string(After), json_write_dict(current_output, B, [width(0)])),
    assertion(Before == After).

:- end_tests(baseline).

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
    assertion(Ps == [unknown_algorithm("simulated-annealing", [baseline, exhaustive])]).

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
           effectiveAt: "2026-12-10T10:05:00+00:00" },
    B = B0.put(snapshot/kitchenConfiguration/resourceAvailabilityOverrides, [O]),
    plan_schedule(B, R),
    assertion(R.diagnostics.feasible == true),
    assertion(same_json(R.diagnostics.warnings,
                        [_{ code: future_change_not_supported, resourceId: 'emp-2' }])),
    assertion(forall(member(A, R.activities), assembly_employee(A, 'emp-1'))).

:- end_tests(diagnostics).
