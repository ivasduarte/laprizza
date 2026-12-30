% Complexity benchmark of exhaustive oven sequencing (AI10).
% Builds a deterministic instance for each N, runs exhaustive.pl with full enumeration and
% writes the results table (markdown + CSV).
%
% How to run (from ai-scheduling/):
%   swipl benchmark/ai10_benchmark.pl                       defaults below
%   swipl benchmark/ai10_benchmark.pl -- --max-n 11 --reps 5 --budget 600 --out results
%
% Options: --min-n (1), --max-n (11), --reps (5, repetitions per completed N),
%          --budget (600, seconds per run), --out (benchmark/results: base name of .md and .csv)
%
% Benchmark rules: benchmark_instances.pl (shared with the AI12 comparisons); decoder and
% objective of schedule_model.pl; no pruning, no symmetry reduction.
% Memory budget: the Prolog stack limit (default 1 GiB, raise with --stack-limit); the
% enumeration is streamed, so it stays far below it.
% Runs that do not finish within the budget are reported as timed out; larger N are only
% estimated (see estimate/4) and never measured.

:- use_module('../schedule_model').
:- use_module('../exhaustive').
:- use_module(benchmark_instances).
:- use_module(library(apply)).
:- use_module(library(lists)).
:- use_module(library(main)).
:- use_module(library(optparse)).
:- use_module(library(readutil)).
:- use_module(library(yall)).

:- initialization(main, main).

opts_spec([ [opt(min_n), type(integer), default(1), longflags(['min-n'])],
            [opt(max_n), type(integer), default(11), longflags(['max-n'])],
            [opt(reps), type(integer), default(5), longflags([reps])],
            [opt(budget), type(integer), default(600), longflags([budget])],
            [opt(out), type(atom), default('benchmark/results'), longflags([out])] ]).

main(Argv) :-
    opts_spec(Spec),
    opt_parse(Spec, Argv, Opts, _),
    memberchk(min_n(MinN), Opts), memberchk(max_n(MaxN), Opts),
    memberchk(reps(Reps), Opts), memberchk(budget(Budget), Opts), memberchk(out(Out), Opts),
    environment(Env),
    format("~w~n", [Env.summary]),
    run_all(MinN, MaxN, Reps, Budget, Rows),
    write_outputs(Out, Env, Reps, Budget, Rows).

% ---------------------------------------------------------------------------------------------
% Runs
% ---------------------------------------------------------------------------------------------

run_all(MinN, MaxN, Reps, Budget, Rows) :-
    numlist(MinN, MaxN, Ns),
    run_ns(Ns, Reps, Budget, none, Rows).

% Last = last(N, MeanSeconds) of the largest completed N, used for estimates.
run_ns([], _, _, _, []).
run_ns([N|Ns], Reps, Budget, Last, [Row|Rows]) :-
    (   Last = timed_out(_)
    ->  estimate_row(N, Last, Row), Last1 = Last
    ;   run_n(N, Reps, Budget, Row0),
        add_estimate(Row0, N, Last, Row),
        print_row(Row),
        (   Row.status == measured
        ->  Last1 = last(N, Row.meanSeconds)
        ;   Last = last(NL, TL), Last1 = timed_out(last(NL, TL))
        ;   Last1 = timed_out(none)
        )
    ),
    run_ns(Ns, Reps, Budget, Last1, Rows).

add_estimate(Row0, N, last(NL, TL), Row) :-
    Row0.status == timed_out, !,
    estimate(N, NL, TL, Est),
    Row = Row0.put(estimatedSeconds, Est).
add_estimate(Row, _, _, Row).

run_n(N, Reps, Budget, Row) :-
    benchmark_instance(N, I),
    permutation_count(N, Theoretical),
    timed_run(I, Budget, R, T1),
    (   R.status == complete
    ->  Reps1 is Reps - 1,
        length(More, Reps1),
        Seq = R.best.sequence,
        maplist(repeat_run(I, Budget, Seq), More),
        Times = [T1|More],
        stats(Times, Mean, Min, Max, Sd),
        memory_note(Mem),
        Row = _{ n: N, status: measured, theoretical: Theoretical, evaluated: R.evaluated,
                 reps: Reps, meanSeconds: Mean, minSeconds: Min, maxSeconds: Max,
                 sdSeconds: Sd, waiting: R.best.waiting, gap: R.best.gap,
                 sequence: R.best.sequence, memory: Mem }
    ;   Row = _{ n: N, status: timed_out, theoretical: Theoretical, evaluated: R.evaluated,
                 budget: Budget, elapsed: T1,
                 waiting: R.bestEvaluated.waiting, gap: R.bestEvaluated.gap }
    ).

% A repetition must complete and select the same sequence (determinism check).
repeat_run(I, Budget, Seq, T) :-
    timed_run(I, Budget, R, T),
    R.status == complete,
    R.best.sequence == Seq.

% Wall-clock time of one complete call (enumeration + best-sequence selection + its decoding).
timed_run(I, Budget, R, Seconds) :-
    garbage_collect,
    get_time(T0),
    exhaustive_best(I, R, [time_limit(Budget), close_gaps(false)]),
    get_time(T1),
    Seconds is T1 - T0.

stats(Ts, Mean, Min, Max, Sd) :-
    length(Ts, K), sum_list(Ts, S), Mean is S / K,
    min_list(Ts, Min), max_list(Ts, Max),
    (   K > 1
    ->  foldl(add_sq(Mean), Ts, 0, SS), Sd is sqrt(SS / (K - 1))
    ;   Sd = 0
    ).

add_sq(Mean, T, A0, A) :- A is A0 + (T - Mean) ** 2.

% Estimate for N beyond the largest completed N (NL, mean TL): per-permutation cost scaled by
% N!/NL! and by N/NL (decoding one sequence is linear in N).
estimate_row(N, timed_out(Last), Row) :-
    permutation_count(N, Theoretical),
    (   Last = last(NL, TL)
    ->  estimate(N, NL, TL, Est)
    ;   Est = unknown
    ),
    Row = _{ n: N, status: estimated, theoretical: Theoretical, estimatedSeconds: Est }.

estimate(N, NL, TL, Est) :-
    permutation_count(N, FN), permutation_count(NL, FL),
    Est is TL * (FN / FL) * (N / NL).

memory_note(Note) :-
    current_prolog_flag(stack_limit, Limit),
    statistics(globalused, G),
    (   catch(read_file_to_string('/proc/self/status', S, []), _, fail),
        sub_string(S, B, _, _, "VmHWM:"),
        sub_string(S, B, 40, _, Line0), split_string(Line0, "\n", "", [Line|_])
    ->  format(atom(Note), "stack_limit ~D bytes; global stack in use ~D bytes; ~w",
               [Limit, G, Line])
    ;   format(atom(Note), "stack_limit ~D bytes; global stack in use ~D bytes",
               [Limit, G])
    ).

% ---------------------------------------------------------------------------------------------
% Environment and output
% ---------------------------------------------------------------------------------------------

environment(_{ summary: Summary, prolog: V, arch: Arch, cpus: Cpus, cpu: Cpu }) :-
    current_prolog_flag(version, VN),
    Maj is VN // 10000, Min is (VN // 100) mod 100, Pat is VN mod 100,
    format(atom(V), "SWI-Prolog ~d.~d.~d", [Maj, Min, Pat]),
    current_prolog_flag(arch, Arch),
    ( current_prolog_flag(cpu_count, Cpus) -> true ; Cpus = unknown ),
    cpu_model(Cpu),
    format(atom(Summary), "~w, ~w, ~w logical CPUs, ~w", [V, Arch, Cpus, Cpu]).

cpu_model(Cpu) :-
    (   getenv('PROCESSOR_IDENTIFIER', Cpu)                       % Windows
    ->  true
    ;   catch(read_file_to_string('/proc/cpuinfo', S, []), _, fail),  % Linux
        sub_string(S, B, _, _, "model name"),
        sub_string(S, B, 80, _, L0), split_string(L0, "\n", "", [L|_]),
        split_string(L, ":", " \t", [_, Cpu0|_])
    ->  atom_string(Cpu, Cpu0)
    ;   Cpu = 'unknown CPU'
    ).

print_row(R) :-
    (   R.status == measured
    ->  format("N=~d  ~D permutations  mean ~3f s  (min ~3f, max ~3f)  best ~d/~d~n",
               [R.n, R.evaluated, R.meanSeconds, R.minSeconds, R.maxSeconds, R.waiting, R.gap])
    ;   format("N=~d  timed out after ~D of ~D permutations (~1f s)~n",
               [R.n, R.evaluated, R.theoretical, R.elapsed])
    ).

write_outputs(Out, Env, Reps, Budget, Rows) :-
    atom_concat(Out, '.md', Md), atom_concat(Out, '.csv', Csv),
    get_time(Now), format_time(atom(When), '%FT%T%:z', Now),
    setup_call_cleanup(open(Md, write, S, [encoding(utf8)]),
                       write_md(S, Env, When, Reps, Budget, Rows), close(S)),
    setup_call_cleanup(open(Csv, write, C, [encoding(utf8)]),
                       write_csv(C, Rows), close(C)),
    format("Written ~w and ~w~n", [Md, Csv]).

write_md(S, Env, When, Reps, Budget, Rows) :-
    format(S, "# AI10 benchmark results~n~n", []),
    format(S, "- Generated: ~w by `swipl benchmark/ai10_benchmark.pl`~n", [When]),
    format(S, "- Environment: ~w~n", [Env.summary]),
    current_prolog_flag(stack_limit, Limit),
    format(S, "- Repetitions per completed N: ~d; time budget per run: ~w s; memory budget: Prolog stack limit ~D bytes~n",
           [Reps, Budget, Limit]),
    format(S, "- Enumeration: streamed (backtracking), no pruning, no symmetry reduction~n~n", []),
    format(S, "| N | N! (theoretical) | Evaluated | Status | Wall time mean (s) | Min (s) | Max (s) | Std dev (s) | Best total waiting (s) | Best total gap (s) |~n", []),
    format(S, "|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|~n", []),
    forall(member(R, Rows), md_row(S, R)),
    format(S, "~nBest sequences (complete runs):~n~n", []),
    forall(( member(R, Rows), get_dict(status, R, measured) ), md_sequence(S, R)),
    (   findall(M, ( member(R, Rows), get_dict(memory, R, M) ), Ms),
        last(Ms, Mem)
    ->  format(S, "~nMemory after the last complete N: ~w~n", [Mem])
    ;   true
    ).

md_sequence(S, R) :-
    atomic_list_concat(R.sequence, ', ', Seq),
    format(S, "- N=~d: ~w~n", [R.n, Seq]).

md_row(S, R) :-
    (   R.status == measured
    ->  format(S, "| ~d | ~D | ~D | measured | ~4f | ~4f | ~4f | ~4f | ~d | ~d |~n",
               [R.n, R.theoretical, R.evaluated, R.meanSeconds, R.minSeconds, R.maxSeconds,
                R.sdSeconds, R.waiting, R.gap])
    ;   R.status == timed_out
    ->  (   get_dict(estimatedSeconds, R, Est)
        ->  format(atom(E), "~1f (estimated)", [Est])
        ;   E = 'not estimated'
        ),
        format(S, "| ~d | ~D | ~D (partial) | timed out at ~d s | ~w | - | - | - | not claimed (best evaluated ~d) | not claimed (~d) |~n",
               [R.n, R.theoretical, R.evaluated, R.budget, E, R.waiting, R.gap])
    ;   (   number(R.estimatedSeconds)
        ->  format(atom(E), "~1f (estimated)", [R.estimatedSeconds])
        ;   E = 'not estimated'
        ),
        format(S, "| ~d | ~D | 0 | not run | ~w | - | - | - | - | - |~n",
               [R.n, R.theoretical, E])
    ).

write_csv(C, Rows) :-
    format(C, "n,theoretical,evaluated,status,mean_s,min_s,max_s,sd_s,estimated_s,best_waiting_s,best_gap_s~n", []),
    forall(member(R, Rows), csv_row(C, R)).

csv_row(C, R) :-
    V = [n, theoretical, evaluated, status, meanSeconds, minSeconds, maxSeconds, sdSeconds,
         estimatedSeconds, waiting, gap],
    maplist(csv_value(R), V, Xs),
    atomic_list_concat(Xs, ',', Line),
    format(C, "~w~n", [Line]).

csv_value(R, K, X) :- ( get_dict(K, R, X0) -> X = X0 ; X = '' ).
