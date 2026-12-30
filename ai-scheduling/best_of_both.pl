% "Best of both" of AI12 (AI12.13): runs the two heuristics and keeps the better plan.
% A closure of the common interface (schedule_heuristic.pl):
%   run_heuristic(best_of_both(Options), Problem, solution(Sequence, Schedule, Search))
%   Options  the budget of the insertion (insertion.pl); the constructive rule needs none
%
% Decision rule:
%   1. run the constructive rule and then the insertion with local search, each one alone and with
%      the whole problem: neither sees the answer of the other;
%   2. keep the insertion only when it is strictly better (better_evaluation/2, the objective of
%      every method). With equal values the constructive plan is kept, because it was found first.
%
% Each one is run with run_heuristic/3, so an answer that would delay an accepted order (AI08) is
% already replaced by the stable sequence when they are compared.
%
% The answer is never worse than either heuristic with the same budget. With only a time limit the
% insertion can evaluate more or fewer sequences in each run, so that is only certain with
% max_evaluations.
% Cost: the sum of the two; the constructive rule adds one decoding.

:- module(best_of_both, [best_of_both/4]).

:- use_module(library(apply)).
:- use_module(schedule_heuristic).
:- use_module(constructive).
:- use_module(insertion).

% best_of_both(+Options, +Problem, -Sequence, -Search)
%   Search = _{ status, evaluated, improvements, winner, tie, candidates [, protectionFallback] }
%     status       budget_exhausted when the budget of the insertion ended, else complete
%     evaluated    sequences evaluated by the two
%     winner       constructive | 'insertion-local-search' (their names in the API)
%     tie          true when both have the same values
%     candidates   the values of each one, in the order they run
best_of_both(Options, Problem, Sequence, Search) :-
    candidate(constructive, constructive, Problem, First),
    candidate('insertion-local-search', insertion_local_search(Options), Problem, Second),
    First = candidate(_, _, Evaluation1, Search1), Second = candidate(_, _, Evaluation2, Search2),
    (   better_evaluation(Evaluation2, Evaluation1)
    ->  Winner = Second, Tie = false
    ;   Winner = First,
        ( better_evaluation(Evaluation1, Evaluation2) -> Tie = false ; Tie = true )
    ),
    Winner = candidate(Name, Sequence, _, WinnerSearch),
    ( Search2.status == budget_exhausted -> Status = budget_exhausted ; Status = complete ),
    Evaluated is Search1.evaluated + Search2.evaluated,
    maplist(candidate_values, [First, Second], Candidates),
    Search0 = _{ status: Status, evaluated: Evaluated, improvements: Search2.improvements,
                 winner: Name, tie: Tie, candidates: Candidates },
    with_fallback(WinnerSearch, Search0, Search).

candidate(Name, Heuristic, Problem, candidate(Name, Sequence, Evaluation, Search)) :-
    run_heuristic(Heuristic, Problem, solution(Sequence, _, Search)),
    evaluate_sequence(Problem, Sequence, Evaluation).

% The totals are null when some work is blocked (AI08), as in the objective of the plan.
candidate_values(candidate(Name, _, evaluation(_-(Blocked-(Waiting-Gap)), _), Search), Values) :-
    ( Blocked =:= 0 -> W = Waiting, G = Gap ; W = null, G = null ),
    with_fallback(Search, _{ name: Name, totalWaitingSeconds: W, totalReadinessGapSeconds: G,
                             status: Search.status, evaluated: Search.evaluated }, Values).

with_fallback(Search, Dict0, Dict) :-
    (   get_dict(protectionFallback, Search, true) -> Dict = Dict0.put(protectionFallback, true)
    ;   Dict = Dict0
    ).
