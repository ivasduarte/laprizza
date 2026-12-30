% Automated tests for the datasets of the comparison (benchmark/benchmark_datasets.pl, AI12.7).
% How to run:  swipl -q -g run_tests -t halt test/benchmark_datasets.plt  or ./run-tests.sh

:- use_module(library(plunit)).
:- use_module(library(aggregate)).
:- use_module(library(lists)).
:- use_module(library(readutil)).
:- use_module('../schedule_model').
:- use_module('../exhaustive').
:- use_module('../benchmark/benchmark_instances').
:- use_module('../benchmark/benchmark_datasets').

% table_items(+Id, -Items): the pizzas of each table, one table per solution.
table_items(Id, Items) :-
    dataset_items(Id, All),
    bagof(Name-Size, P^member(item(P, _, Name, Size), All), Items).

generated(Id, Family) :- dataset(Id, Family, _, Seed), Seed \== none.

:- begin_tests(benchmark_datasets).

test(families_and_sizes) :-
    findall(F-N, dataset(_, F, N, _), All), sort(All, Sizes),
    assertion(Sizes == [ai10-4, ai10-5, ai10-6, ai10-7, ai10-8, large-20, large-50, large-100, large-200,
                        small-4, small-5, small-6, small-7, small-8, small-9]),
    findall(Id, dataset(Id, _, _, _), Ids), sort(Ids, Distinct),
    length(Ids, Count), length(Distinct, DistinctCount), assertion(Count-DistinctCount == 35-35).

test(valid_and_with_the_size_of_the_name) :-
    forall(dataset(Id, _, N, _),
           ( benchmark_dataset(Id, I), validate_instance(I), I = instance(_, Pizzas, _, _),
             length(Pizzas, L), assertion(Id-L == Id-N) )).

test(ai10_family_is_the_ai10_benchmark) :-
    forall(dataset(Id, ai10, N, _),
           ( benchmark_dataset(Id, I), benchmark_instance(N, Expected), assertion(I == Expected) )).

test(same_resources_as_ai10) :-
    benchmark_instance(8, instance(_, _, Employees, Ovens)),
    forall(dataset(Id, _, _, _),
           ( benchmark_dataset(Id, instance(_, _, Es, Os)), assertion(Es-Os == Employees-Ovens) )).

test(single_and_multi_pizza_tables_in_every_dataset) :-
    forall(generated(Id, _),
           ( findall(L, ( table_items(Id, Items), length(Items, L) ), Ls),
             assertion(memberchk(1, Ls)), assertion(( member(L, Ls), L > 1 )),
             assertion(forall(member(L, Ls), between(1, 4, L))) )).

test(tables_mix_products_and_sizes) :-
    forall(( generated(Id, _), table_items(Id, Items) ),
           ( findall(Name, member(Name-_, Items), Names), sort(Names, Distinct),
             length(Names, L), length(Distinct, DistinctCount), assertion(DistinctCount == L),
             assertion(\+ nextto(_-S, _-S, Items)) )).

% In every dataset, some table has pizzas with different durations.
test(tables_mix_durations) :-
    forall(generated(Id, _),
           ( benchmark_dataset(Id, instance(_, Ps, _, _)),
             assertion(( member(pizza(_, G, _, A1, C1), Ps), member(pizza(_, G, _, A2, C2), Ps),
                         A1-C1 \== A2-C2 )) )).

test(the_family_uses_every_size_and_product) :-
    forall(member(Family, [small, large]),
           ( findall(Name-Size, ( generated(Id, Family), dataset_items(Id, Is),
                                  member(item(_, _, Name, Size), Is) ), All),
             findall(N, member(N-_, All), Ns), sort(Ns, Names), length(Names, NameCount),
             findall(S, member(_-S, All), Ss), sort(Ss, Sizes),
             assertion(NameCount == 10), assertion(Sizes == [family, medium, small]) )).

test(confirmations_and_releases) :-
    forall(generated(Id, _),
           ( benchmark_dataset(Id, instance([group(G1, C1)|Gs], Ps, _, _)), Groups = [group(G1, C1)|Gs],
             assertion(C1 == 0),
             assertion(forall(nextto(group(_, A), group(_, B), Groups), ( D is B - A, between(0, 60, D) ))),
             assertion(forall(member(pizza(_, G, R, _, _), Ps), memberchk(group(G, R), Groups))) )).

test(seeds_give_different_instances) :-
    findall(I, ( generated(Id, _), benchmark_dataset(Id, I) ), Is), sort(Is, Distinct),
    length(Is, L), length(Distinct, D), assertion(L == D).

% The committed file has the version and the digest of every dataset. If this fails, the datasets
% changed: increase dataset_version/1, write the file again and repeat the measurements.
test(datasets_are_the_versioned_ones) :-
    module_property(benchmark_datasets, file(File)), file_directory_name(File, Dir),
    directory_file_path(Dir, 'datasets.csv', Csv),
    read_file_to_string(Csv, Text0, [encoding(utf8)]),
    split_string(Text0, "\n", "\r", Committed),          % a Windows checkout may have CRLF
    manifest(Text), split_string(Text, "\n", "", Lines),
    assertion(Committed == Lines).

% Up to 7 pizzas here (0.1 s each); 8 and 9 are measured by the comparison.
test(small_datasets_are_enumerated_completely) :-
    forall(( dataset(Id, F, N, _), F \== large, N =< 7 ),
           ( benchmark_dataset(Id, I), exhaustive_best(I, R, []), permutation_count(N, Count),
             assertion(Id-R.status-R.evaluated == Id-complete-Count) )).

test(unknown_dataset, [throws(error(existence_error(benchmark_dataset, 'small-n10-s1'), _))]) :-
    benchmark_dataset('small-n10-s1', _).

:- end_tests(benchmark_datasets).
