% Datasets of the heuristic comparison (AI12.8) and of the scalability runs (AI12.9). AI12.7.
%
% Three families, all with the resources of the AI10 benchmark (2 employees, 3 oven slots):
%   ai10   the instances of benchmark_instances.pl with 4 to 8 pizzas, already in the AI10 results;
%   small  4 to 9 pizzas, 3 seeds per size: every permutation can be enumerated;
%   large  20, 50, 100 and 200 pizzas, 3 seeds per size: only the heuristics finish.
%
% Rules of small and large (version 1):
%   - a dataset has at least one table with one pizza and one with several; the sizes of the other
%     tables are drawn from 1 to 4, and the order of the tables is drawn too;
%   - the pizzas of a table are different products, and consecutive ones have different sizes;
%   - the first table is confirmed at 0 and each of the others 0 to 60 s after the previous one;
%     pizzas are released when their table is confirmed;
%   - recipes come from menu_pizza/2, dough units from pizza_size/2 and durations from the timing
%     rules of the statement.
%
% The numbers come from the generator below, not from random/1, so a dataset does not depend on the
% SWI-Prolog version or platform. datasets.csv has the SHA-1 of each dataset: if a rule changes, the
% tests fail until dataset_version/1 is increased and the file is written again, from ai-scheduling/:
%   swipl -g "write_manifest('benchmark/datasets.csv')" -t halt benchmark/benchmark_datasets.pl

:- module(benchmark_datasets, [ dataset_version/1, dataset/4, benchmark_dataset/2, dataset_items/2,
                                manifest/1, write_manifest/1 ]).

:- use_module('../schedule_model').
:- use_module(benchmark_instances).
:- use_module(library(aggregate)).
:- use_module(library(apply)).
:- use_module(library(lists)).
:- use_module(library(sha)).

dataset_version(1).

% dataset(?Id, ?Family, ?N, ?Seed): the seed is none in the family ai10, which draws nothing.
dataset(Id, ai10, N, none) :-
    between(4, 8, N), format(atom(Id), "ai10-n~d", [N]).
dataset(Id, small, N, Seed) :-
    between(4, 9, N), between(1, 3, Seed), format(atom(Id), "small-n~d-s~d", [N, Seed]).
dataset(Id, large, N, Seed) :-
    member(N, [20, 50, 100, 200]), between(1, 3, Seed), format(atom(Id), "large-n~d-s~d", [N, Seed]).

% ---------------------------------------------------------------------------------------------
% Menu (backend/seed/menu.json when version 1 was made)
% ---------------------------------------------------------------------------------------------

% pizza_size(?Size, ?DoughUnits): stock units of the dough in each size.
pizza_size(small, 1).
pizza_size(medium, 2).
pizza_size(family, 3).

% menu_pizza(?Name, ?bom(SauceEntries, CheeseEntries, ToppingEntries)). The last two are not in the
% menu: they are personalized pizzas, for BOMs without sauce and with more than one cheese.
menu_pizza(margherita, bom(1, 1, 1)).
menu_pizza(funghi, bom(1, 1, 2)).
menu_pizza(prosciutto, bom(1, 1, 2)).
menu_pizza(prosciutto_mushrooms, bom(1, 1, 3)).
menu_pizza(pepperoni, bom(1, 1, 3)).
menu_pizza(tuna, bom(1, 1, 5)).
menu_pizza(iberica, bom(1, 1, 4)).
menu_pizza(vegetarian, bom(1, 1, 5)).
menu_pizza(custom_white, bom(0, 2, 2)).
menu_pizza(custom_three_cheeses, bom(1, 3, 0)).

% ---------------------------------------------------------------------------------------------
% Instances
% ---------------------------------------------------------------------------------------------

% benchmark_dataset(+Id, -Instance): instance(Groups, Pizzas, Employees, Ovens) of schedule_model.pl.
benchmark_dataset(Id, Instance) :-
    must_be(atom, Id),
    ( dataset(Id, Family, N, Seed) -> true ; existence_error(benchmark_dataset, Id) ),
    dataset_instance(Family, N, Seed, Instance).

dataset_instance(ai10, N, _, Instance) :- !, benchmark_instance(N, Instance).
dataset_instance(_, N, Seed, instance(Groups, Pizzas, Employees, Ovens)) :-
    generate(N, Seed, Groups, Items),
    maplist(item_pizza(Groups), Items, Pizzas),
    benchmark_instance(1, instance(_, _, Employees, Ovens)).

item_pizza(Groups, item(P, G, Name, Size), pizza(P, G, Conf, Assembly, Cooking)) :-
    memberchk(group(G, Conf), Groups),
    menu_pizza(Name, bom(Sauce, Cheese, Toppings)), pizza_size(Size, Dough),
    pizza_durations(recipe(Dough, Sauce, Cheese, Toppings), Assembly, Cooking), !.

% dataset_items(+Id, -Items): item(PizzaId, TableId, Name, Size) of a dataset of small or large.
dataset_items(Id, Items) :-
    dataset(Id, Family, N, Seed), Family \== ai10, !,
    generate(N, Seed, _, Items).

generate(N, Seed, Groups, Items) :-
    first_state(N, Seed, X0),
    draw(2, Extra, X0, X1), Several is 2 + Extra,
    Left is N - 1 - Several,
    table_sizes(Left, Sizes0, X1, X2),
    shuffle([1, Several|Sizes0], Sizes, X2, X3),
    tables(Sizes, 1, 1, 0, Groups, Items, X3, _).

table_sizes(0, [], X, X) :- !.
table_sizes(Left, [Size|Sizes], X0, X) :-
    draw(4, D, X0, X1), Size is min(Left, D + 1), Left1 is Left - Size,
    table_sizes(Left1, Sizes, X1, X).

tables([], _, _, _, [], [], X, X).
tables([Size|Sizes], T, I, Conf, [group(G, Conf)|Groups], Items, X0, X) :-
    format(atom(G), "t~|~`0t~d~3+", [T]),
    findall(Name, menu_pizza(Name, _), Names),
    draw(3, S, X0, X1),
    table_items(Size, G, I, S, Names, Here, X1, X2),
    draw(61, Gap, X2, X3),
    T1 is T + 1, I1 is I + Size, Conf1 is Conf + Gap,
    tables(Sizes, T1, I1, Conf1, Groups, Rest, X3, X),
    append(Here, Rest, Items).

% The product is taken out of the list, and the size moves 1 or 2 places in the cycle of the three.
table_items(0, _, _, _, _, [], X, X) :- !.
table_items(K, G, I, S, Names0, [item(P, G, Name, Size)|Items], X0, X) :-
    format(atom(P), "p~|~`0t~d~3+", [I]),
    length(Names0, L), draw(L, D, X0, X1), nth0(D, Names0, Name, Names),
    findall(Z, pizza_size(Z, _), Zs), nth0(S, Zs, Size),
    draw(2, Step, X1, X2), S1 is (S + 1 + Step) mod 3,
    K1 is K - 1, I1 is I + 1,
    table_items(K1, G, I1, S1, Names, Items, X2, X).

shuffle([], [], X, X) :- !.
shuffle(List, [E|Es], X0, X) :-
    length(List, L), draw(L, D, X0, X1), nth0(D, List, E, Rest),
    shuffle(Rest, Es, X1, X).

% Park-Miller generator: X' = 48271 X mod (2^31 - 1). draw(+K, -V, +X0, -X): V in 0..K-1.
% The size is part of the first state, so datasets with the same seed are not prefixes of others.
first_state(N, Seed, X) :- X0 is N * 1000 + Seed, draw(1, _, X0, X1), draw(1, _, X1, X).

draw(K, V, X0, X) :-
    X is X0 * 48271 mod 2147483647,
    V is X * K // 2147483647.

% ---------------------------------------------------------------------------------------------
% Manifest
% ---------------------------------------------------------------------------------------------

% manifest(-Text): datasets.csv, one line per dataset.
manifest(Text) :-
    dataset_version(Version),
    findall(Line, ( dataset(Id, Family, N, Seed), manifest_line(Version, Id, Family, N, Seed, Line) ),
            Lines),
    atomic_list_concat(['version,id,family,pizzas,seed,tables,single_pizza_tables,last_confirmation_s,assembly_s,cooking_s,sha1'|Lines],
                       '\n', Body),
    string_concat(Body, "\n", Text).

manifest_line(Version, Id, Family, N, Seed, Line) :-
    benchmark_dataset(Id, Instance), Instance = instance(Groups, Pizzas, _, _),
    length(Groups, Tables),
    aggregate_all(count, ( member(group(G, _), Groups),
                           aggregate_all(count, member(pizza(_, G, _, _, _), Pizzas), 1) ), Single),
    aggregate_all(max(C), member(group(_, C), Groups), Last),
    aggregate_all(sum(A), member(pizza(_, _, _, A, _), Pizzas), Assembly),
    aggregate_all(sum(C), member(pizza(_, _, _, _, C), Pizzas), Cooking),
    format(string(Canonical), "~q", [Instance]),
    sha_hash(Canonical, Hash, []), hash_atom(Hash, Sha1),
    atomic_list_concat([Version, Id, Family, N, Seed, Tables, Single, Last, Assembly, Cooking, Sha1],
                       ',', Line).

write_manifest(File) :-
    manifest(Text),
    setup_call_cleanup(open(File, write, S, [encoding(utf8), newline(posix)]),
                       write(S, Text), close(S)).
