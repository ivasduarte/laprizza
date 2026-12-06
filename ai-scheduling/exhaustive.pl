% Exhaustive oven sequencing of the LaPrizza AI service (AI10).
% Enumerates every permutation of the N pizza work items, decodes each one with the shared
% deterministic decoder (schedule_model:decode_prepared/3) and keeps the sequence with the
% lexicographically smallest (total table waiting, total readiness gap).
%
% Decisions:
%   - streamed enumeration: permutations are produced by backtracking (lists:permutation/2)
%     and evaluated one at a time; only the counter and the best sequence so far are kept
%     (non-backtrackable state), so memory is O(N) and does not grow with N!;
%   - pizzas with the same recipe stay distinct work items: no symmetry reduction, no pruning,
%     so evaluated = N! when the run completes;
%   - ties: the first sequence found keeps the place (strict improvement only). Permutations
%     are produced in lexicographic order of the input pizza order, so the result is
%     reproducible;
%   - optional time budget (time_limit(Seconds)): when it runs out the result is timed_out,
%     with the number evaluated so far; the incumbent is returned as bestEvaluated and is
%     never reported as the best of all sequences;
%   - "best" means best permutation under the fixed decoder, not the global optimum of the
%     multi-resource scheduling problem (the decoder never inserts a later pizza into an
%     earlier gap and always uses the same resource rule).

:- module(exhaustive, [ exhaustive_best/3, permutation_count/2 ]).

:- use_module(schedule_model).
:- use_module(library(apply)).
:- use_module(library(lists)).
:- use_module(library(option)).
:- use_module(library(time)).
:- use_module(library(yall)).

% permutation_count(+N, -Count): N!
permutation_count(N, Count) :-
    must_be(nonneg, N),
    numlist_product(N, 1, Count).

numlist_product(0, Acc, Acc) :- !.
numlist_product(N, Acc0, Acc) :-
    Acc1 is Acc0 * N,
    N1 is N - 1,
    numlist_product(N1, Acc1, Acc).

% exhaustive_best(+Instance, -Result, +Options)
%   Options: time_limit(Seconds) (default: none)
%   Result:  _{ status: complete | timed_out, n, theoretical, evaluated,
%               best | bestEvaluated: _{ sequence, waiting, gap, schedule, metrics } }
exhaustive_best(Instance, Result, Options) :-
    prepare(Instance, Prepared),
    Instance = instance(Groups, Pizzas, _, _),
    length(Pizzas, N),
    permutation_count(N, Theoretical),
    State = state(0, none, none),                 % evaluated, best key, best sequence
    (   option(time_limit(Limit), Options), Limit \== inf
    ->  catch(call_with_time_limit(Limit, enumerate(Prepared, Groups, Pizzas, State)),
              time_limit_exceeded, true)
    ;   enumerate(Prepared, Groups, Pizzas, State)
    ),
    State = state(Evaluated, BestKey, BestSeq),
    (   Evaluated =:= Theoretical -> Status = complete ; Status = timed_out ),
    best_entry(Instance, Prepared, BestKey, BestSeq, Entry),
    (   Status == complete
    ->  Result = _{ status: complete, n: N, theoretical: Theoretical,
                    evaluated: Evaluated, best: Entry }
    ;   Result = _{ status: timed_out, n: N, theoretical: Theoretical,
                    evaluated: Evaluated, bestEvaluated: Entry }
    ).

% Failure-driven loop: one permutation at a time, nothing kept on backtracking.
enumerate(Prepared, Groups, Pizzas, State) :-
    (   permutation(Pizzas, Seq),
        decode_prepared(Prepared, Seq, Schedule),
        objective_key(Groups, Schedule, Key),
        arg(1, State, C0), C1 is C0 + 1, nb_setarg(1, State, C1),
        arg(2, State, Best),
        (   Best == none -> true ; key_better(Key, Best) ),
        nb_setarg(2, State, Key),
        nb_setarg(3, State, Seq),
        fail
    ;   true
    ).

best_entry(_, _, none, none, none) :- !.
best_entry(Instance, Prepared, Wait-Gap, Seq, Entry) :-
    decode_prepared(Prepared, Seq, Schedule),
    schedule_metrics(Instance, Schedule, Metrics),
    maplist([pizza(P, _, _, _, _), P]>>true, Seq, Ids),
    maplist(op_dict, Schedule, Ops),
    Entry = _{ sequence: Ids, waiting: Wait, gap: Gap, schedule: Ops, metrics: Metrics }.
