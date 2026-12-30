% Common interface of the scheduling heuristics (AI12.1).
% The heuristics of AI12 only decide the order of the pizzas. Everything else is shared, so they
% are compared with each other and with the exhaustive search on the same rules:
%   - instance, durations, availability and decoder: schedule_model.pl (AI07);
%   - cookings started later to close the readiness gaps: readiness_gap.pl (AI12.15);
%   - objective: schedule_key/3 and schedule_key_better/2 of schedule_model.pl, the same key as
%     exhaustive.pl (total table waiting, then total readiness gap);
%   - protection of the accepted orders: schedule_replan.pl (AI08).
%
% A heuristic is a closure called as
%   call(Heuristic, +Problem, -Sequence, -Search)
%     Problem   opaque term of heuristic_problem/3, read with the predicates below
%     Sequence  a permutation of the pizza/5 terms of problem_pizzas/2
%     Search    dict with what the heuristic reports about its run (_{} when nothing)
% Its own parameters (for example a budget) are the first arguments of the closure.
%
% Typical use:
%   heuristic_problem(Instance, Protection, Problem),
%   run_heuristic(Heuristic, Problem, solution(Sequence, Schedule, Search))
%
% Nothing here is random or stored: the same problem always gives the same answer.

:- module(schedule_heuristic, [ heuristic_problem/3, problem_pizzas/2, problem_groups/2,
                                start_sequence/2,
                                decode_sequence/3, evaluate_sequence/3, better_evaluation/2,
                                better_sequence/4,
                                tie_key/3, sort_pizzas/4, run_heuristic/3 ]).

:- use_module(library(apply)).
:- use_module(library(assoc)).
:- use_module(library(lists)).
:- use_module(library(pairs)).
:- use_module(schedule_model).
:- use_module(schedule_replan).
:- use_module(readiness_gap).

:- meta_predicate sort_pizzas(+, 2, +, -),
                  run_heuristic(3, +, -).

% --- problem --------------------------------------------------------------------------------

% heuristic_problem(+Instance, +Protection, -Problem)
%   Instance    of schedule_snapshot:instance_from_request/3, with its pizzas in acceptance order
%               (not reordered by protected_instance/3: the position is the acceptance order)
%   Protection  none | protection(Deadlines, StableSequence)
% Throws schedule_error(invalid_instance(Problems)), like every other algorithm.
heuristic_problem(Instance, Protection, problem(Instance, Prepared, Ties, Protection)) :-
    prepare(Instance, Prepared),
    Instance = instance(Groups, Pizzas, _, _),
    findall(P-tie(Conf, Position, P),
            ( nth1(Position, Pizzas, pizza(P, G, _, _, _)),
              once(( member(R, Groups), group_parts(R, G, Conf, _) )) ),
            Pairs),
    list_to_assoc(Pairs, Ties).

% problem_pizzas(+Problem, -Pizzas): the pizzas to sequence, in acceptance order.
problem_pizzas(problem(Instance, _, _, _), Pizzas) :-
    instance_pizzas(Instance, Pizzas).

% start_sequence(+Problem, -Sequence): a sequence that is always allowed. The acceptance order or,
% when replanning (AI08), the stable sequence, which meets every deadline.
start_sequence(problem(Instance, _, _, Protection), Sequence) :-
    protected_instance(Instance, Protection, Ordered),
    instance_pizzas(Ordered, Sequence).

problem_groups(problem(instance(Groups, _, _, _), _, _, _), Groups).

% --- decoder and evaluator ------------------------------------------------------------------

% decode_sequence(+Problem, +Sequence, -Schedule): the only way from a sequence to a schedule.
% The readiness gaps are already closed (AI12.15).
% The sequence may be partial (insertion construction): only its pizzas are scheduled.
decode_sequence(problem(instance(Groups, _, _, _), Prepared, _, _), Sequence, Schedule) :-
    decode_closing_gaps(Prepared, Groups, Sequence, Schedule).

% evaluate_sequence(+Problem, +Sequence, -Evaluation)
%   Evaluation = evaluation(Rejected-Key, Schedule)
%     Rejected  1 when an accepted order would finish after its deadline (AI08), else 0
%     Key       Blocked-(Waiting-Gap) of schedule_model:schedule_key/3
% For a partial sequence the totals only count the groups that already have a pizza ready, so
% only compare sequences of the same pizzas.
evaluate_sequence(Problem, Sequence, evaluation(Rejected-Key, Schedule)) :-
    Problem = problem(_, _, _, Protection),
    decode_sequence(Problem, Sequence, Schedule),
    problem_groups(Problem, Groups),
    schedule_key(Groups, Schedule, Key),
    (   meets_deadlines(Protection, Schedule) -> Rejected = 0 ; Rejected = 1 ).

% better_evaluation(+A, +B): A is strictly better than B. Equal evaluations are never better, so
% the candidate found first keeps the place.
better_evaluation(evaluation(R1-K1, _), evaluation(R2-K2, _)) :-
    (   R1 < R2 -> true
    ;   R1 =:= R2, schedule_key_better(K1, K2)
    ).

% better_sequence(+Problem, +Sequence, +Evaluation0, -Evaluation): the sequence is strictly better
% than Evaluation0. Same answer as evaluate_sequence/3 and then better_evaluation/2, but the gaps are
% only closed when the waiting is not already worse, which is most of the time of a search.
better_sequence(problem(instance(Groups, _, _, _), Prepared, _, Protection), Sequence,
                evaluation(Rejected0-Key0, _), evaluation(Rejected-Key, Schedule)) :-
    decode_prepared(Prepared, Sequence, Schedule0),
    (   meets_deadlines(Protection, Schedule0) -> Rejected = 0 ; Rejected = 1 ),
    (   Rejected < Rejected0 -> Best = none ; Rejected =:= Rejected0, Best = Key0 ),
    improving_schedule(Prepared, Groups, Schedule0, Best, Key, Schedule).

% --- deterministic ties ---------------------------------------------------------------------

% tie_key(+Problem, +Pizza, -tie(ConfirmedAt, Acceptance, PizzaId))
% Order of two pizzas that a rule cannot separate: confirmation of the order, acceptance
% sequence, pizza id. Acceptance is the position in the instance, which follows acceptanceSeq.
tie_key(problem(_, _, Ties, _), Pizza, Tie) :-
    arg(1, Pizza, P),
    get_assoc(P, Ties, Tie).

% sort_pizzas(+Problem, :Rule, +Pizzas, -Sorted): ascending by call(Rule, Pizza, Key) (standard
% order), equal keys by tie_key/3. The result does not depend on the order of the input.
sort_pizzas(Problem, Rule, Pizzas, Sorted) :-
    maplist(pizza_key(Problem, Rule), Pizzas, Keyed),
    keysort(Keyed, SortedPairs),
    pairs_values(SortedPairs, Sorted).

pizza_key(Problem, Rule, Pizza, (Key-Tie)-Pizza) :-
    call(Rule, Pizza, Key),
    tie_key(Problem, Pizza, Tie).

% --- run ------------------------------------------------------------------------------------

% run_heuristic(:Heuristic, +Problem, -solution(Sequence, Schedule, Search))
% When the sequence of the heuristic would delay an accepted order (AI08), the stable sequence is
% used instead: it always meets the deadlines. Search then has protectionFallback: true.
% Throws schedule_error(heuristic_failure(Reason)), an internal error, when the heuristic has no
% answer or its answer is not a permutation of the pizzas.
run_heuristic(Heuristic, Problem, solution(Sequence, Schedule, Search)) :-
    (   call(Heuristic, Problem, Sequence0, Search0)
    ->  true
    ;   throw(schedule_error(heuristic_failure(no_answer)))
    ),
    check_permutation(Problem, Sequence0),
    evaluate_sequence(Problem, Sequence0, evaluation(Rejected-_, Schedule0)),
    (   Rejected =:= 0
    ->  Sequence = Sequence0, Schedule = Schedule0, Search = Search0
    ;   start_sequence(Problem, Sequence),
        decode_sequence(Problem, Sequence, Schedule),
        Search = Search0.put(protectionFallback, true)
    ).

check_permutation(Problem, Sequence) :-
    problem_pizzas(Problem, Pizzas),
    msort(Pizzas, Expected),
    (   is_list(Sequence), msort(Sequence, Expected)
    ->  true
    ;   throw(schedule_error(heuristic_failure(not_a_permutation)))
    ).
