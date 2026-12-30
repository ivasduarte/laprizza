% Heuristic 1 of AI12 (AI12.2): constructive table-priority rule.
% A closure of the common interface (schedule_heuristic.pl):
%   run_heuristic(constructive, Problem, solution(Sequence, Schedule, Search))
%
% Decision rule (one sort, no candidate is compared):
%   1. tables with less estimated remaining work go first: a table only stops waiting when its last
%      pizza is ready, so finishing the short ones early keeps fewer tables waiting;
%   2. the pizzas of a table stay together, the longest cooking time first: the long one starts
%      cooking earlier, so the pizzas of the table tend to be ready closer to each other;
%   3. ties by tie_key/3 (confirmation, acceptance, id): between tables, the smallest key of
%      their pizzas; between pizzas of a table, their own key.
%
% Estimated remaining work of a table = sum, over its pizzas still to sequence, of the assembly that
% is left plus the cooking, in seconds. It is an estimate: it ignores the parallel resources, their
% availability and the pizzas already in the oven.
%
% Termination: a fixed number of passes over finite lists, no search and no budget.
% Cost for N pizzas and R resources (employees + oven slots): O(N log N) to build the sequence and
% one decoding, O(N * R) without busy periods. exhaustive.pl decodes N! sequences.

:- module(constructive, [constructive/3, table_work/2]).

:- use_module(library(apply)).
:- use_module(library(assoc)).
:- use_module(library(lists)).
:- use_module(library(pairs)).
:- use_module(schedule_heuristic).

% constructive(+Problem, -Sequence, -Search)
constructive(Problem, Sequence, _{ status: complete, evaluated: 1 }) :-
    problem_pizzas(Problem, Pizzas),
    maplist(group_tie(Problem), Pizzas, Ties0),
    keysort(Ties0, Ties),
    group_pairs_by_key(Ties, TiesByGroup),
    maplist(first_tie, TiesByGroup, FirstTies),
    list_to_assoc(FirstTies, TieOf),
    table_work(Pizzas, Works),
    list_to_assoc(Works, WorkOf),
    sort_pizzas(Problem, table_priority(WorkOf, TieOf), Pizzas, Sequence).

% table_priority(+WorkOf, +TieOf, +Pizza, -Key): ascending; the table tie is before the cooking
% time, so two tables with the same work are never mixed.
table_priority(WorkOf, TieOf, pizza(_, G, _, _, Cooking), priority(Work, Tie, Shortest)) :-
    get_assoc(G, WorkOf, Work),
    get_assoc(G, TieOf, Tie),
    Shortest is -Cooking.

% table_work(+Pizzas, -Works): GroupId-Seconds of every group with pizzas to sequence, by GroupId.
table_work(Pizzas, Works) :-
    maplist(pizza_work, Pizzas, Pairs0),
    keysort(Pairs0, Pairs),
    group_pairs_by_key(Pairs, ByGroup),
    maplist(sum_work, ByGroup, Works).

% An assembly already started (AI08) only counts what is left of it after the origin.
pizza_work(pizza(_, G, _, Assembly, Cooking), G-Work) :-
    (   Assembly = assembled(_, _, End) -> Left is max(0, End) ; Left = Assembly ),
    Work is Left + Cooking.

sum_work(G-Works, G-Sum) :- sum_list(Works, Sum).

group_tie(Problem, Pizza, G-Tie) :-
    arg(2, Pizza, G),
    tie_key(Problem, Pizza, Tie).

first_tie(G-Ties, G-First) :- msort(Ties, [First|_]).
