% Runs every AI12 benchmark with one command and writes the results in CSV and Markdown (AI12.12).
%
% How to run (from ai-scheduling/; close other programs, they change the times):
%   swipl benchmark/ai12_benchmark.pl                      everything, about 3 minutes
%   swipl benchmark/ai12_benchmark.pl -- --quick           small sizes, about 15 seconds
%   swipl benchmark/ai12_benchmark.pl -- --from-results    only the summary and the plots, from the CSV files
%   swipl benchmark/ai12_benchmark.pl -- --reps 1 --out /tmp/ai12
%
% Steps: 1. datasets.csv is checked; 2. comparison with the exhaustive search (AI12.8);
%        3. scalability (AI12.9); 4. summary.csv, summary.md and the plots (AI12.10).
% The experiments run one after the other, each in its own process, because two at the same time
% would change the times. The files are only replaced when every step ends well.
%
% Options: --max-n (9), --max-large (200), --reps (5), --limit (600, seconds of one enumeration),
%          --out (directory of the results). Without --out, only a run with every default value writes
%          in benchmark/ and docs/ai-report/images/; any other writes in the temporary directory, so
%          a partial run never replaces the results of the report.

:- module(ai12_benchmark, [ plan/2, run/1 ]).

:- use_module(ai12_plots).
:- use_module(benchmark_datasets).
:- use_module(benchmark_run).
:- use_module(benchmark_summary).
:- use_module(library(apply)).
:- use_module(library(filesex)).
:- use_module(library(lists)).
:- use_module(library(main)).
:- use_module(library(optparse)).
:- use_module(library(process)).
:- use_module(library(readutil)).

:- initialization(main, main).

here(Dir) :- module_property(ai12_benchmark, file(File)), file_directory_name(File, Dir).

main(Argv) :- plan(Argv, Plan), run(Plan).

options([ [opt(quick), type(boolean), default(false), longflags([quick])],
          [opt(from_results), type(boolean), default(false), longflags(['from-results'])],
          [opt(max_n), type(integer), longflags(['max-n'])],
          [opt(max_large), type(integer), longflags(['max-large'])],
          [opt(reps), type(integer), longflags([reps])],
          [opt(limit), type(integer), longflags([limit])],
          [opt(out), type(atom), longflags([out])] ]).

% default(?Option, ?Complete, ?Quick)
default(max_n, 9, 7).
default(max_large, 200, 50).
default(reps, 5, 3).
default(limit, 600, 600).

% minimum(?Option, ?Value): the smallest datasets have 4 and 20 pizzas.
minimum(max_n, 4).
minimum(max_large, 20).
minimum(reps, 1).
minimum(limit, 1).

% plan(+Argv, -Plan): Plan = plan(Steps, Values, OutDir, ImageDir), Steps = all | from_results.
plan(Argv, plan(Steps, Values, Out, Images)) :-
    options(Spec), opt_parse(Spec, Argv, Opts, Rest),
    ( Rest == [] -> true ; throw(error(benchmark_error(unknown_arguments(Rest)), _)) ),
    memberchk(quick(Quick), Opts), memberchk(from_results(From), Opts),
    ( From == true -> Steps = from_results ; Steps = all ),
    findall(Name-Value, ( default(Name, Complete, Small), Option =.. [Name, Given], memberchk(Option, Opts),
                          ( nonvar(Given) -> Value = Given ; Quick == true -> Value = Small ; Value = Complete ) ),
            Values),
    forall(member(Name-Value, Values),
           ( minimum(Name, Min), Value >= Min -> true
           ; throw(error(benchmark_error(too_small(Name, Value)), _)) )),
    memberchk(out(Out0), Opts), here(Here),
    (   nonvar(Out0) -> Out = Out0, Images = Out0
    ;   forall(member(Name-Value, Values), default(Name, Value, _))
    ->  Out = Here, atom_concat(Here, '/../../docs/ai-report/images', Images)
    ;   current_prolog_flag(tmp_dir, Tmp), directory_file_path(Tmp, 'ai12-benchmark', Out), Images = Out
    ).

run(plan(from_results, _, Out, Images)) :- !, reports(Out, Out, Images).
run(plan(all, Values, Out, Images)) :-
    check_datasets,
    setup_call_cleanup(
        ( tmp_file(ai12, Work), make_directory(Work) ),
        ( memberchk(max_n-MaxN, Values), memberchk(max_large-MaxLarge, Values),
          memberchk(reps-Reps, Values), memberchk(limit-Limit, Values),
          experiment('ai12_comparison.pl', ['--max-n', MaxN, '--reps', Reps, '--limit', Limit], Work, comparison),
          experiment('ai12_scalability.pl', ['--max-n', MaxLarge, '--reps', Reps], Work, scalability),
          reports(Work, Work, Work),
          publish(Work, Out, Images) ),
        delete_directory_and_contents(Work)).

% The datasets must be the ones of datasets.csv, or the results would be of other data.
check_datasets :-
    here(Here), directory_file_path(Here, 'datasets.csv', File),
    read_file_to_string(File, Committed, [newline(detect)]), manifest(Current),
    (   text_to_string(Current, Committed) -> format("Datasets: the ones of datasets.csv~n")
    ;   throw(error(benchmark_error(datasets_changed), _))
    ).

experiment(Script, Options, Work, Name) :-
    here(Here), directory_file_path(Here, Script, File), directory_file_path(Work, Name, Base),
    format("~n== ~w~n", [Script]), flush_output,
    current_prolog_flag(executable, Swipl),
    append([File, '--'|Options], ['--out', Base], Args),
    process_create(Swipl, Args, [process(Pid)]), process_wait(Pid, Status),
    ( Status == exit(0) -> true ; throw(error(benchmark_error(failed(Script, Status)), _)) ).

% reports(+CsvDir, +Out, +Images): the summary and the plots, from the CSV files.
reports(CsvDir, Out, Images) :-
    format("~n== Summary and plots~n"),
    summary_rows(CsvDir, Rows), winners(CsvDir, Winners),
    summary_csv(Rows, Csv), summary_md(Rows, Winners, Md),
    directory_file_path(Out, summary, Base),
    write_result(Base, '.csv', Csv), write_result(Base, '.md', Md),
    write_plots(CsvDir, Images).

publish(Work, Out, Images) :-
    make_directory_path(Out), make_directory_path(Images),
    directory_files(Work, Files),
    format("~n== Results~n"),
    forall(( member(F, Files), file_name_extension(_, Ext, F), memberchk(Ext-Dir, [csv-Out, md-Out, svg-Images]) ),
           ( directory_file_path(Work, F, From), directory_file_path(Dir, F, To),
             copy_file(From, To), format("~w~n", [To]) )).
