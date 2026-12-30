% Runs the comparison of the heuristics with the exhaustive search (AI12.8) and writes the results.
%
% How to run (from ai-scheduling/, about 1 minute):
%   swipl benchmark/ai12_comparison.pl
%   swipl benchmark/ai12_comparison.pl -- --max-n 7 --reps 3 --out /tmp/comparison
%
% Options: --max-n (9), --reps (5, measurements of each method), --limit (600, seconds of one
%          enumeration), --out (benchmark/comparison: base name of .md, .csv and -tables.csv)

:- use_module(benchmark_datasets).
:- use_module(benchmark_run).
:- use_module(heuristic_comparison).
:- use_module(library(main)).
:- use_module(library(optparse)).

:- initialization(main, main).

options([ [opt(max_n), type(integer), default(9), longflags(['max-n'])],
          [opt(reps), type(integer), default(5), longflags([reps])],
          [opt(limit), type(integer), default(600), longflags([limit])],
          [opt(out), type(atom), default('benchmark/comparison'), longflags([out])] ]).

main(Argv) :-
    options(Spec), opt_parse(Spec, Argv, Opts, _),
    memberchk(max_n(MaxN), Opts), memberchk(reps(Reps), Opts),
    memberchk(limit(Limit), Opts), memberchk(out(Out), Opts),
    findall(Row, ( dataset(Id, Family, N, _), Family \== large, N =< MaxN,
                   benchmark_dataset(Id, Instance),
                   compare_instance(Id, Instance, [reps(Reps), time_limit(Limit)], Row),
                   format("~w: ~w~n", [Id, Row.reference.status]) ), Rows),
    timestamp(Now), environment(Environment), dataset_version(Version),
    comparison_md(_{ generated: Now, environment: Environment, version: Version, reps: Reps,
                     limit: Limit }, Rows, Md),
    comparison_csv(Rows, Csv), tables_csv(Rows, Tables),
    write_file(Out, '.md', Md), write_file(Out, '.csv', Csv), write_file(Out, '-tables.csv', Tables).

write_file(Base, Suffix, Text) :-
    atom_concat(Base, Suffix, File),
    setup_call_cleanup(open(File, write, S, [encoding(utf8), newline(posix)]),
                       write(S, Text), close(S)),
    format("Written ~w~n", [File]).
