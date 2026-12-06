% Automated tests for the shared benchmark instances (benchmark/benchmark_instances.pl).
% How to run:  swipl -q -g run_tests -t halt test/benchmark_instances.plt  or ./run-tests.sh

:- use_module(library(plunit)).
:- use_module(library(lists)).
:- use_module(library(apply)).
:- use_module('../schedule_model').
:- use_module('../benchmark/benchmark_instances').

:- begin_tests(benchmark_instances).

test(valid_for_every_size) :-
    forall(between(1, 12, N),
           ( benchmark_instance(N, I), validate_instance(I),
             I = instance(_, Pizzas, _, _), length(Pizzas, L), assertion(L == N) )).

% Tables of 2, 1, 3, 2, 1, 3 pizzas, confirmed every 15 s; releases equal confirmations.
test(table_membership_and_confirmations) :-
    benchmark_instance(12, instance(Groups, Pizzas, _, _)),
    assertion(Groups == [group(t01, 0), group(t02, 15), group(t03, 30),
                         group(t04, 45), group(t05, 60), group(t06, 75)]),
    findall(G-K, ( member(group(G, _), Groups),
                   aggregate_all(count, member(pizza(_, G, _, _, _), Pizzas), K) ), Sizes),
    assertion(Sizes == [t01-2, t02-1, t03-3, t04-2, t05-1, t06-3]),
    forall(member(pizza(_, G, R, _, _), Pizzas),
           ( memberchk(group(G, C), Groups), assertion(R == C) )).

% Recipes repeat every 6 pizzas, but the pizzas stay distinct work items.
test(same_recipe_distinct_items) :-
    benchmark_instance(7, instance(_, Pizzas, _, _)),
    memberchk(pizza(p01, _, _, A1, C1), Pizzas),
    memberchk(pizza(p07, _, _, A7, C7), Pizzas),
    assertion(A1-C1 == A7-C7),
    assertion(A1-C1 == 55-80).

test(fixed_resources) :-
    benchmark_instance(3, instance(_, _, Employees, Ovens)),
    assertion(Employees == [employee(e1, 0), employee(e2, 0)]),
    assertion(Ovens == [oven(o1, 2, 0), oven(o2, 1, 0)]).

test(deterministic) :-
    benchmark_instance(9, I1),
    benchmark_instance(9, I2),
    assertion(I1 == I2).

test(zero_rejected, [throws(error(type_error(positive_integer, 0), _))]) :-
    benchmark_instance(0, _).

:- end_tests(benchmark_instances).
