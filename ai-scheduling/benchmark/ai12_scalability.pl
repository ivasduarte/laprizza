% Runs the scalability experiments of the heuristics (AI12.9) and writes the results.
%
% How to run (from ai-scheduling/, about 1.5 minutes; close other programs, they change the times):
%   swipl benchmark/ai12_scalability.pl
%   swipl benchmark/ai12_scalability.pl -- --max-n 50 --reps 3 --out /tmp/scalability
%
% Options: --max-n (200), --reps (5, measurements of each method),
%          --out (benchmark/scalability: base name of .md and .csv)

:- use_module(benchmark_datasets).
:- use_module(benchmark_run).
:- use_module(scalability).
:- use_module(library(lists)).
:- use_module(library(main)).
:- use_module(library(optparse)).

:- initialization(main, main).

options([ [opt(max_n), type(integer), default(200), longflags(['max-n'])],
          [opt(reps), type(integer), default(5), longflags([reps])],
          [opt(out), type(atom), default('benchmark/scalability'), longflags([out])] ]).

main(Argv) :-
    options(Spec), opt_parse(Spec, Argv, Opts, _),
    memberchk(max_n(MaxN), Opts), memberchk(reps(Reps), Opts), memberchk(out(Out), Opts),
    findall(Rows, ( dataset(Id, large, N, Seed), N =< MaxN, benchmark_dataset(Id, Instance),
                    scale_instance(Id, Seed, Instance, Reps, Rows), format("~w~n", [Id]) ), Groups),
    append(Groups, All),
    timestamp(Now), environment(Environment), dataset_version(Version),
    scalability_md(_{ generated: Now, environment: Environment, version: Version, reps: Reps }, All, Md),
    scalability_csv(All, Csv),
    write_result(Out, '.md', Md), write_result(Out, '.csv', Csv).
