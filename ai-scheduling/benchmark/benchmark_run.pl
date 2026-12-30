% Shared by the AI12 experiments: repeated wall times, description of the machine and result files.

:- module(benchmark_run, [ measure/4, time_stats/2, environment/1, timestamp/1,
                           fixed/3, lines_text/2, write_result/3 ]).

:- use_module(library(apply)).
:- use_module(library(lists)).
:- use_module(library(process)).
:- use_module(library(readutil)).

:- meta_predicate measure(1, +, -, -).

% measure(:Goal, +Reps, -Result, -Times): call(Goal, Result) and Reps wall times, in seconds.
% The first call gives the result and is not in Times (warm-up). A goal of less than 20 ms is
% repeated inside each measurement and the time divided, because one call is too short to measure.
% Every call must give the same result, or a benchmark_error is thrown.
measure(Goal, Reps, Result, Times) :-
    get_time(T0), once(call(Goal, Result)), get_time(T1),
    Calls is max(1, ceiling(0.02 / max(T1 - T0, 1.0e-6))),
    length(Times, Reps),
    maplist(repeat_goal(Goal, Calls, Result), Times).

repeat_goal(Goal, Calls, Result, Seconds) :-
    garbage_collect,
    get_time(T0),
    forall(between(1, Calls, _),
           (   call(Goal, Again), Again =@= Result -> true
           ;   throw(error(benchmark_error(result_changed), _)) )),
    get_time(T1),
    Seconds is (T1 - T0) / Calls.

% time_stats(+Times, -stats(Median, Min, Max, StdDev)): sample standard deviation, 0 with one time.
time_stats(Times, stats(Median, Min, Max, Sd)) :-
    msort(Times, Sorted), length(Sorted, K), K > 0,
    Low is (K - 1) // 2, High is K // 2,
    nth0(Low, Sorted, A), nth0(High, Sorted, B), Median is (A + B) / 2,
    min_list(Times, Min), max_list(Times, Max),
    sum_list(Times, Sum), Mean is Sum / K,
    foldl(add_square(Mean), Times, 0, Squares),
    ( K > 1 -> Sd is sqrt(Squares / (K - 1)) ; Sd = 0.0 ).

add_square(Mean, T, S0, S) :- S is S0 + (T - Mean) ** 2.

environment(Text) :-
    current_prolog_flag(version, V),
    Major is V // 10000, Minor is V // 100 mod 100, Patch is V mod 100,
    current_prolog_flag(arch, Arch),
    ( cpu_name(Cpu) -> true ; Cpu = "unknown CPU" ),
    format(string(Text), "SWI-Prolog ~d.~d.~d, ~w, ~w", [Major, Minor, Patch, Arch, Cpu]).

cpu_name(Cpu) :- getenv('PROCESSOR_IDENTIFIER', Cpu), !.                       % Windows
cpu_name(Cpu) :-                                                              % macOS
    current_prolog_flag(apple, true), !,
    setup_call_cleanup(process_create('/usr/sbin/sysctl', ['-n', 'machdep.cpu.brand_string'],
                                      [stdout(pipe(Out))]),
                       read_line_to_string(Out, Cpu), close(Out)).
cpu_name(Cpu) :-                                                              % Linux
    catch(read_file_to_string('/proc/cpuinfo', Text, []), _, fail),
    split_string(Text, "\n", "", Lines), member(Line, Lines),
    split_string(Line, ":", " \t", ["model name", Cpu]), !.

timestamp(Text) :- get_time(Now), format_time(string(Text), '%FT%T%:z', Now).

% fixed(+Digits, +Number, -Text): fixed decimals; an empty value stays empty.
fixed(_, '', '') :- !.
fixed(Digits, Number, Text) :- format(atom(Text), "~*f", [Digits, Number]).

lines_text(Lines, Text) :-
    atomic_list_concat(Lines, '\n', Body), string_concat(Body, "\n", Text).

% write_result(+Base, +Suffix, +Text): writes Base+Suffix, always with LF line ends.
write_result(Base, Suffix, Text) :-
    atom_concat(Base, Suffix, File),
    setup_call_cleanup(open(File, write, S, [encoding(utf8), newline(posix)]),
                       write(S, Text), close(S)),
    format("Written ~w~n", [File]).
