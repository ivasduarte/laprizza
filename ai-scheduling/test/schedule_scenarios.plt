% AI07.7: demonstration scenarios. The expected values are in the fixtures and were calculated by
% hand (see docs/schedule-scenarios.md). The plans are also checked by a verifier written here, on the
% JSON the API returns, so a mistake in the production checker cannot hide a mistake in the plan.
% How to run:  swipl -q -g run_tests -t halt test/schedule_scenarios.plt  or ./run-tests.sh

:- use_module(library(plunit)).
:- use_module(library(http/json)).
:- use_module(library(lists)).
:- use_module(library(apply)).
:- use_module('../schedule_plan').
:- use_module('../schedule_snapshot').
:- use_module('../schedule_model').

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

test(a_tie_in_total_waiting_is_resolved_by_the_readiness_gap) :-
    scenario('small-exhaustive', Doc),
    findall(W-G, ( member(S, Doc.expected.everySequence), W = S.waiting, G = S.gap ), Pairs),
    msort(Pairs, [W1-G1, W2-G2|_]),
    assertion(W1 == W2),                        % the two best sequences tie on total waiting (319) ...
    assertion(G1 < G2),                         % ... the smaller gap (28 < 41) is the better one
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
