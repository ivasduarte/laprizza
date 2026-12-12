% Planning entry point of the AI service (AI07.5): request body -> plan of the contract.
%
% plan_schedule(+Body, -Result)
%   Body    the request of docs/schedule-contract.md (request + snapshot)
%   Result  the contract result dict (versions, algorithm, dispatchSequence, activities, tables,
%           objective, diagnostics); times are integer seconds from planOrigin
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
%   infeasible_schedule(Ps)                        internal: the checker rejected the schedule

:- module(schedule_plan, [plan_schedule/2]).

:- use_module(library(apply)).
:- use_module(library(lists)).
:- use_module(schedule_model).
:- use_module(schedule_snapshot).
:- use_module(exhaustive).

default_time_limit(10).
max_time_limit(300).

plan_schedule(Body, Result) :-
    algorithm_request(Body, Name, Parameters),
    instance_from_request(Body, Instance, Info),
    run_algorithm(Name, Parameters, Instance, Sequence, Schedule, Search),
    check_schedule(Instance, Schedule, Problems),
    (   Problems == []
    ->  true
    ;   throw(schedule_error(infeasible_schedule(Problems)))
    ),
    schedule_metrics(Instance, Schedule, Metrics),
    result_dict(Body, Name, Parameters, Info, Sequence, Schedule, Metrics, Search, Result).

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

% run_algorithm(+Name, +Params, +Instance, -SequenceOfPizzaTerms, -Schedule, -Search)
run_algorithm(baseline, _, Instance, Sequence, Schedule, none) :-
    instance_pizzas(Instance, Sequence),
    decode(Instance, Sequence, Schedule).
run_algorithm(exhaustive, Params, Instance, Sequence, Schedule, Search) :-
    Limit = Params.timeLimitSeconds,
    exhaustive_best(Instance, Result, [time_limit(Limit)]),
    (   get_dict(best, Result, Entry) -> true
    ;   get_dict(bestEvaluated, Result, Entry), Entry \== none -> true
    ;   throw(schedule_error(search_budget_exhausted(Limit)))
    ),
    instance_pizzas(Instance, Pizzas),
    findall(P, ( member(Id, Entry.sequence), member(P, Pizzas), arg(1, P, Id) ), Sequence),
    decode(Instance, Sequence, Schedule),
    Search = _{ status: Result.status, theoreticalPermutations: Result.theoretical,
                evaluated: Result.evaluated, bestOfAllPermutations: Complete },
    (   Result.status == complete -> Complete = true ; Complete = false ).

% --- result ---------------------------------------------------------------------------------

result_dict(Body, Name, Parameters, Info, Sequence, Schedule, Metrics, Search, Result) :-
    maplist([pizza(Id, _, _, _, _), Id]>>true, Sequence, DispatchSequence),
    maplist(activity_dict, Schedule, Activities),
    maplist(table_dict(Info.markers), Metrics.tables, Tables),
    algorithm_dict(Name, Parameters, Search, Algorithm),
    warnings(Info, Search, Warnings),
    simulation_flag(Body, Simulation),
    Result = _{ status: "ok",
                contractVersion: "1.0",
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
                objective: _{ totalWaitingSeconds: Metrics.totalWaitingSeconds,
                              totalReadinessGapSeconds: Metrics.totalReadinessGapSeconds,
                              planFinishSeconds: Metrics.planFinishSeconds,
                              priority: ["totalWaitingSeconds", "totalReadinessGapSeconds"] },
                diagnostics: _{ feasible: true, errors: [], warnings: Warnings } }.

activity_dict(op(P, G, E, AS, AE, O, S, CS, CE),
              _{ pizzaId: P, groupId: G,
                 assembly: _{ employeeId: E, startOffset: AS, endOffset: AE, duration: AD },
                 cooking: _{ ovenId: O, slot: S, startOffset: CS, endOffset: CE, duration: CD,
                            dependsOn: "assembly" } }) :-
    AD is AE - AS,
    CD is CE - CS.

table_dict(Markers, Metric,
           _{ groupId: G, deliveryMarker: Marker, confirmedOffset: Metric.confirmedAt,
              firstReadyOffset: Metric.firstReadyAt, lastReadyOffset: Metric.lastReadyAt,
              waitingSeconds: Metric.waitingSeconds,
              readinessGapSeconds: Metric.readinessGapSeconds }) :-
    G = Metric.groupId,
    memberchk(G-Marker, Markers).

algorithm_dict(baseline, Parameters,  _,
               _{ name: "baseline", parameters: Parameters,
                  restriction: "decoder best-fit, sequence = acceptanceSeq" }).
algorithm_dict(exhaustive, Parameters, Search,
               _{ name: "exhaustive", parameters: Parameters,
                  restriction: "every permutation decoded with the shared best-fit decoder; best under that decoder, not the global optimum",
                  search: Search }).

warnings(Info, Search, Warnings) :-
    findall(W, ( member(N, Info.availabilityNotes), note_warning(N, W) ), NoteWarnings),
    (   is_dict(Search), Search.status == timed_out
    ->  SearchWarnings = [_{ code: exhaustive_timed_out, evaluated: Search.evaluated,
                             theoreticalPermutations: Search.theoreticalPermutations }]
    ;   SearchWarnings = []
    ),
    append(NoteWarnings, SearchWarnings, Warnings).

note_warning(Note, Warning) :-
    dict_pairs(Note, _, Pairs0),
    select(note-Code, Pairs0, Rest),
    dict_pairs(Warning, _, [code-Code|Rest]).

simulation_flag(Body, Simulation) :-
    (   get_dict(request, Body, Req), is_dict(Req), get_dict(simulation, Req, S), memberchk(S, [true, false])
    ->  Simulation = S
    ;   Simulation = false
    ).