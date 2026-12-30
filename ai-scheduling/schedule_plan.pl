% Planning entry point of the AI service (AI07.5): request body -> plan of the contract.
%
% plan_schedule(+Body, -Result)
%   Body    the request of docs/flows/ai-preparation-scheduling/schedule-contract.md
%           (request + snapshot)
%   Result  the contract result dict (versions, algorithm, dispatchSequence, activities, tables,
%           objective, diagnostics); times are integer seconds from planOrigin. Each activity
%           carries the releaseOffset of its pizza and each table its confirmedOffset, so a
%           consumer never recalculates them from the snapshot.
%
% Algorithms (request.algorithm.name), all over the same instance, durations, decoder and
% lexicographic objective (total table waiting, then total readiness gap):
%   baseline    pizzas in acceptance order (acceptanceSeq, ties by id), decoded once. Reproducible.
%   exhaustive  every permutation, decoded with the same decoder (exhaustive.pl). Parameter
%               timeLimitSeconds (default 10, maximum 300). Reports how many sequences were
%               evaluated; a timed-out search returns the best sequence found so far and says so.
%
% Search restriction: "best" always means the best sequence under the fixed best-fit decoder,
% not the global optimum of the multi-resource problem.
%
% The result is checked with check_schedule/3 before it is returned. Nothing is stored: planning
% never changes orders, executions or stock. Errors are schedule_error(Term):
%   invalid_snapshot(Ps) | invalid_instance(Ps)    from schedule_snapshot / schedule_model
%   invalid_algorithm(Ps)                          unknown algorithm or invalid parameters
%   search_budget_exhausted(Seconds)               no sequence evaluated within the time limit
%   invalid_replan(Ps)                             request.replan malformed (schedule_replan)
%   heuristic_failure(Reason)                      internal: a heuristic gave no valid sequence
%   infeasible_schedule(Ps)                        internal: the checker rejected the schedule
%                                                  (or a D11 deadline was broken)
%
% Replanning (AI08, request.replan): the groups of the previous plan are protected by the
% deadlines of schedule_replan.pl; baseline and exhaustive start from the stable sequence, and a
% heuristic is replaced by it when its sequence would break a deadline.
%
% plan_with_heuristic(+Body, +Algorithm, :Heuristic, -Result)   (AI12.1)
%   The same calculation and the same result, with the sequence decided by a heuristic of the
%   common interface (schedule_heuristic.pl) instead of request.algorithm.
%   Algorithm = _{ name, parameters, restriction }, reported in result.algorithm.
%   No heuristic can be chosen by name in the request yet (AI12.4).

:- module(schedule_plan, [plan_schedule/2, plan_with_heuristic/4]).

:- use_module(library(apply)).
:- use_module(library(lists)).
:- use_module(library(aggregate)).
:- use_module(schedule_model).
:- use_module(schedule_snapshot).
:- use_module(schedule_replan).
:- use_module(schedule_heuristic).
:- use_module(exhaustive).

:- meta_predicate plan_with_heuristic(+, +, 3, -).

default_time_limit(10).
max_time_limit(300).

plan_schedule(Body, Result) :-
    algorithm_request(Body, Name, Parameters),
    plan_with(Body, Name, Parameters, Result).

plan_with_heuristic(Body, Algorithm, Heuristic, Result) :-
    plan_with(Body, heuristic(Algorithm.name, Algorithm.restriction, Heuristic),
              Algorithm.parameters, Result).

% plan_with(+Body, +Name, +Parameters, -Result)
%   Name = baseline | exhaustive | heuristic(Name, Restriction, Closure)
plan_with(Body, Name, Parameters, Result) :-
    instance_from_request(Body, Instance, Info0),
    replan_request(Body, Replan),
    protection(Instance, Replan, Protection),
    run_algorithm(Name, Parameters, Instance, Protection, Sequence0, Schedule0, Search),
    split_blocked(Schedule0, Schedule, Blocked),
    exclude(blocked_pizza(Blocked), Sequence0, Sequence),
    Instance = instance(Groups, _, Employees, Ovens),
    check_schedule(instance(Groups, Sequence, Employees, Ovens), Schedule, Problems0),
    (   meets_deadlines(Protection, Schedule) -> Problems1 = [] ; Problems1 = [protection_broken] ),
    append(Problems0, Problems1, Problems),
    (   Problems == []
    ->  true
    ;   throw(schedule_error(infeasible_schedule(Problems)))
    ),
    plan_metrics(Groups, Employees, Ovens, Schedule, Blocked, Metrics),
    fixed_ops(Groups, FixedOps),
    (   Protection = protection(Deadlines, _) -> true ; Deadlines = [] ),
    Info = Info0.put(deadlines, Deadlines),
    result_dict(Body, Name, Parameters, Info, Groups, FixedOps, Sequence, Schedule, Blocked, Metrics,
                Search, Result0),
    (   Replan == none
    ->  Result = Result0
    ;   parse_time(Info.planOrigin, iso_8601, Origin),
        append(FixedOps, Schedule, Ops),
        comparison(Replan, Origin, Instance, Ops, Metrics, Comparison),
        Result = Result0.put(comparison, Comparison)
    ).

% --- blocked work (AI08) ---------------------------------------------------------------------
% An activity that no resource will ever take (every employee or every oven slot busy for ever)
% has an infinite start (schedule_model:op_blocked/2). Its pizza is blocked: it has no activity,
% its group gets no readiness values, and the plan is infeasible (it cannot be saved, BCK14).
% Nothing is invented: no resource, no default time.

% split_blocked(+Schedule, -Planned, -Blocked): Blocked = [blocked(PizzaId, GroupId, Activity)]
split_blocked(Schedule, Planned, Blocked) :-
    findall(blocked(P, G, A), ( member(Op, Schedule), op_blocked(Op, A), arg(1, Op, P), arg(2, Op, G) ),
            Blocked),
    exclude(is_blocked, Schedule, Planned).

is_blocked(Op) :- op_blocked(Op, _).

blocked_pizza(Blocked, pizza(P, _, _, _, _)) :- memberchk(blocked(P, _, _), Blocked).

% plan_metrics(+Groups, +Employees, +Ovens, +Planned, +Blocked, -Metrics): the metrics of the
% groups without blocked work (none when every group has some).
plan_metrics(Groups, Employees, Ovens, Planned, Blocked, Metrics) :-
    findall(G, member(blocked(_, G, _), Blocked), BlockedGroups),
    exclude(group_of(BlockedGroups), Groups, OkGroups),
    exclude(op_of(BlockedGroups), Planned, OkOps),
    (   OkGroups == [] -> Metrics = none
    ;   schedule_metrics(instance(OkGroups, [], Employees, Ovens), OkOps, Metrics)
    ).

group_of(GroupIds, R) :- group_parts(R, G, _, _), memberchk(G, GroupIds).

op_of(GroupIds, op(_, G, _, _, _, _, _, _, _)) :- memberchk(G, GroupIds).

% --- algorithm selection --------------------------------------------------------------------

algorithm_request(Body, Name, Parameters) :-
    (   is_dict(Body), get_dict(request, Body, Req), is_dict(Req),
        get_dict(algorithm, Req, Algorithm), is_dict(Algorithm), get_dict(name, Algorithm, Name0)
    ->  true
    ;   throw(schedule_error(invalid_algorithm([missing_field([request, algorithm, name])])))
    ),
    text_to_string(Name0, Name1),
    (   get_dict(parameters, Algorithm, P0), is_dict(P0) -> Params = P0 ; Params = _{} ),
    (   known_algorithm(Name1, Name)
    ->  algorithm_parameters(Name, Params, Parameters)
    ;   throw(schedule_error(invalid_algorithm([unknown_algorithm(Name1, [baseline, exhaustive])])))
    ).

known_algorithm("baseline", baseline).
known_algorithm("exhaustive", exhaustive).

% algorithm_parameters(+Name, +Dict, -Effective): effective values, defaults applied.
algorithm_parameters(baseline, Params, _{}) :-
    dict_keys(Params, Keys),
    (   Keys == [] -> true
    ;   throw(schedule_error(invalid_algorithm([unexpected_parameters(Keys)])))
    ).
algorithm_parameters(exhaustive, Params, _{timeLimitSeconds: Limit}) :-
    dict_keys(Params, Keys),
    subtract(Keys, [timeLimitSeconds], Unexpected),
    default_time_limit(Default), max_time_limit(Max),
    (   get_dict(timeLimitSeconds, Params, L) -> Limit = L ; Limit = Default ),
    findall(P, ( member(P, [unexpected_parameters(Unexpected)]), Unexpected \== [] ), P1),
    (   number(Limit), Limit > 0, Limit =< Max -> P2 = []
    ;   P2 = [invalid_parameter(timeLimitSeconds, Limit, between(1, Max))]
    ),
    append(P1, P2, Problems),
    (   Problems == [] -> true
    ;   throw(schedule_error(invalid_algorithm(Problems)))
    ).

dict_keys(Dict, Keys) :-
    dict_pairs(Dict, _, Pairs),
    pairs_keys(Pairs, Keys).

% run_algorithm(+Name, +Params, +Instance, +Protection, -SequenceOfPizzaTerms, -Schedule, -Search)
% With a replan (AI08), both start from the stable sequence (previous plan order, then the new
% pizzas), which always meets the D11 deadlines; exhaustive only keeps sequences that meet them.
run_algorithm(baseline, _, Instance, Protection, Sequence, Schedule, none) :-
    protected_instance(Instance, Protection, Ordered),
    instance_pizzas(Ordered, Sequence),
    decode(Instance, Sequence, Schedule).
run_algorithm(exhaustive, Params, Instance, Protection, Sequence, Schedule, Search) :-
    Limit = Params.timeLimitSeconds,
    protected_instance(Instance, Protection, Ordered),
    (   Protection == none
    ->  Options = [time_limit(Limit)]
    ;   Options = [time_limit(Limit), accept(schedule_replan:meets_deadlines(Protection))]
    ),
    exhaustive_best(Ordered, Result, Options),
    (   get_dict(best, Result, Entry), Entry \== none -> true
    ;   get_dict(bestEvaluated, Result, Entry), Entry \== none -> true
    ;   throw(schedule_error(search_budget_exhausted(Limit)))
    ),
    instance_pizzas(Instance, Pizzas),
    findall(P, ( member(Id, Entry.sequence), member(P, Pizzas), arg(1, P, Id) ), Sequence),
    decode(Instance, Sequence, Schedule),
    Search0 = _{ status: Result.status, theoreticalPermutations: Result.theoretical,
                 evaluated: Result.evaluated, bestOfAllPermutations: Complete },
    (   Result.status == complete -> Complete = true ; Complete = false ),
    (   get_dict(rejected, Result, Rejected)
    ->  Search = Search0.put(rejectedByProtection, Rejected)
    ;   Search = Search0
    ).
% The problem gets the instance in acceptance order: ties never depend on the previous plan.
run_algorithm(heuristic(_, _, Heuristic), _, Instance, Protection, Sequence, Schedule, Search) :-
    heuristic_problem(Instance, Protection, Problem),
    run_heuristic(Heuristic, Problem, solution(Sequence, Schedule, Search)).

% --- result ---------------------------------------------------------------------------------

% With blocked work (AI08) the blocked pizzas have no activity, their groups get a table with
% blocked: true and null readiness, the objective values are null and the plan is infeasible.
result_dict(Body, Name, Parameters, Info, Groups, FixedOps, Sequence, Schedule, Blocked, Metrics,
            Search, Result) :-    
    findall(AS-P-Op, ( member(Op, FixedOps), Op = op(P, _, _, AS, _, _, _, _, _) ), Keyed),
    msort(Keyed, SortedKeyed),
    findall(Op, member(_-_-Op, SortedKeyed), Fixed),
    findall(P, member(op(P, _, _, _, _, _, _, _, _), Fixed), FixedIds),
    maplist([pizza(Id, _, _, _, _), Id]>>true, Sequence, PlannedIds),
    append(FixedIds, PlannedIds, DispatchSequence),
    append(Fixed, Schedule, AllOps),
    maplist(activity_dict(Info.pizzaStates, Info.releases), AllOps, Activities),
    metric_tables(Metrics, MetricTables),
    maplist(table_dict(Info, FixedOps), MetricTables, OkTables),
    findall(G, member(blocked(_, G, _), Blocked), BlockedGroups0),
    sort(BlockedGroups0, BlockedGroups),
    maplist(blocked_table(Info, Groups, FixedOps), BlockedGroups, BlockedTables),
    append(OkTables, BlockedTables, Tables0),
    sort(groupId, @<, Tables0, Tables),
    objective_dict(Blocked, Metrics, Objective),
    diagnostics_dict(Blocked, Warnings, Diagnostics),
    (   Info.deadlines == [] -> Protected = false ; Protected = true ),
    algorithm_dict(Name, Parameters, Search, Protected, Algorithm),
    warnings(Name, Info, Search, Warnings),
    simulation_flag(Body, Simulation),
    Result = _{ status: "ok",
                contractVersion: "1.1",
                simulation: Simulation,
                timeUnit: "seconds",
                planOrigin: Info.planOrigin,
                versions: _{ snapshotId: Info.snapshotId,
                             kitchenConfigurationId: Info.kitchenConfigurationId,
                             resourceConfigVersion: Info.resourceConfigVersion,
                             ruleVersion: Info.ruleVersion },
                algorithm: Algorithm,
                dispatchSequence: DispatchSequence,
                activities: Activities,
                tables: Tables,
                objective: Objective,
                diagnostics: Diagnostics }.


metric_tables(none, []) :- !.
metric_tables(Metrics, Metrics.tables).

objective_dict([], Metrics,
               _{ totalWaitingSeconds: Metrics.totalWaitingSeconds,
                  totalReadinessGapSeconds: Metrics.totalReadinessGapSeconds,
                  planFinishSeconds: Metrics.planFinishSeconds,
                  priority: ["totalWaitingSeconds", "totalReadinessGapSeconds"] }) :- !.
objective_dict(_, _,
               _{ totalWaitingSeconds: null, totalReadinessGapSeconds: null, planFinishSeconds: null,
                  priority: ["totalWaitingSeconds", "totalReadinessGapSeconds"] }).

diagnostics_dict([], Warnings, _{ feasible: true, errors: [], warnings: Warnings }) :- !.
diagnostics_dict(Blocked, Warnings,
                 _{ feasible: false, errors: [], warnings: Warnings, blocked: BlockedDicts }) :-
    maplist(blocked_dict, Blocked, BlockedDicts).

blocked_dict(blocked(P, G, Activity), _{ pizzaId: P, groupId: G, activity: Activity, reason: Reason }) :-
    (   Activity == assembly -> Reason = no_employee_available ; Reason = no_oven_available ).

% A group with blocked work has no readiness values (its last pizza is never ready).
blocked_table(Info, Groups, FixedOps, G,
              _{ groupId: G, deliveryMarker: Marker, confirmedOffset: Conf,
                 firstReadyOffset: null, lastReadyOffset: null, waitingSeconds: null,
                 readinessGapSeconds: null, protectedDeadlineOffset: Deadline,
                 completedPizzas: Completed, blocked: true }) :-
    once(( member(R, Groups), group_parts(R, G, Conf, _) )),
    memberchk(G-Marker, Info.markers),
    (   memberchk(G-D, Info.deadlines), integer(D) -> Deadline = D ; Deadline = null ),
    completed_pizzas(Info, FixedOps, G, Completed).

% releaseOffset: releaseAt - planOrigin, rounded up. A pizza whose assembly is still planned
% cannot start in the past, so its release is never before 0 (the earliest assembly start the
% decoder allowed); started work keeps its real offset, which may be negative like
% confirmedOffset. The absolute releaseAt stays in the snapshot.
activity_dict(States, Releases, op(P, G, E, AS, AE, O, S, CS, CE),
              _{ pizzaId: P, groupId: G, releaseOffset: Release,
                 assembly: _{ employeeId: E, startOffset: AS, endOffset: AE, duration: AD,
                              state: AState },
                 cooking: _{ ovenId: O, slot: S, startOffset: CS, endOffset: CE, duration: CD,
                            dependsOn: "assembly", state: CState } }) :-
    AD is AE - AS,
    CD is CE - CS,
    (   memberchk(P-states(AState, CState), States) -> true
    ;   AState = planned, CState = planned
    ),
    memberchk(P-Release0, Releases),
    (   AState == planned -> Release is max(0, Release0) ; Release = Release0 ).

% Contract 1.1: protectedDeadlineOffset (D11; null when the group is not protected) and the
% number of pizzas of the group already cooked.
table_dict(Info, FixedOps, Metric,
           _{ groupId: G, deliveryMarker: Marker, confirmedOffset: Metric.confirmedAt,
              firstReadyOffset: Metric.firstReadyAt, lastReadyOffset: Metric.lastReadyAt,
              waitingSeconds: Metric.waitingSeconds,
              readinessGapSeconds: Metric.readinessGapSeconds,
              protectedDeadlineOffset: Deadline, completedPizzas: Completed }) :-
    G = Metric.groupId,
    memberchk(G-Marker, Info.markers),
    (   memberchk(G-D, Info.deadlines), integer(D) -> Deadline = D ; Deadline = null ),
    completed_pizzas(Info, FixedOps, G, Completed).

completed_pizzas(Info, FixedOps, G, Completed) :-
    aggregate_all(count,
                  ( member(op(P, G, _, _, _, _, _, _, _), FixedOps),
                    memberchk(P-states(_, completed), Info.pizzaStates) ),
                  Completed).

algorithm_dict(baseline, Parameters, _, Protected,
               _{ name: "baseline", parameters: Parameters, restriction: Restriction }) :-
    (   Protected == true
    ->  Restriction = "decoder best-fit, sequence = previous plan order, then acceptanceSeq (accepted orders protected)"
    ;   Restriction = "decoder best-fit, sequence = acceptanceSeq"
    ).
algorithm_dict(exhaustive, Parameters, Search, Protected,
               _{ name: "exhaustive", parameters: Parameters, restriction: Restriction,
                  search: Search }) :-
    Base = "every permutation decoded with the shared best-fit decoder; best under that decoder, not the global optimum",
    (   Protected == true
    ->  string_concat(Base, "; sequences that delay an accepted order are rejected", Restriction)
    ;   Restriction = Base
    ).

algorithm_dict(heuristic(Name, Base, _), Parameters, Search, Protected,
               _{ name: Name, parameters: Parameters, restriction: Restriction,
                  search: Search }) :-
    (   Protected == true
    ->  string_concat(Base, "; sequences that delay an accepted order are rejected", Restriction)
    ;   Restriction = Base
    ).

warnings(Name, Info, Search, Warnings) :-
    findall(W, ( member(N, Info.availabilityNotes), note_warning(N, W) ), NoteWarnings),
    (   Name == exhaustive, Search.status == timed_out
    ->  SearchWarnings = [_{ code: exhaustive_timed_out, evaluated: Search.evaluated,
                             theoreticalPermutations: Search.theoreticalPermutations }]
    ;   SearchWarnings = []
    ),
    append([NoteWarnings, Info.executionWarnings, SearchWarnings], Warnings).

note_warning(Note, Warning) :-
    dict_pairs(Note, _, Pairs0),
    select(note-Code, Pairs0, Rest),
    dict_pairs(Warning, _, [code-Code|Rest]).

simulation_flag(Body, Simulation) :-
    (   get_dict(request, Body, Req), is_dict(Req), get_dict(simulation, Req, S), memberchk(S, [true, false])
    ->  Simulation = S
    ;   Simulation = false
    ).
