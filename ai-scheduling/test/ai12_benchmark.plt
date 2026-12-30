% Tests of the command that runs every AI12 benchmark and of its summary (AI12.12).
% How to run:  swipl -q -g "(run_tests -> halt(0) ; halt(1))" test/ai12_benchmark.plt  or ./run-tests.sh
% Do not use "-g run_tests -t halt" here: after the tests it also runs the complete benchmark.

:- use_module(library(plunit)).
:- use_module(library(apply)).
:- use_module(library(csv)).
:- use_module(library(filesex)).
:- use_module(library(lists)).
:- use_module(library(readutil)).
:- use_module('../benchmark/ai12_benchmark').
:- use_module('../benchmark/benchmark_summary').
:- use_module('../benchmark/benchmark_datasets').
:- use_module('../schedule_heuristic').
:- use_module('../best_of_both').

same_lines(File, Text) :-
    read_file_to_string(File, Committed, [encoding(utf8)]),
    split_string(Committed, "\n", "\r", Lines), split_string(Text, "\n", "\r", Expected),
    assertion(Lines == Expected).

% with_directory(-Dir, :Goal): an empty directory, removed at the end.
:- meta_predicate with_directory(-, 0).
with_directory(Dir, Goal) :-
    setup_call_cleanup(( tmp_file(ai12_test, Dir), make_directory(Dir) ), Goal,
                       delete_directory_and_contents(Dir)).

write_text(Dir, Name, Lines) :-
    directory_file_path(Dir, Name, File), atomic_list_concat(Lines, '\n', Text),
    setup_call_cleanup(open(File, write, S), format(S, "~w~n", [Text]), close(S)).

files(Dir, Files) :- directory_files(Dir, All), subtract(All, ['.', '..'], Fs), msort(Fs, Files).

silently(Goal) :- with_output_to(string(_), Goal).

:- begin_tests(benchmark_summary).

% Written again after each run; if this fails, run ai12_benchmark.pl with --from-results.
test(committed_summary_belongs_to_the_committed_results) :-
    summary_rows(benchmark, Rows),
    summary_csv(Rows, Csv), same_lines('benchmark/summary.csv', Csv),
    winners(benchmark, Winners), summary_md(Rows, Winners, Md), same_lines('benchmark/summary.md', Md).

% Two datasets of 4 pizzas and one of 20, with values that are easy to check by hand.
test(values_calculated_by_hand) :-
    with_directory(Dir,
      ( write_text(Dir, 'comparison.csv',
          [ 'dataset,pizzas,method,w,g,wd,gd,p,evaluated,search,median_ms',
            'a,4,exhaustive,100,10,0,0,0.00,24,complete,2.0',
            'a,4,acceptance-order,200,10,100,0,100.00,1,complete,0.2',
            'a,4,constructive,100,10,0,0,0.00,1,complete,0.1',
            'b,4,exhaustive,100,10,0,0,0.00,24,complete,4.0',
            'b,4,acceptance-order,100,10,0,0,0.00,1,complete,0.4',
            'b,4,constructive,100,15,0,5,0.00,1,complete,0.3' ]),
        write_text(Dir, 'scalability.csv',
          [ 'dataset,seed,pizzas,method,feasible,problems,waiting_s,gap,evaluated,search,median_ms',
            'c,1,20,acceptance-order,yes,0,400,1,1,complete,1.0',
            'c,1,20,constructive,no,2,300,1,1,complete,2.0' ]),
        summary_rows(Dir, Rows) )),
    summary_csv(Rows, Csv), split_string(Csv, "\n", "", [_|Lines]),
    assertion(Lines == [ "4,exhaustive,2,2,2,0.00,-25.00,3.000",
                         "4,acceptance-order,2,2,1,50.00,0.00,0.300",
                         "4,constructive,2,2,1,0.00,-25.00,0.200",
                         "20,acceptance-order,1,1,,,0.00,1.000",
                         "20,constructive,1,0,,,-25.00,2.000", "" ]).

% The winners read from the results are the ones that the method finds when it runs.
test(winners_are_the_ones_of_the_method) :-
    winners(benchmark, Winners), length(Winners, Count), assertion(Count == 35),
    forall(( member(winner(Id, N, Winner, _, _), Winners), N =< 20 ),
           ( benchmark_dataset(Id, Instance), heuristic_problem(Instance, none, Problem),
             run_heuristic(best_of_both([]), Problem, solution(_, _, S)),
             ( S.tie == true -> Got = tie ; S.winner == constructive -> Got = constructive ; Got = insertion ),
             assertion(Id-Got == Id-Winner) )).

:- end_tests(benchmark_summary).

:- begin_tests(benchmark_command).

test(a_complete_run_writes_in_the_repository) :-
    plan([], plan(all, Values, Out, Images)),
    assertion(Values == [max_n-9, max_large-200, reps-5, limit-600]),
    assertion(sub_atom(Out, _, _, 0, 'ai-scheduling/benchmark')),
    assertion(sub_atom(Images, _, _, 0, 'docs/ai-report/images')).

% A partial run without --out must never replace the results of the report.
test(a_partial_run_does_not, [forall(member(Args, [['--quick'], ['--reps', '1'], ['--max-n', '7'],
                                                   ['--max-large', '50'], ['--limit', '5']]))]) :-
    plan(Args, plan(all, _, Out, Images)),
    assertion(sub_atom(Out, _, _, 0, 'ai12-benchmark')), assertion(Images == Out).

test(quick_can_be_combined) :-
    plan(['--quick', '--reps', '2', '--out', 'x'], Plan),
    assertion(Plan == plan(all, [max_n-7, max_large-50, reps-2, limit-600], x, x)).

test(invalid_arguments, [forall(member(Args, [['--reps', '0'], ['--max-n', '3'], ['--max-large', '19'], [other]])),
                         throws(error(benchmark_error(_), _))]) :-
    plan(Args, _).

% The whole command with the smallest sizes.
test(every_file_is_written) :-
    with_directory(Dir,
      ( silently(run(plan(all, [max_n-4, max_large-20, reps-1, limit-60], Dir, Dir))),
        files(Dir, Files),
        directory_file_path(Dir, 'summary.csv', File), csv_read_file(File, [_|Rows], [functor(row)]) )),
    assertion(Files == [ 'ai12-quality.svg', 'ai12-time.svg', 'comparison-tables.csv', 'comparison.csv',
                         'comparison.md', 'scalability.csv', 'scalability.md', 'summary.csv', 'summary.md' ]),
    findall(N-M, ( member(R, Rows), arg(1, R, N), arg(2, R, M) ), Got),
    assertion(Got == [ 4-exhaustive, 4-'acceptance-order', 4-constructive, 4-'insertion-local-search',
                       20-'acceptance-order', 20-constructive, 20-'insertion-local-search' ]).

% Without measurements the second experiment fails (its error is printed, as it should be), and what
% was in the directory stays as it was.
test(a_failed_run_replaces_nothing) :-
    stream_property(Err, file_no(2)),   % PLUnit hides what a test that passes writes in user_error
    format(Err, "~nThe next zero_divisor ERROR is expected: this test makes the benchmark fail on purpose.~n", []),
    flush_output(Err),
    with_directory(Dir,
      ( write_text(Dir, 'comparison.csv', [before]),
        catch(silently(run(plan(all, [max_n-4, max_large-20, reps-0, limit-60], Dir, Dir))), error(E, _), true),
        files(Dir, Files), directory_file_path(Dir, 'comparison.csv', File),
        read_file_to_string(File, Text, []) )),
    assertion(E = benchmark_error(failed('ai12_scalability.pl', _))),
    assertion(Files == ['comparison.csv']), assertion(Text == "before\n").

:- end_tests(benchmark_command).
