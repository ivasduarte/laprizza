% Heuristic 2 of AI12 (AI12.3): insertion construction with local search.
% A closure of the common interface (schedule_heuristic.pl):
%   run_heuristic(insertion_local_search(Options), Problem, solution(Sequence, Schedule, Search))
%   Options  max_evaluations(N)   positive integer, default 20000. Reproducible budget
%            time_limit(Seconds)  positive number, default none. The answer can then depend on the
%                                 speed of the machine
%
% Decision rule:
%   1. start = start_sequence/2 (acceptance order; the stable sequence when replanning);
%   2. construction: the pizzas are taken in the order of the start and each one is inserted in the
%      best position of the partial sequence;
%   3. the best of 1 and 2 goes to the local search: the first neighbour that is strictly better
%      replaces the sequence and the search starts again. Neighbours: swap two pizzas, then move
%      one pizza to another position.
% "Better" is better_evaluation/2, for whole and partial sequences. Ties: the first one found is
% kept, and the insertion positions are tried from the end to the beginning, so equal positions
% keep the order of the start.
%
% The start is always evaluated, so the answer is never worse than it (the baseline of AI07) and,
% when replanning, never delays an accepted order.
%
% Termination: local_optimum when no neighbour is better, budget_exhausted when the budget ends
% first. Every replacement is strictly better and there are finitely many sequences, so it also ends
% without a budget. When the budget ends during the construction, the pizzas not inserted yet
% go to the end, in the order of the start.
%
% Cost for N pizzas: the construction evaluates N(N+1)/2 partial sequences and each complete pass of
% the local search (N-1)(3N-4)/2 sequences (N >= 2). Evaluating a sequence is one decoding, O(N * R)
% for R resources without busy periods, plus the objective, O(N log N).

:- module(insertion, [insertion_local_search/4, neighbour/2, default_max_evaluations/1]).

:- use_module(library(lists)).
:- use_module(library(option)).
:- use_module(library(error)).
:- use_module(schedule_heuristic).

default_max_evaluations(20000).

% insertion_local_search(+Options, +Problem, -Sequence, -Search)
%   Search = _{ status: local_optimum | budget_exhausted, evaluated, improvements }
%     evaluated     sequences evaluated, partial ones included
%     improvements  replacements made by the local search
insertion_local_search(Options, Problem, Sequence, Search) :-
    new_budget(Options, Budget),
    start_sequence(Problem, Start),
    spend(Budget),
    evaluate_sequence(Problem, Start, StartEvaluation),
    construct(Problem, Budget, Start, Built),
    (   spend_last(Budget),
        evaluate_sequence(Problem, Built, BuiltEvaluation),
        better_evaluation(BuiltEvaluation, StartEvaluation)
    ->  Sequence0 = Built, Evaluation0 = BuiltEvaluation
    ;   Sequence0 = Start, Evaluation0 = StartEvaluation
    ),
    local_search(Problem, Budget, Sequence0, Evaluation0, 0, Sequence, Improvements, Status),
    evaluations(Budget, Evaluated),
    Search = _{ status: Status, evaluated: Evaluated, improvements: Improvements }.

% --- construction ---------------------------------------------------------------------------

construct(Problem, Budget, Pizzas, Sequence) :-
    insert_all(Pizzas, Problem, Budget, [], Sequence).

insert_all([], _, _, Sequence, Sequence).
insert_all([P|Ps], Problem, Budget, Partial0, Sequence) :-
    findall(Candidate, insertion(P, Partial0, Candidate), Candidates0),
    reverse(Candidates0, Candidates),
    best_candidate(Candidates, Problem, Budget, none, Best),
    (   Best = best(Partial, _, continue)
    ->  insert_all(Ps, Problem, Budget, Partial, Sequence)
    ;   Best = best(Partial, _, stop)           % budget ended after some positions of P
    ->  append(Partial, Ps, Sequence)
    ;   append(Partial0, [P|Ps], Sequence)      % budget ended before P
    ).

% insertion(+Pizza, +Partial, -Candidate): every position, from the beginning to the end.
insertion(P, Partial, Candidate) :-
    append(Front, Back, Partial),
    append(Front, [P|Back], Candidate).

% best_candidate(+Candidates, +Problem, +Budget, +Best0, -Best)
%   Best = none | best(Sequence, Evaluation, continue | stop)
best_candidate([], _, _, best(S, E), best(S, E, continue)).
best_candidate([C|Cs], Problem, Budget, Best0, Best) :-
    (   spend_reserving_one(Budget)
    ->  evaluate_sequence(Problem, C, E),
        (   Best0 = best(_, E0), \+ better_evaluation(E, E0) -> Best1 = Best0 ; Best1 = best(C, E) ),
        best_candidate(Cs, Problem, Budget, Best1, Best)
    ;   Best0 = best(S, E0)
    ->  Best = best(S, E0, stop)
    ;   Best = none
    ).

% --- local search ---------------------------------------------------------------------------

local_search(Problem, Budget, Sequence0, Evaluation0, Count0, Sequence, Count, Status) :-
    (   neighbour(Sequence0, Candidate),
        (   \+ spend(Budget)
        ->  Step = exhausted
        ;   evaluate_sequence(Problem, Candidate, Evaluation),
            better_evaluation(Evaluation, Evaluation0),
            Step = better
        )
    ->  true
    ;   Step = optimum
    ),
    (   Step == better
    ->  Count1 is Count0 + 1,
        local_search(Problem, Budget, Candidate, Evaluation, Count1, Sequence, Count, Status)
    ;   Sequence = Sequence0, Count = Count0,
        (   Step == optimum -> Status = local_optimum ; Status = budget_exhausted )
    ).

% neighbour(+Sequence, -Neighbour): on backtracking, every swap and then every move. A move to the
% next or to the previous position is a swap of adjacent pizzas, so it is not repeated.
neighbour(Sequence, Neighbour) :-                       % swap A and B
    append(Front, [A|Rest], Sequence),
    append(Middle, [B|Back], Rest),
    append(Middle, [A|Back], Tail),
    append(Front, [B|Tail], Neighbour).
neighbour(Sequence, Neighbour) :-                       % move A two or more positions later
    append(Front, [A, B, C|Rest], Sequence),
    append(Passed, Back, Rest),
    append(Passed, [A|Back], Tail),
    append(Front, [B, C|Tail], Neighbour).
neighbour(Sequence, Neighbour) :-                       % move A two or more positions earlier
    append(Front, [B, C|Rest], Sequence),
    append(Passed, [A|Back], Rest),
    append(Passed, Back, Tail),
    append(Front, [A, B, C|Tail], Neighbour).

% --- budget ---------------------------------------------------------------------------------
% budget(Evaluated, Max, Deadline): the counter is updated in place and survives backtracking.

new_budget(Options, budget(0, Max, Deadline)) :-
    default_max_evaluations(Default),
    option(max_evaluations(Max), Options, Default),
    must_be(positive_integer, Max),
    (   option(time_limit(Limit), Options)
    ->  must_be(number, Limit),
        ( Limit > 0 -> true ; type_error(positive_number, Limit) ),
        get_time(Now),
        Deadline is Now + Limit
    ;   Deadline = none
    ).

evaluations(budget(Evaluated, _, _), Evaluated).

% spend(+Budget): one more evaluation is allowed and is counted; fails when the budget has ended.
spend(Budget) :-
    in_time(Budget),
    spend_last(Budget).

% One evaluation is kept for the complete sequence that the construction returns.
spend_reserving_one(Budget) :-
    arg(1, Budget, Evaluated), arg(2, Budget, Max),
    Evaluated + 1 < Max,
    spend(Budget).

% The complete sequence is evaluated even when the time has ended during the construction.
spend_last(Budget) :-
    arg(1, Budget, Evaluated), arg(2, Budget, Max),
    Evaluated < Max,
    Evaluated1 is Evaluated + 1,
    nb_setarg(1, Budget, Evaluated1).

in_time(budget(_, _, Deadline)) :-
    (   Deadline == none -> true
    ;   get_time(Now), Now < Deadline
    ).
