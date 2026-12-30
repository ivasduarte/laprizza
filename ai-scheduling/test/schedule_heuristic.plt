% Automated tests for the common interface of the heuristics (schedule_heuristic.pl, AI12.1).
% The heuristics used here only exist to test the interface; the real ones are AI12.2 and AI12.3.
% How to run:  swipl -q -g run_tests -t halt test/schedule_heuristic.plt  or ./run-tests.sh

:- use_module(library(plunit)).
:- use_module(schedule_example).       % before yall: its lambdas share variables (as in schedule_plan.plt)
:- use_module(library(apply)).
:- use_module(library(lists)).
:- use_module(library(yall)).
:- use_module('../schedule_model').
:- use_module('../schedule_heuristic').
:- use_module('../schedule_plan').
:- use_module('../exhaustive').
:- use_module('../benchmark/benchmark_instances').

% One employee, one oven slot (hand-checked in the evaluator tests).
small(instance([group(g1, 0), group(g2, 10)],
               [pizza(a, g1, 0, 50, 70), pizza(b, g1, 0, 40, 60), pizza(c, g2, 10, 30, 65)],
               [employee(e1, 0)], [oven(o1, 1, 0)])).

% Ovens with several slots, availability intervals and a late employee.
busy(instance([group(t1, 0), group(t2, 5), group(t3, 20)],
              [pizza(p1, t1, 0, 55, 80), pizza(p2, t1, 0, 63, 90), pizza(p3, t2, 5, 49, 65),
               pizza(p4, t2, 5, 58, 85), pizza(p5, t3, 20, 41, 60)],
              [employee(e1, 0, [60-100]), employee(e2, 30)],
              [oven(o1, 2, 0, [busy(1, 80, 150)]), oven(o2, 1, 100)])).

% Order accepted (t1) and started: p0 is in the oven, p1 is assembled.
started(instance([group(t1, -60, [fixed(p0, e1, -50, -5, o1, 1, -5, 70)]), group(t2, 0)],
                 [pizza(p1, t1, 0, assembled(e1, -5, 40), 80), pizza(p2, t2, 0, 30, 60)],
                 [employee(e1, 0)], [oven(o1, 2, 0)])).

% No employee will ever work after 60: only one of the two pizzas can be assembled.
blocked(instance([group(t1, 0), group(t2, 0)],
                 [pizza(p1, t1, 0, 50, 70), pizza(p2, t2, 0, 40, 60)],
                 [employee(e1, 0, [60-Never])], [oven(o1, 1, 0)])) :- Never is inf.

problem(Name, Problem) :- call(Name, I), heuristic_problem(I, none, Problem).

pick(Problem, Ids, Sequence) :-
    problem_pizzas(Problem, Pizzas),
    findall(P, ( member(Id, Ids), member(P, Pizzas), arg(1, P, Id) ), Sequence).

ids(Sequence, Ids) :- maplist([P, Id]>>arg(1, P, Id), Sequence, Ids).

key_of(Problem, Ids, Key) :-
    pick(Problem, Ids, S), evaluate_sequence(Problem, S, evaluation(Key, _)).

% Heuristics of the tests: call(H, Problem, Sequence, Search).
acceptance_order(Problem, Sequence, _{}) :- problem_pizzas(Problem, Sequence).
fixed_order(Ids, Problem, Sequence, _{ status: "complete" }) :- pick(Problem, Ids, Sequence).
shortest_cooking(Problem, Sequence, _{ status: "complete" }) :-
    problem_pizzas(Problem, Pizzas),
    sort_pizzas(Problem, [P, C]>>arg(5, P, C), Pizzas, Sequence).
no_answer(_, _, _) :- fail.
drops_the_first(Problem, Sequence, _{}) :- problem_pizzas(Problem, [_|Sequence]).
repeats_the_first(Problem, [P, P|Ps], _{}) :- problem_pizzas(Problem, [P, _|Ps]).
not_a_list(_, none, _{}).

:- begin_tests(heuristic_decoder).

test(same_schedule_as_the_decoder_of_ai07) :-
    forall(member(Name, [small, busy, started, blocked]),
           ( call(Name, I), problem(Name, Pr), problem_pizzas(Pr, Ps),
             forall(permutation(Ps, S),
                    ( decode_sequence(Pr, S, Got), decode(I, S, Expected),
                      assertion(Got == Expected) )) )).

test(every_sequence_gives_a_feasible_schedule) :-
    forall(member(Name, [small, busy, started]),
           ( call(Name, I), problem(Name, Pr), problem_pizzas(Pr, Ps),
             forall(permutation(Ps, S),
                    ( decode_sequence(Pr, S, Schedule), check_schedule(I, Schedule, Problems),
                      assertion(Problems == []) )) )).

test(partial_sequence_schedules_only_its_pizzas) :-
    problem(small, Pr), pick(Pr, [b], S),
    decode_sequence(Pr, S, Schedule),
    assertion(Schedule == [op(b, g1, e1, 0, 40, o1, 1, 40, 100)]).

test(invalid_instance_rejected, [throws(schedule_error(invalid_instance([no_employees])))]) :-
    heuristic_problem(instance([group(g, 0)], [pizza(p, g, 0, 5, 6)], [], [oven(o, 1, 0)]),
                      none, _).

:- end_tests(heuristic_decoder).

:- begin_tests(heuristic_evaluator).

% a 0-50 | 50-120, b 50-90 | 120-180, c 90-120 | 180-245:
% g1 waits 180 with gap 60, g2 waits 245 - 10 = 235.
test(hand_calculated_objective) :-
    problem(small, Pr), key_of(Pr, [a, b, c], Key),
    assertion(Key == 0-(0-(415-60))).

test(partial_sequence_counts_only_its_groups) :-
    problem(small, Pr), key_of(Pr, [a, b], Key),
    assertion(Key == 0-(0-(180-60))).

test(waiting_first_then_gap) :-
    assertion(better_evaluation(evaluation(0-(0-(10-99)), []), evaluation(0-(0-(11-0)), []))),
    assertion(better_evaluation(evaluation(0-(0-(10-1)), []), evaluation(0-(0-(10-2)), []))),
    assertion(\+ better_evaluation(evaluation(0-(0-(11-0)), []), evaluation(0-(0-(10-99)), []))).

test(equal_evaluations_are_not_better) :-
    E = evaluation(0-(0-(10-2)), []),
    assertion(\+ better_evaluation(E, E)).

test(protection_then_blocked_work_before_the_objective) :-
    Inf is inf,
    assertion(better_evaluation(evaluation(0-(2-(Inf-Inf)), []), evaluation(1-(0-(1-0)), []))),
    assertion(better_evaluation(evaluation(0-(1-(Inf-Inf)), []), evaluation(0-(2-(Inf-0)), []))).

test(blocked_work_is_counted) :-
    problem(blocked, Pr), key_of(Pr, [p1, p2], _-(Blocked-_)),
    assertion(Blocked == 1).

% Same minimum as the exhaustive search: heuristics and AI10 are compared with one evaluator.
test(best_evaluation_is_the_exhaustive_best) :-
    benchmark_instance(6, I), heuristic_problem(I, none, Pr), problem_pizzas(Pr, Ps),
    findall(W-G, ( permutation(Ps, S), evaluate_sequence(Pr, S, evaluation(0-(0-(W-G)), _)) ), Keys),
    length(Keys, N), assertion(N == 720),
    msort(Keys, [Best|_]),
    exhaustive_best(I, R, []),
    assertion(Best == R.best.waiting-R.best.gap).

:- end_tests(heuristic_evaluator).

:- begin_tests(heuristic_ties).

% Acceptance order z, y, x, w; x was confirmed first.
ties(Problem) :-
    heuristic_problem(instance([group(g1, 20), group(g2, 5), group(g3, 20)],
                               [pizza(z, g1, 20, 10, 60), pizza(y, g3, 20, 10, 60),
                                pizza(x, g2, 5, 10, 60), pizza(w, g1, 20, 10, 50)],
                               [employee(e1, 0)], [oven(o1, 1, 0)]), none, Problem).

test(tie_key_has_confirmation_acceptance_and_id) :-
    ties(Pr), problem_pizzas(Pr, Ps), maplist(tie_key(Pr), Ps, Keys),
    assertion(Keys == [tie(20, 1, z), tie(20, 2, y), tie(5, 3, x), tie(20, 4, w)]).

test(rule_first_then_confirmation_then_acceptance) :-
    ties(Pr), problem_pizzas(Pr, Ps),
    sort_pizzas(Pr, [P, C]>>arg(5, P, C), Ps, Sorted), ids(Sorted, Ids),
    assertion(Ids == [w, x, z, y]).

test(order_of_the_input_does_not_matter) :-
    ties(Pr), problem_pizzas(Pr, Ps),
    findall(Ids, ( permutation(Ps, S), sort_pizzas(Pr, [_, 0]>>true, S, Sorted), ids(Sorted, Ids) ),
            All),
    sort(All, Distinct),
    assertion(Distinct == [[x, z, y, w]]).

:- end_tests(heuristic_ties).

:- begin_tests(heuristic_run).

test(solution_has_sequence_schedule_and_search) :-
    problem(small, Pr),
    run_heuristic(fixed_order([c, a, b]), Pr, solution(Sequence, Schedule, Search)),
    ids(Sequence, Ids), assertion(Ids == [c, a, b]),
    decode_sequence(Pr, Sequence, Expected), assertion(Schedule == Expected),
    assertion(Search.status == "complete").

test(single_pizza) :-
    heuristic_problem(instance([group(g, 0)], [pizza(p, g, 0, 50, 70)], [employee(e, 0)],
                               [oven(o, 1, 0)]), none, Pr),
    run_heuristic(shortest_cooking, Pr, solution(_, Schedule, _)),
    assertion(Schedule == [op(p, g, e, 0, 50, o, 1, 50, 120)]).

test(nothing_left_to_sequence) :-
    heuristic_problem(instance([group(g, -90, [fixed(p, e, -80, -30, o, 1, -30, 40)])], [],
                               [employee(e, 0)], [oven(o, 1, 0)]), none, Pr),
    run_heuristic(acceptance_order, Pr, solution(Sequence, Schedule, _)),
    assertion(Sequence-Schedule == []-[]).

test(same_answer_every_time) :-
    benchmark_instance(12, I),
    findall(S, ( between(1, 5, _), heuristic_problem(I, none, Pr),
                 run_heuristic(shortest_cooking, Pr, S0), S0 = solution(Seq, Sch, _), S = Seq-Sch ),
            All),
    sort(All, Distinct), length(Distinct, N), assertion(N == 1).

test(no_answer_is_an_error, [throws(schedule_error(heuristic_failure(no_answer)))]) :-
    problem(small, Pr), run_heuristic(no_answer, Pr, _).

test(not_a_permutation_is_an_error,
     [forall(member(H, [drops_the_first, repeats_the_first, not_a_list])),
      throws(schedule_error(heuristic_failure(not_a_permutation)))]) :-
    problem(small, Pr), run_heuristic(H, Pr, _).

% g1 must be ready at 180 (a, b first); the sequence c, a, b delays it.
test(a_sequence_that_delays_an_accepted_order_is_replaced) :-
    small(I), problem(small, Free), pick(Free, [a, b, c], Stable),
    heuristic_problem(I, protection([g1-180], Stable), Pr),
    key_of(Pr, [c, a, b], Rejected-_), assertion(Rejected == 1),
    run_heuristic(fixed_order([c, a, b]), Pr, solution(Sequence, _, Search)),
    assertion(Sequence == Stable),
    assertion(Search.protectionFallback == true),
    run_heuristic(fixed_order([b, a, c]), Pr, solution(Kept, _, KeptSearch)),
    ids(Kept, KeptIds), assertion(KeptIds == [b, a, c]),
    assertion(\+ get_dict(protectionFallback, KeptSearch, _)).

:- end_tests(heuristic_run).

:- begin_tests(heuristic_plan).

algorithm(_{ name: "test-heuristic", parameters: _{ budget: 5 }, restriction: "test rule" }).

waiting_body(B) :- waiting_example(D), B = _{ request: D.request, snapshot: D.snapshot }.

% With the acceptance order, a heuristic must give the plan of the baseline, whole contract.
test(same_contract_as_the_baseline) :-
    waiting_body(B), algorithm(A),
    plan_schedule(B, Baseline),
    plan_with_heuristic(B, A, acceptance_order, Plan),
    del_dict(algorithm, Baseline, _, Rest1), del_dict(algorithm, Plan, Algorithm, Rest2),
    assertion(Rest1 =@= Rest2),
    assertion(Algorithm.name == "test-heuristic"),
    assertion(Algorithm.parameters.budget == 5),
    assertion(Algorithm.restriction == "test rule").

test(started_work_keeps_its_times) :-
    shared_example(D), B = _{ request: D.request, snapshot: D.snapshot }, algorithm(A),
    plan_with_heuristic(B, A, shortest_cooking, Plan),
    assertion(Plan.diagnostics.feasible == true),
    length(Plan.activities, N), length(D.snapshot.queue.pizzas, Expected),
    assertion(N == Expected).

% grp-t01 is ready at 153 in the previous plan; dispatching grp-t02 first would give 186.
test(replanning_protects_the_accepted_orders) :-
    waiting_body(B0), algorithm(A),
    H = fixed_order(['ord-0002-0-0', 'ord-0001-0-0', 'ord-0001-1-0']),
    plan_with_heuristic(B0, A, H, Free),
    assertion(Free.dispatchSequence == ['ord-0002-0-0', 'ord-0001-0-0', 'ord-0001-1-0']),
    B = B0.put(request/replan,
               _{ reason: "NEW_WORK",
                  previousPlan: _{ planId: "plan-0007", planOrigin: "2026-12-10T10:00:00+00:00",
                                   dispatchSequence: ["ord-0001-0-0", "ord-0001-1-0"],
                                   activities: [] } }),
    plan_with_heuristic(B, A, H, Plan),
    assertion(Plan.dispatchSequence == ['ord-0001-0-0', 'ord-0001-1-0', 'ord-0002-0-0']),
    assertion(Plan.algorithm.search.protectionFallback == true),
    assertion(sub_string(Plan.algorithm.restriction, _, _, _, "delay an accepted order")),
    assertion(get_dict(comparison, Plan, _)).

% Choosing a heuristic by name belongs to AI12.4: until then the request still rejects it.
test(no_heuristic_name_is_accepted_yet, [throws(schedule_error(invalid_algorithm(_)))]) :-
    waiting_body(B0),
    B = B0.put(request/algorithm, _{ name: "constructive", parameters: _{} }),
    plan_schedule(B, _).

:- end_tests(heuristic_plan).
