% Deterministic benchmark instances for the scheduling experiments (AI10, reused by AI12).
% The exhaustive-search complexity benchmark and the heuristic comparisons must use exactly
% these rules, so they live in a module that loads without running anything.
%
% Rules (fixed):
%   - pizza i (1-based) uses recipe (i-1) mod 6 of benchmark_recipes/1; durations come from
%     schedule_model:pizza_durations/3 (Sprint 3 timing rules);
%   - pizzas are grouped in order into tables of 2, 1, 3, 2, 1, 3, ... pizzas;
%     table j is confirmed at 15*(j-1) s and its pizzas are released at that time;
%   - 2 assembly employees available from 0; oven o1 with 2 slots and oven o2 with 1 slot,
%     both available from 0.
% No random numbers: the instance for a given N is always the same (no seed needed).

:- module(benchmark_instances, [ benchmark_instance/2, benchmark_recipes/1 ]).

:- use_module('../schedule_model').
:- use_module(library(apply)).
:- use_module(library(lists)).
:- use_module(library(yall)).

% recipe(DoughUnits, SauceEntries, CheeseEntries, ToppingEntries)
benchmark_recipes([ recipe(2, 1, 1, 2),       % 55 s assembly, 80 s cooking (statement example)
                    recipe(3, 1, 1, 2),       % 63 s, 90 s (statement example)
                    recipe(1, 1, 1, 0),       % 41 s, 60 s
                    recipe(2, 1, 1, 3),       % 58 s, 85 s (statement example)
                    recipe(2, 0, 1, 1),       % 36 s, 75 s (no sauce entry)
                    recipe(1, 1, 1, 2) ]).    % 47 s, 70 s

table_sizes([2, 1, 3]).

% benchmark_instance(+N, -Instance): instance(Groups, Pizzas, Employees, Ovens), N >= 1.
benchmark_instance(N, instance(Groups, Pizzas, Employees, Ovens)) :-
    must_be(positive_integer, N),
    benchmark_recipes(Recipes), length(Recipes, NR),
    numlist(1, N, Is),
    maplist(recipe_of(Recipes, NR), Is, Rs),
    assign_tables(Is, 1, Assignment),
    maplist(make_pizza, Is, Rs, Assignment, Pizzas),
    findall(T, member(_-T, Assignment), Ts0), sort(Ts0, Ts),
    maplist([T, group(G, C)]>>(table_id(T, G), C is 15 * (T - 1)), Ts, Groups),
    Employees = [employee(e1, 0), employee(e2, 0)],
    Ovens = [oven(o1, 2, 0), oven(o2, 1, 0)].

recipe_of(Recipes, NR, I, R) :-
    K is (I - 1) mod NR,
    nth0(K, Recipes, R).

% assign_tables(+PizzaIndexes, +Table, -[Index-Table])
assign_tables([], _, []).
assign_tables([I|Is0], T, Assignment) :-
    Is = [I|Is0],
    table_sizes(Sizes), length(Sizes, NS),
    K is (T - 1) mod NS, nth0(K, Sizes, Size),
    length(Is, L), Take is min(Size, L),
    length(Here, Take), append(Here, Rest, Is),
    maplist(pair_with(T), Here, A1),
    T1 is T + 1,
    assign_tables(Rest, T1, A2),
    append(A1, A2, Assignment).

pair_with(T, I, I-T).

make_pizza(I, Recipe, I-T, pizza(P, G, Release, A, C)) :-
    format(atom(P), "p~|~`0t~d~2+", [I]),
    table_id(T, G),
    Release is 15 * (T - 1),
    pizza_durations(Recipe, A, C).

table_id(T, G) :-
    format(atom(G), "t~|~`0t~d~2+", [T]).
