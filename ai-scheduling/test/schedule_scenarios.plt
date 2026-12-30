% AI07.7: demonstration scenarios. The expected values are in the fixtures and were calculated by
% hand (see docs/flows/ai-preparation-scheduling/schedule-scenarios.md). The plans are also checked
% by a verifier written here, on the JSON the API returns, so a mistake in the production checker
% cannot hide a mistake in the plan.
% How to run:  swipl -q -g run_tests -t halt test/schedule_scenarios.plt  or ./run-tests.sh

:- use_module(library(plunit)).
:- use_module(schedule_example).
:- use_module(library(http/json)).
:- use_module(library(lists)).
:- use_module(library(apply)).
:- use_module('../schedule_plan').
:- use_module('../schedule_snapshot').
:- use_module('../schedule_model').
:- use_module('../schedule_validator').

scenario(Name, Doc) :-
    atomic_list_concat(['fixtures/scenario-', Name, '.json'], Path),
    setup_call_cleanup(open(Path, read, In, [encoding(utf8)]), json_read_dict(In, Doc), close(In)).

body(Doc, Body) :- Body = _{ request: Doc.request, snapshot: Doc.snapshot }.

with_algorithm(Name, Params, B0, B) :- B = B0.put(request/algorithm, _{ name: Name, parameters: Params }).

plan(Doc, Algorithm, Params, Result) :-
    body(Doc, B0), with_algorithm(Algorithm, Params, B0, B), plan_schedule(B, Result).

% --- the verifier: works on the result JSON only -------------------------------------------------

% interval(Kind, Resource, Start, End, Pizza)
intervals(Result, Intervals) :-
    findall(I, ( member(A, Result.activities), activity_interval(A, I) ), Intervals).

activity_interval(A, assembly(E, S, End, P)) :-
    P = A.pizzaId, E = A.assembly.employeeId, S = A.assembly.startOffset, End = A.assembly.endOffset.
activity_interval(A, cooking(O, S, End, P)) :-
    P = A.pizzaId, O = A.cooking.ovenId, S = A.cooking.startOffset, End = A.cooking.endOffset.

% a plan is valid when durations add up, cooking follows assembly, an employee does one pizza at a
% time, an oven never holds more pizzas than its slots, and nothing starts before its release.
valid_plan(Result, Capacities, Releases) :-
    forall(member(A, Result.activities), activity_consistent(A, Releases)),
    intervals(Result, Is),
    findall(E, member(assembly(E, _, _, _), Is), Es0), sort(Es0, Es),
    forall(member(E, Es),
           ( findall(S-End, member(assembly(E, S, End, _), Is), Ps), \+ overlapping(Ps) )),
    findall(O, member(cooking(O, _, _, _), Is), Os0), sort(Os0, Os),
    forall(member(O, Os),
           ( memberchk(O-Slots, Capacities),
             findall(S-End, member(cooking(O, S, End, _), Is), Ps),
             forall(member(S0-_, Ps), ( aggregate_all(count, ( member(S1-E1, Ps), S1 =< S0, S0 < E1 ), N), N =< Slots )) )).

activity_consistent(A, Releases) :-
    As = A.assembly, Cs = A.cooking,
    As.endOffset =:= As.startOffset + As.duration,
    Cs.endOffset =:= Cs.startOffset + Cs.duration,
    Cs.startOffset >= As.endOffset,
    memberchk(A.pizzaId-Rel, Releases),
    As.startOffset >= Rel.

overlapping(Intervals) :-
    member(S1-E1, Intervals), member(S2-E2, Intervals), S1-E1 \== S2-E2, S1 < E2, S2 < E1, !.

max_concurrent_cooking(Result, Max) :-
    intervals(Result, Is),
    findall(N, ( member(cooking(_, S0, _, _), Is),
                 aggregate_all(count, ( member(cooking(_, S, E, _), Is), S =< S0, S0 < E ), N) ), Ns),
    max_list(Ns, Max).

capacities(Doc, Caps) :-
    findall(Id-N, ( member(R, Doc.snapshot.kitchenConfiguration.operationalResources),
                    R.type == "OVEN", atom_string(Id, R.id), N = R.capacity ), Caps).

% independent metrics: waiting = last cooking end - confirmation, gap = last - first cooking end
independent_tables(Result, Confirmations, Tables) :-
    findall(G, member(_-G-_, Confirmations), _),
    findall(G-t(W, Gap),
            ( member(G-Conf, Confirmations),
              findall(End, ( member(A, Result.activities), A.groupId == G, End = A.cooking.endOffset ), Ends),
              max_list(Ends, Last), min_list(Ends, First),
              W is Last - Conf, Gap is Last - First ),
            Tables).

% --- scenario 1: small exhaustive case --------------------------------------------------------------

:- begin_tests(small_exhaustive_case).

test(durations_match_the_hand_calculation) :-
    scenario('small-exhaustive', Doc), plan(Doc, "baseline", _{}, R),
    forall(member(A, R.activities),
           ( atom_string(P, A.pizzaId), get_dict(P, Doc.expected.durations, [Asm, Cook]),
             assertion(A.assembly.duration == Asm), assertion(A.cooking.duration == Cook) )).

test(baseline_matches_the_hand_calculation) :-
    scenario('small-exhaustive', Doc), plan(Doc, "baseline", _{}, R), Exp = Doc.expected.baseline,
    atom_json_dict_texts(Exp.dispatchSequence, Seq), 
    assertion(R.dispatchSequence == Seq),
    assertion(R.objective.totalWaitingSeconds == Exp.totalWaitingSeconds),
    assertion(R.objective.totalReadinessGapSeconds == Exp.totalReadinessGapSeconds),
    assertion(R.objective.planFinishSeconds == Exp.planFinishSeconds),
    forall(member(T, R.tables),
           ( atom_string(G, T.groupId), ET = Exp.tables.G,
             assertion(T.waitingSeconds == ET.waiting), assertion(T.readinessGapSeconds == ET.gap) )).

test(exhaustive_finds_the_best_of_the_six_sequences) :-
    scenario('small-exhaustive', Doc), plan(Doc, "exhaustive", _{ timeLimitSeconds: 10 }, R),
    Exp = Doc.expected.exhaustive, atom_json_dict_texts(Exp.dispatchSequence, Seq),
    assertion(R.dispatchSequence == Seq),
    assertion(R.objective.totalWaitingSeconds == Exp.totalWaitingSeconds),
    assertion(R.objective.totalReadinessGapSeconds == Exp.totalReadinessGapSeconds),
    assertion(R.objective.planFinishSeconds == Exp.planFinishSeconds),
    assertion(R.algorithm.search.evaluated == Exp.evaluated),
    assertion(R.algorithm.search.theoreticalPermutations == Exp.theoreticalPermutations),
    assertion(R.algorithm.search.status == complete).

% Every sequence, as arrival order of the baseline: the six hand-calculated pairs, so the best
% pair is not just reported but seen to be the smallest of all of them.
test(all_six_sequences_match_the_hand_calculation) :-
    scenario('small-exhaustive', Doc),
    findall(Seq-(W-G),
            ( member(S, Doc.expected.everySequence),
              atom_json_dict_texts(S.sequence, Seq), baseline_for(Doc, Seq, R),
              W = R.objective.totalWaitingSeconds, G = R.objective.totalReadinessGapSeconds ),
            Got),
    findall(Seq-(W-G),
            ( member(S, Doc.expected.everySequence), atom_json_dict_texts(S.sequence, Seq),
              W = S.waiting, G = S.gap ),
            Expected),
    assertion(Got == Expected).

% Since AI12.15 the two best sequences also have the same gap (0). The tie of the waiting resolved by the
% gap is in exhaustive.plt (tie_on_waiting_is_resolved_by_gap).
test(the_first_of_two_equal_sequences_is_kept) :-
    scenario('small-exhaustive', Doc),
    findall(W-G, ( member(S, Doc.expected.everySequence), W = S.waiting, G = S.gap ), Pairs),
    Pairs = [W1-G1, W2-G2|Others],              % in enumeration order of the best ones
    assertion(W1-G1 == W2-G2),
    forall(member(Other, Others), assertion(key_better(W1-G1, Other))),
    plan(Doc, "exhaustive", _{ timeLimitSeconds: 10 }, R),
    assertion(R.objective.totalWaitingSeconds-R.objective.totalReadinessGapSeconds == W1-G1).

test(the_plans_pass_the_independent_verifier) :-
    scenario('small-exhaustive', Doc), capacities(Doc, Caps), releases(Doc, Rel),
    forall(member(Alg-Params, ["baseline"-_{}, "exhaustive"-_{ timeLimitSeconds: 10 }]),
           ( plan(Doc, Alg, Params, R), assertion(valid_plan(R, Caps, Rel)),
             confirmations(Doc, Conf), independent_tables(R, Conf, Ts),
             forall(member(T, R.tables),
                    ( atom_string(G, T.groupId), memberchk(G-t(W, Gap), Ts),
                      assertion(T.waitingSeconds == W), assertion(T.readinessGapSeconds == Gap) )) )).

test(two_separate_topping_entries_are_counted_individually) :-
    % b1: dough 2, sauce, cheese and TWO topping entries -> 55 s assembly, 80 s cooking
    scenario('small-exhaustive', Doc), plan(Doc, "baseline", _{}, R),
    member(A, R.activities), A.pizzaId == 'b1', !,
    assertion(A.assembly.duration == 55), assertion(A.cooking.duration == 80).

:- end_tests(small_exhaustive_case).

% --- scenario 2: several employees and ovens, simultaneous pizzas ---------------------------------

:- begin_tests(multi_resource_case).

test(durations_match_the_hand_calculation) :-
    scenario('multi-resource', Doc), plan(Doc, "baseline", _{}, R),
    forall(member(A, R.activities),
           ( atom_string(P, A.pizzaId), get_dict(P, Doc.expected.durations, [Asm, Cook]),
             assertion(A.assembly.duration == Asm), assertion(A.cooking.duration == Cook) )).

test(baseline_matches_the_hand_simulation_operation_by_operation) :-
    scenario('multi-resource', Doc), plan(Doc, "baseline", _{}, R), Exp = Doc.expected.baseline,
    forall(( member(E, Exp.activities), atom_string(P, E.pizzaId), member(A, R.activities), A.pizzaId == P ),
           ( E.assembly = [AS, AE], E.cooking = [CS, CE],
             assertion(same_text(A.assembly.employeeId, E.employeeId)),
             assertion(A.assembly.startOffset-A.assembly.endOffset == AS-AE),
             assertion(same_text(A.cooking.ovenId, E.ovenId)), assertion(A.cooking.slot == E.slot),
             assertion(A.cooking.startOffset-A.cooking.endOffset == CS-CE) )),
    assertion(R.objective.totalWaitingSeconds == Exp.totalWaitingSeconds),
    assertion(R.objective.totalReadinessGapSeconds == Exp.totalReadinessGapSeconds),
    assertion(R.objective.planFinishSeconds == Exp.planFinishSeconds),
    forall(member(T, R.tables),
           ( atom_string(G, T.groupId), ET = Exp.tables.G,
             assertion(T.waitingSeconds == ET.waiting), assertion(T.readinessGapSeconds == ET.gap) )).

test(pizzas_cook_at_the_same_time_in_both_ovens) :-
    scenario('multi-resource', Doc), plan(Doc, "baseline", _{}, R),
    max_concurrent_cooking(R, Max),
    assertion(Max == 3),                        % a1 (oven-1/1), a2 (oven-1/2) and b2 (oven-2/1) at t = 113
    intervals(R, Is),
    findall(E, member(assembly(E, _, _, _), Is), Es), sort(Es, Employees),
    assertion(Employees == ['emp-1', 'emp-2']),
    % and the two employees really assemble at the same time (a1 on emp-1 and b1 on emp-2 from t = 0)
    assertion(( member(assembly('emp-1', 0, _, _), Is), member(assembly('emp-2', 0, _, _), Is) )).

test(exhaustive_optimum_is_the_independently_cross_checked_one) :-
    scenario('multi-resource', Doc), plan(Doc, "exhaustive", _{ timeLimitSeconds: 30 }, R), Exp = Doc.expected.exhaustive,
    assertion(R.objective.totalWaitingSeconds == Exp.totalWaitingSeconds),
    assertion(R.objective.totalReadinessGapSeconds == Exp.totalReadinessGapSeconds),
    assertion(R.objective.planFinishSeconds == Exp.planFinishSeconds),
    findall(Seq, ( member(S, Exp.optimalSequences), atom_json_dict_texts(S, Seq) ), Optimal),
    assertion(memberchk(R.dispatchSequence, Optimal)),
    assertion(R.algorithm.search.evaluated == Exp.evaluated),
    assertion(R.algorithm.search.status == complete),
    forall(member(T, R.tables),
           ( atom_string(G, T.groupId), ET = Exp.tables.G,
             assertion(T.waitingSeconds == ET.waiting), assertion(T.readinessGapSeconds == ET.gap) )).

test(exhaustive_is_never_worse_than_the_baseline_and_here_strictly_better) :-
    scenario('multi-resource', Doc),
    plan(Doc, "baseline", _{}, B), plan(Doc, "exhaustive", _{ timeLimitSeconds: 30 }, E),
    BW = B.objective.totalWaitingSeconds, EW = E.objective.totalWaitingSeconds,
    assertion(EW < BW).                         % 467 < 562: the waiting total decides, the gap is only a tie-break

test(the_plans_pass_the_independent_verifier) :-
    scenario('multi-resource', Doc), capacities(Doc, Caps), releases(Doc, Rel), confirmations(Doc, Conf),
    forall(member(Alg-Params, ["baseline"-_{}, "exhaustive"-_{ timeLimitSeconds: 30 }]),
           ( plan(Doc, Alg, Params, R), assertion(valid_plan(R, Caps, Rel)),
             independent_tables(R, Conf, Ts),
             forall(member(T, R.tables),
                    ( atom_string(G, T.groupId), memberchk(G-t(W, Gap), Ts),
                      assertion(T.waitingSeconds == W), assertion(T.readinessGapSeconds == Gap) )) )).

test(the_single_pizza_table_has_no_gap_and_waits_from_its_own_confirmation) :-
    scenario('multi-resource', Doc), plan(Doc, "baseline", _{}, R),
    member(T, R.tables), T.groupId == 'grp-t3', !,
    assertion(T.readinessGapSeconds == 0),
    assertion(T.confirmedOffset == 30),
    assertion(T.waitingSeconds =:= T.lastReadyOffset - 30).

% Viewer acceleration changes playback only: a speed factor is not part of the planning request,
% so it cannot change the plan, the offsets or the objective values (all in seconds).
test(viewer_acceleration_does_not_change_the_plan) :-
    scenario('multi-resource', Doc), body(Doc, B0),
    B = B0.put(request/playbackSpeed, 10),
    plan_schedule(B0, Plain), plan_schedule(B, Fast),
    assertion(same_json(Plain, Fast)).

:- end_tests(multi_resource_case).

% --- the verifier must be able to fail ----------------------------------------------------------------

:- begin_tests(verifier_is_not_vacuous).

tampered(Doc, Mutate, Result) :-
    plan(Doc, "baseline", _{}, R0),
    maplist(Mutate, R0.activities, Activities),
    Result = R0.put(activities, Activities).

b1_to_emp1(A0, A) :-
    (   A0.pizzaId == b1
    ->  As = A0.assembly, put_dict(employeeId, As, 'emp-1', As1), put_dict(assembly, A0, As1, A)
    ;   A = A0 ).

everything_in_oven2(A0, A) :-
    Cs = A0.cooking, put_dict(ovenId, Cs, 'oven-2', Cs1), put_dict(cooking, A0, Cs1, A).

p1_cooks_too_early(A0, A) :-
    (   A0.pizzaId == p1
    ->  Cs = A0.cooking, put_dict(_{startOffset: 10, endOffset: 70}, Cs, Cs1), put_dict(cooking, A0, Cs1, A)
    ;   A = A0 ).

test(two_pizzas_for_one_employee_at_the_same_time_are_rejected) :-
    scenario('multi-resource', Doc), capacities(Doc, Caps), releases(Doc, Rel),
    % b1 (emp-2, 0-41) is moved to emp-1, which is assembling a1 during 0-55
    tampered(Doc, b1_to_emp1, R),
    assertion(\+ valid_plan(R, Caps, Rel)).

test(more_pizzas_than_slots_in_an_oven_are_rejected) :-
    scenario('multi-resource', Doc), capacities(Doc, Caps), releases(Doc, Rel),
    % every pizza cooks in oven-2, which has one slot
    tampered(Doc, everything_in_oven2, R),
    assertion(\+ valid_plan(R, Caps, Rel)).

test(cooking_before_assembly_ends_is_rejected) :-
    scenario('small-exhaustive', Doc), capacities(Doc, Caps), releases(Doc, Rel),
    tampered(Doc, p1_cooks_too_early, R),
    assertion(\+ valid_plan(R, Caps, Rel)).

test(the_unmodified_plan_is_accepted) :-
    scenario('multi-resource', Doc), capacities(Doc, Caps), releases(Doc, Rel),
    plan(Doc, "baseline", _{}, R),
    assertion(valid_plan(R, Caps, Rel)).

:- end_tests(verifier_is_not_vacuous).

% --- helpers -----------------------------------------------------------------------------------------

baseline_for(Doc, Seq, Result) :-
    body(Doc, B0),
    Pizzas0 = B0.snapshot.queue.pizzas,
    findall(P, ( member(P0, Pizzas0), atom_string(Id, P0.id), nth1(N, Seq, Id), put_dict(acceptanceSeq, P0, N, P) ), Pizzas),
    B = B0.put(snapshot/queue/pizzas, Pizzas),
    plan_schedule(B, Result).

% fixture strings -> the atoms the plan uses for ids
atom_json_dict_texts(Texts, Atoms) :- maplist([T, A]>>atom_string(A, T), Texts, Atoms).

confirmations(Doc, Confs) :-
    body(Doc, B), instance_from_request(B, instance(Groups, _, _, _), _),
    findall(G-C, member(group(G, C), Groups), Confs).

releases(Doc, Rels) :-
    body(Doc, B), instance_from_request(B, instance(_, Pizzas, _, _), _),
    findall(P-R, member(pizza(P, _, R, _, _), Pizzas), Rels).

norm(Dict, d(Pairs)) :- is_dict(Dict), !,
    dict_pairs(Dict, _, Ps), findall(K-N, ( member(K-V, Ps), norm(V, N) ), Pairs0), msort(Pairs0, Pairs).
norm(List, Ns) :- is_list(List), !, maplist(norm, List, Ns).
norm(Text, S) :- ( atom(Text) ; string(Text) ), !, text_to_string(Text, S).
norm(X, X).
same_json(A, B) :- norm(A, NA), norm(B, NB), NA == NB.
same_text(A, B) :- text_to_string(A, S), text_to_string(B, S).

% =================================================================================================
% AI08 (#562): replanning scenarios. Each case of fixtures/scenario-replanning.json changes the shared
% example (new work, an oven blocked for an interval, an employee who leaves, a simulated special
% pizza, a pizza already ready, an impossible plan). The expected values were calculated by hand;
% the plans are also checked by the verifier below, on the result JSON only.
% =================================================================================================

replanning(Case, C) :-
    scenario(replanning, Doc), get_dict(Case, Doc.cases, C).

example_doc(Doc) :- waiting_example(Doc).

% case_body(+Case, +Algorithm, -Body): the waiting orders of the shared example with the changes of the case.
case_body(Case, Algorithm, Body) :-
    replanning(Case, C), example_doc(Ex),
    B0 = _{ request: Ex.request.put(algorithm, _{ name: Algorithm, parameters: _{} }),
            snapshot: Ex.snapshot },
    (   get_dict(planOrigin, C, O) -> B1 = B0.put(request/planOrigin, O) ; B1 = B0 ),
    (   get_dict(overrides, C, Os)
    ->  B2 = B1.put(snapshot/kitchenConfiguration/resourceAvailabilityOverrides, Os) ; B2 = B1 ),
    (   get_dict(addGroups, C, Gs)
    ->  append(B2.snapshot.queue.groups, Gs, AllGs), B3 = B2.put(snapshot/queue/groups, AllGs)
    ;   B3 = B2 ),
    (   get_dict(addPizzas, C, Ps)
    ->  append(B3.snapshot.queue.pizzas, Ps, AllPs), B4 = B3.put(snapshot/queue/pizzas, AllPs)
    ;   B4 = B3 ),
    (   get_dict(executions, C, Xs)
    ->  findall(P, ( member(P0, B4.snapshot.queue.pizzas), with_execution(Xs, P0, P) ), Ps5),
        B5 = B4.put(snapshot/queue/pizzas, Ps5)
    ;   B5 = B4 ),
    (   get_dict(simulation, C, Sim)
    ->  B6 = B5.put(request/simulation, Sim).put(snapshot/meta/simulated, Sim) ; B6 = B5 ),
    (   get_dict(replan, C, Reason)
    ->  Body = B6.put(request/replan,
                      _{ reason: Reason,
                         previousPlan: _{ planId: "plan-example", planOrigin: Ex.request.planOrigin,
                                          dispatchSequence: Ex.result.dispatchSequence,
                                          activities: Ex.result.activities } })
    ;   Body = B6 ).

with_execution(Xs, P0, P) :-
    atom_string(Id, P0.id),
    (   get_dict(Id, Xs, X)
    ->  P = P0.put(status, X.status).put(execution, X.execution)
    ;   P = P0 ).

case_plan(Case, Algorithm, Result) :-
    case_body(Case, Algorithm, Body), plan_schedule(Body, Result).

% --- the replanning verifier: works on the request and on the result JSON only --------------------
% - durations add up, cooking follows assembly, nothing planned starts before 0 or its release;
% - an employee does one pizza at a time and an oven never holds more pizzas than its slots,
%   counting the fixed work (activities that are not "planned");
% - no activity runs on a resource inside one of its busy windows;
% - a protected group never finishes after its deadline;
% - the table values are recomputed from the activities.

replan_valid(Body, R, Busy) :-
    forall(member(A, R.activities), replan_activity_ok(Body, A)),
    intervals(R, Is),
    findall(E, member(assembly(E, _, _, _), Is), Es0), sort(Es0, Es),
    forall(member(E, Es),
           ( findall(S-End, member(assembly(E, S, End, _), Is), Ps), \+ overlapping(Ps) )),
    findall(O-N, ( member(Res, Body.snapshot.kitchenConfiguration.operationalResources),
                   Res.type == "OVEN", atom_string(O, Res.id), N = Res.capacity ), Caps),
    forall(member(O-Slots, Caps),
           ( findall(S-End, member(cooking(O, S, End, _), Is), Ps),
             forall(member(S0-_, Ps),
                    ( aggregate_all(count, ( member(S1-E1, Ps), S1 =< S0, S0 < E1 ), N), N =< Slots )) )),
    forall(member(W, Busy), \+ in_busy_window(Is, W)),
    forall(( member(T, R.tables), integer(T.protectedDeadlineOffset), integer(T.lastReadyOffset) ),
           T.lastReadyOffset =< T.protectedDeadlineOffset).

replan_activity_ok(Body, A) :-
    As = A.assembly, Cs = A.cooking,
    As.endOffset =:= As.startOffset + As.duration,
    Cs.endOffset =:= Cs.startOffset + Cs.duration,
    Cs.startOffset >= As.endOffset,
    (   As.state == "planned" ; As.state == planned
    ->  As.startOffset >= 0, release_offset(Body, A.pizzaId, Rel), As.startOffset >= Rel
    ;   true ),
    (   Cs.state == "planned" ; Cs.state == planned
    ->  Cs.startOffset >= 0
    ;   true ).

release_offset(Body, PizzaId, Rel) :-
    parse_time(Body.request.planOrigin, iso_8601, Origin),
    member(P, Body.snapshot.queue.pizzas), atom_string(PizzaId, P.id), !,
    parse_time(P.releaseAt, iso_8601, At),
    Rel is max(0, ceiling(At - Origin)).

in_busy_window(Is, W) :-
    atom_string(Res, W.resourceId),
    (   member(assembly(Res, S, E, _), Is) ; member(cooking(Res, S, E, _), Is) ),
    E > W.start,
    ( W.end == null -> true ; S < W.end ).

% recompute the tables from the activities and the confirmations of the request
replan_tables(Body, R, Tables) :-
    parse_time(Body.request.planOrigin, iso_8601, Origin),
    findall(G-t(W, Gap),
            ( member(Gr, Body.snapshot.queue.groups), atom_string(G, Gr.id),
              parse_time(Gr.confirmedAt, iso_8601, CAt), Conf is floor(CAt - Origin),
              findall(End, ( member(A, R.activities), A.groupId == G, End = A.cooking.endOffset ), Ends),
              Ends \== [],
              max_list(Ends, Last), min_list(Ends, First),
              W is Last - Conf, Gap is Last - First ),
            Tables).

tables_agree(Body, R) :-
    replan_tables(Body, R, Ts),
    forall(( member(T, R.tables), \+ get_dict(blocked, T, true) ),
           ( atom_string(G, T.groupId), memberchk(G-t(W, Gap), Ts),
             T.waitingSeconds == W, T.readinessGapSeconds == Gap )).

busy_windows(Case, Busy) :-
    replanning(Case, C), ( get_dict(busy, C, Busy) -> true ; Busy = [] ).

assembly_employee_of(A, E) :- E0 = A.assembly.employeeId, same_text(E0, E).

warning_code(W, Code) :- C = W.code, same_text(C, Code).

expected_activities_match(R, Expected) :-
    forall(member(E, Expected),
           ( atom_string(P, E.pizzaId), member(A, R.activities), A.pizzaId == P, !,
             E.assembly = [AS, AE], E.cooking = [CS, CE],
             assertion(same_text(A.assembly.employeeId, E.employeeId)),
             assertion(A.assembly.startOffset-A.assembly.endOffset == AS-AE),
             assertion(same_text(A.cooking.ovenId, E.ovenId)),
             assertion(A.cooking.slot == E.slot),
             assertion(A.cooking.startOffset-A.cooking.endOffset == CS-CE) )).

expected_totals_match(R, Exp) :-
    assertion(R.objective.totalWaitingSeconds == Exp.totalWaitingSeconds),
    assertion(R.objective.totalReadinessGapSeconds == Exp.totalReadinessGapSeconds),
    assertion(R.objective.planFinishSeconds == Exp.planFinishSeconds),
    forall(member(T, R.tables),
           ( atom_string(G, T.groupId), ET = Exp.tables.G,
             assertion(T.waitingSeconds == ET.waiting),
             assertion(T.readinessGapSeconds == ET.gap) )).

every_case_and_algorithm(Case, Algorithm) :-
    scenario(replanning, Doc), dict_pairs(Doc.cases, _, Pairs), member(Case-_, Pairs),
    member(Algorithm, ["baseline", "exhaustive"]).

:- begin_tests(replanning_scenarios).

% AI12.11: the validator that shares no code with the planner accepts every case and every algorithm.
test(the_independent_validator_accepts_every_case, [forall(( every_case_and_algorithm(Case, "baseline"),
        member(Algorithm, ["baseline", "exhaustive", "constructive", "insertion-local-search", "best-of-both"]) )), nondet]) :-
    case_body(Case, Algorithm, Body), plan_schedule(Body, R),
    validate_schedule(Body, R, Violations),
    assertion(Violations == []).

test(new_work_keeps_the_accepted_orders_and_goes_after_them) :-
    replanning(newWork, C), Exp = C.expected,
    case_plan(newWork, "baseline", R),
    atom_json_dict_texts(Exp.baseline.dispatchSequence, Seq),
    assertion(R.dispatchSequence == Seq),
    expected_activities_match(R, Exp.baseline.activities),
    expected_totals_match(R, Exp.baseline),
    forall(( member(T, R.tables), atom_string(G, T.groupId), get_dict(G, Exp.deadlines, D) ),
           assertion(T.protectedDeadlineOffset == D)),
    Cmp = R.comparison, EC = Exp.comparison,
    forall(member(K, [sameGroups, addedGroups, removedGroups, addedPizzas, removedPizzas,
                      delayedGroups, affectedPizzas]),
           ( get_dict(K, Cmp, V), get_dict(K, EC, EV), assertion(same_json(V, EV)) )),
    assertion(same_json(Cmp.previous, EC.previous)),
    assertion(same_json(Cmp.revised, EC.revised)),
    assertion(Cmp.previousPlanStillFeasible == EC.previousPlanStillFeasible).

test(new_work_exhaustive_never_delays_an_accepted_order) :-
    replanning(newWork, C),
    case_plan(newWork, "baseline", B), case_plan(newWork, "exhaustive", E),
    assertion(E.objective.totalWaitingSeconds =< B.objective.totalWaitingSeconds),
    forall(( member(T, E.tables), atom_string(G, T.groupId), get_dict(G, C.expected.deadlines, D) ),
           assertion(T.lastReadyOffset =< D)),
    assertion(E.algorithm.search.rejectedByProtection > 0).

test(oven_interval_moves_the_cooking_around_it) :-
    replanning(ovenInterval, C), Exp = C.expected,
    case_plan(ovenInterval, "baseline", R),
    expected_activities_match(R, Exp.baseline.activities),
    expected_totals_match(R, Exp.baseline),
    Cmp = R.comparison,
    assertion(same_json(Cmp.delayedGroups, Exp.comparison.delayedGroups)),
    forall(member(T, Cmp.tables),
           ( atom_string(G, T.groupId), assertion(T.deltaSeconds == Exp.comparison.deltas.G) )),
    forall(member(A, Cmp.affectedPizzas),
           ( atom_string(P, A.pizzaId), assertion(same_json(A.changes, Exp.comparison.changes.P)) )),
    assertion(length(Cmp.affectedPizzas, 3)),
    assertion(Cmp.previousPlanStillFeasible == false).

test(employee_who_leaves_never_gets_a_split_assembly) :-
    replanning(employeeLeaves, C), Exp = C.expected,
    case_plan(employeeLeaves, "baseline", R),
    expected_activities_match(R, Exp.baseline.activities),
    expected_totals_match(R, Exp.baseline),
    assertion(\+ ( member(A, R.activities), assembly_employee_of(A, 'emp-2') )),
    member(W, R.diagnostics.warnings), warning_code(W, unavailable_during), !,
    assertion(same_json(W, Exp.warning)),
    assertion(memberchk(Exp.previousPlanProblem, R.comparison.previousPlanProblems)).

test(special_pizza_is_a_simulation_that_joins_after_the_accepted_work) :-
    replanning(specialPizza, C), Exp = C.expected.baseline,
    case_plan(specialPizza, "baseline", R),
    assertion(R.simulation == true),
    atom_json_dict_texts(Exp.dispatchSequence, Seq), assertion(R.dispatchSequence == Seq),
    member(A, R.activities), A.pizzaId == 'special-1', !,
    S = Exp.special, S.assembly = [AS, AE], S.cooking = [CS, CE],
    assertion(A.assembly.duration-A.cooking.duration == 58-85),
    assertion(same_text(A.assembly.employeeId, S.employeeId)),
    assertion(A.assembly.startOffset-A.assembly.endOffset == AS-AE),
    assertion(A.cooking.startOffset-A.cooking.endOffset == CS-CE),
    expected_totals_match(R, Exp),
    member(T, R.tables), T.groupId == 'sim-special-1', !,
    assertion(T.deliveryMarker == null).

test(a_pizza_already_ready_fixes_the_first_readiness) :-
    replanning(firstPizzaReady, C), Exp = C.expected,
    case_plan(firstPizzaReady, "baseline", R),
    atom_json_dict_texts(Exp.baseline.dispatchSequence, Seq), assertion(R.dispatchSequence == Seq),
    expected_activities_match(R, [Exp.fixed]),
    member(F, R.activities), F.pizzaId == 'ord-0001-0-0', !,
    assertion(F.assembly.state-F.cooking.state == completed-completed),
    expected_activities_match(R, Exp.baseline.activities),
    expected_totals_match(R, Exp.baseline),
    forall(member(T, R.tables),
           ( atom_string(G, T.groupId), ET = Exp.baseline.tables.G,
             assertion(T.firstReadyOffset == ET.firstReady),
             assertion(T.completedPizzas == ET.completedPizzas) )).

test(impossible_work_is_blocked_never_invented) :-
    replanning(impossible, C), Exp = C.expected,
    forall(member(Alg-Key, ["baseline"-baseline, "exhaustive"-exhaustive]),
           ( case_plan(impossible, Alg, R), E = Exp.Key,
             assertion(R.diagnostics.feasible == false),
             findall(P, ( member(A, R.activities), P = A.pizzaId ), Planned),
             atom_json_dict_texts(E.planned, ExpPlanned), assertion(Planned == ExpPlanned),
             findall(P-Ac-Re, ( member(X, R.diagnostics.blocked),
                                P = X.pizzaId, Ac = X.activity, Re = X.reason ), Got),
             findall(P-Ac-Re, ( member(X, E.blocked), atom_string(P, X.pizzaId),
                                atom_string(Ac, X.activity), atom_string(Re, X.reason) ), Want),
             assertion(Got == Want) )),
    case_plan(impossible, "exhaustive", Ex),
    member(T, Ex.tables), T.groupId == 'grp-t02', !,
    assertion(T.waitingSeconds == Exp.exhaustive.tables.'grp-t02'.waiting).

test(every_case_passes_the_independent_verifier) :-
    forall(every_case_and_algorithm(Case, Alg),
           ( case_body(Case, Alg, Body), plan_schedule(Body, R), busy_windows(Case, Busy),
             assertion(replan_valid(Body, R, Busy)),
             assertion(tables_agree(Body, R)) )).

test(replanning_changes_nothing_in_the_input) :-
    forall(every_case_and_algorithm(Case, Alg),
           ( case_body(Case, Alg, Body),
             with_output_to(string(Before), json_write_dict(current_output, Body, [width(0)])),
             plan_schedule(Body, _),
             with_output_to(string(After), json_write_dict(current_output, Body, [width(0)])),
             assertion(Before == After) )).

:- end_tests(replanning_scenarios).

% --- the replanning verifier must be able to fail ----------------------------------------------

:- begin_tests(replanning_verifier_is_not_vacuous).

put_activity(P, Path, Value, R0, R) :-
    findall(A, ( member(A0, R0.activities),
                 ( A0.pizzaId == P -> A = A0.put(Path, Value) ; A = A0 ) ), As),
    R = R0.put(activities, As).

test(cooking_inside_a_busy_window_is_rejected) :-
    case_body(ovenInterval, "baseline", Body), plan_schedule(Body, R0), busy_windows(ovenInterval, Busy),
    % ord-0002-0-0 cooks on oven-1 from 150; moved to 100-160 it would be inside 60-150
    put_activity('ord-0002-0-0', cooking/startOffset, 100, R0, R1),
    put_activity('ord-0002-0-0', cooking/endOffset, 160, R1, R),
    assertion(\+ replan_valid(Body, R, Busy)).

test(planned_work_over_fixed_work_is_rejected) :-
    case_body(firstPizzaReady, "baseline", Body), plan_schedule(Body, R0),
    % ord-0001-1-0 on emp-1 at -100 would overlap the real assembly of ord-0001-0-0 (-150..-95)
    put_activity('ord-0001-1-0', assembly/startOffset, -100, R0, R1),
    put_activity('ord-0001-1-0', assembly/endOffset, -37, R1, R),
    assertion(\+ replan_valid(Body, R, [])).

test(a_broken_deadline_is_rejected) :-
    case_body(newWork, "baseline", Body), plan_schedule(Body, R0),
    findall(T, ( member(T0, R0.tables),
                 ( T0.groupId == 'grp-t01' -> T = T0.put(lastReadyOffset, 200) ; T = T0 ) ), Ts),
    R = R0.put(tables, Ts),
    assertion(\+ replan_valid(Body, R, [])).

test(the_unmodified_plans_are_accepted) :-
    forall(member(Case, [newWork, ovenInterval, firstPizzaReady]),
           ( case_body(Case, "baseline", Body), plan_schedule(Body, R), busy_windows(Case, Busy),
             assertion(replan_valid(Body, R, Busy)) )).

:- end_tests(replanning_verifier_is_not_vacuous).
