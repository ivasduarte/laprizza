% Automated tests for exhaustive oven sequencing (exhaustive.pl, AI10).
% How to run:  swipl -q -g run_tests -t halt test/exhaustive.plt  or ./run-tests.sh

:- use_module(library(plunit)).
:- use_module(library(lists)).
:- use_module(library(apply)).
:- use_module('../schedule_model').
:- use_module('../exhaustive').
:- use_module('../readiness_gap').

% Instance where the minimum total waiting (sum over tables) is reached by sequences with
% different readiness gaps, and the first of them in enumeration order does NOT have the
% smallest gap: the tie must be resolved by the gap. Durations come from the statement rules
% (e.g. p1 = recipe(2, 1, 1, 1): 52 s assembly, 75 s cooking).
tie(instance([group(t1, 0), group(t2, 0), group(t3, 26)],
             [pizza(p1, t1, 0, 52, 75), pizza(p2, t1, 0, 35, 80),
              pizza(p3, t2, 0, 41, 90), pizza(p4, t3, 26, 30, 70)],
             [employee(e1, 0)],
             [oven(o1, 1, 0)])).

% Six pizzas, three tables (2 + 1 + 3 pizzas), two employees, two ovens (2 + 1 slots).
six(instance([group(t1, 0), group(t2, 15), group(t3, 30)],
             [pizza(p1, t1, 0, 55, 80), pizza(p2, t1, 0, 63, 90), pizza(p3, t2, 15, 49, 65),
              pizza(p4, t3, 30, 58, 85), pizza(p5, t3, 30, 41, 60), pizza(p6, t3, 30, 55, 80)],
             [employee(e1, 0), employee(e2, 0)],
             [oven(o1, 2, 0), oven(o2, 1, 0)])).

% Reference: materialise every key with findall and take the minimum with msort.
% (Different code path from the streamed loop under test.)
reference_best(I, Best, Keys) :-
    I = instance(Groups, Pizzas, _, _),
    prepare(I, P),
    findall(W-G, ( permutation(Pizzas, S), decode_closing_gaps(P, Groups, S, Sc),
                   objective_key(Groups, Sc, W-G) ), Keys),
    msort(Keys, [Best|_]).

:- begin_tests(exhaustive).

test(permutation_count) :-
    maplist([N, F]>>permutation_count(N, F), [0, 1, 2, 3, 4, 5, 10],
            Fs),
    assertion(Fs == [1, 1, 2, 6, 24, 120, 3628800]).

test(complete_run_evaluates_n_factorial) :-
    six(I),
    exhaustive_best(I, R, []),
    assertion(R.status == complete),
    assertion(R.theoretical == 720),
    assertion(R.evaluated == 720).

test(best_equals_reference_minimum) :-
    six(I),
    exhaustive_best(I, R, []),
    reference_best(I, W-G, _),
    assertion(R.best.waiting == W),
    assertion(R.best.gap == G).

test(best_schedule_is_feasible_and_consistent) :-
    six(I),
    exhaustive_best(I, R, []),
    I = instance(_, Pizzas, _, _),
    findall(P, ( member(Id, R.best.sequence), member(P, Pizzas), P = pizza(Id, _, _, _, _) ),
            Seq),
    prepare(I, Prepared), I = instance(Groups, _, _, _),
    decode_closing_gaps(Prepared, Groups, Seq, S),
    check_schedule(I, S, Problems),
    assertion(Problems == []),
    M = R.best.metrics,
    assertion(M.totalWaitingSeconds == R.best.waiting),
    assertion(M.totalReadinessGapSeconds == R.best.gap),
    maplist([T, V]>>get_dict(waitingSeconds, T, V), M.tables, Ws),
    sum_list(Ws, SumW),
    assertion(SumW == R.best.waiting).

test(tie_on_waiting_is_resolved_by_gap) :-
    tie(I),
    reference_best(I, W-G, Keys),
    % the instance really has a tie: same minimum waiting, more than one gap
    findall(Gx, member(W-Gx, Keys), Gaps), sort(Gaps, Distinct),
    assertion(Distinct = [G, _|_]),
    % and the first sequence reaching that waiting has a larger gap
    once(member(W-FirstGap, Keys)),
    assertion(FirstGap > G),
    exhaustive_best(I, R, []),
    assertion(R.best.waiting-R.best.gap == W-G).

test(deterministic_result) :-
    six(I),
    exhaustive_best(I, R1, []),
    exhaustive_best(I, R2, []),
    assertion(R1.best.sequence == R2.best.sequence).

test(timeout_never_claims_best) :-
    numlist(1, 10, Ns),
    maplist([N, pizza(N, t1, 0, 50, 70)]>>true, Ns, Pizzas),
    I = instance([group(t1, 0)], Pizzas, [employee(e1, 0)], [oven(o1, 2, 0)]),
    exhaustive_best(I, R, [time_limit(0.2)]),
    assertion(R.status == timed_out),
    assertion(R.theoretical == 3628800),
    assertion(R.evaluated < R.theoretical),
    assertion(\+ get_dict(best, R, _)),
    assertion(get_dict(bestEvaluated, R, _)).

test(invalid_instance_rejected, [throws(schedule_error(invalid_instance([no_employees])))]) :-
    exhaustive_best(instance([group(t1, 0)], [pizza(p1, t1, 0, 50, 70)], [], [oven(o1, 1, 0)]),
                    _, []).

:- end_tests(exhaustive).
