% HTTP-facing part of POST /service/schedule (AI07.6): request body -> status + JSON body.
% No HTTP code here, so the mapping is tested without a server.
%
% schedule_response(+Input, -Status, -Body)
%   Input  the parsed JSON body (a dict) or the atom invalid_body when it is not a JSON object
%   200    the plan of docs/flows/ai-preparation-scheduling/schedule-contract.md (status "ok")
%   400    VALIDATION_ERROR   body is not {request, snapshot}, or the algorithm / its parameters
%                             are invalid; details = [{field, type, message}] (as the other routes)
%   422    AI_INVALID_DATA    the snapshot or the resulting instance is invalid or incomplete;
%                             details = {kind: snapshot|instance, problems: [...]}
%   422    AI_SEARCH_BUDGET_EXHAUSTED  the exhaustive search evaluated nothing in the time limit
% An internal inconsistency (the checker rejected the schedule) is an error(...) for the caller to
% turn into a 500: it must never be presented as a plan.
%
% Values sent by the client are never repeated in a message.

:- module(schedule_api, [schedule_response/3, schedule_label/2]).

:- use_module(library(apply)).
:- use_module(library(lists)).
:- use_module(schedule_plan).

schedule_response(invalid_body, 400, Body) :- !,
    detail("", "object.base", "\"value\" must be of type object", D),
    validation_error([D], Body).
schedule_response(Input, Status, Body) :-
    shape_details(Input, Details),
    (   Details \== []
    ->  Status = 400, validation_error(Details, Body)
    ;   catch(( plan_schedule(Input, Result), Status = 200, Body = Result ),
              schedule_error(Error),
              schedule_error_response(Error, Status, Body))
    ).

%! schedule_label(+Input, -Label) is det.  Algorithm name for the console line ("" when unknown).
schedule_label(Input, Label) :-
    (   is_dict(Input), get_dict(request, Input, R), is_dict(R),
        get_dict(algorithm, R, A), is_dict(A), get_dict(name, A, N), string(N)
    ->  Label = N
    ;   Label = ""
    ).

% --- shape ----------------------------------------------------------------------------------

shape_details(Input, Details) :-
    part_detail(Input, request, "request", D1),
    part_detail(Input, snapshot, "snapshot", D2),
    append(D1, D2, Details).

part_detail(Input, Key, Field, Details) :-
    (   get_dict(Key, Input, V)
    ->  (   is_dict(V) -> Details = []
        ;   format(string(M), "\"~w\" must be of type object", [Field]),
            detail(Field, "object.base", M, D), Details = [D] )
    ;   format(string(M), "\"~w\" is required", [Field]),
        detail(Field, "any.required", M, D), Details = [D]
    ).

% --- errors ---------------------------------------------------------------------------------

schedule_error_response(invalid_algorithm(Problems), 400, Body) :- !,
    maplist(algorithm_detail, Problems, Details),
    validation_error(Details, Body).
schedule_error_response(invalid_snapshot(Problems), 422, Body) :- !,
    invalid_data(snapshot, Problems, Body).
schedule_error_response(invalid_instance(Problems), 422, Body) :- !,
    invalid_data(instance, Problems, Body).
schedule_error_response(invalid_replan(Problems), 422, Body) :- !,     % AI08
    invalid_data(replan, Problems, Body).
schedule_error_response(search_budget_exhausted(Seconds), 422, Body) :- !,
    error_body(422, "AI_SEARCH_BUDGET_EXHAUSTED",
               "The search did not evaluate any sequence within the time limit.",
               _{timeLimitSeconds: Seconds}, Body).
schedule_error_response(Error, _, _) :-
    throw(error(unexpected_schedule_error(Error), _)).

invalid_data(Kind, Problems, Body) :-
    maplist(problem_json, Problems, Json),
    atom_string(Kind, KindText),
    error_body(422, "AI_INVALID_DATA",
               "The data needed for the calculation is invalid or incomplete.",
               _{kind: KindText, problems: Json}, Body).

algorithm_detail(missing_field(Path), D) :- !,
    atomic_list_concat(Path, '.', Field0), atom_string(Field0, Field),
    format(string(M), "\"~w\" is required", [Field]),
    detail(Field, "any.required", M, D).
algorithm_detail(unknown_algorithm(_, Supported), D) :- !,
    atomic_list_concat(Supported, ', ', List),
    format(string(M), "\"request.algorithm.name\" must be one of [~w]", [List]),
    detail("request.algorithm.name", "any.only", M, D).
algorithm_detail(unexpected_parameters(_), D) :- !,
    detail("request.algorithm.parameters", "object.unknown",
           "\"request.algorithm.parameters\" has parameters that this algorithm does not accept", D).
algorithm_detail(parameters_not_an_object, D) :- !,
    detail("request.algorithm.parameters", "object.base",
           "\"request.algorithm.parameters\" must be of type object", D).
algorithm_detail(invalid_parameter(Name, _, integer_between(Min, Max)), D) :- !,
    format(string(Field), "request.algorithm.parameters.~w", [Name]),
    format(string(M), "\"~w\" must be an integer between ~w and ~w", [Field, Min, Max]),
    detail(Field, "number.range", M, D).
algorithm_detail(invalid_parameter(Name, _, between(Min, Max)), D) :- !,
    format(string(Field), "request.algorithm.parameters.~w", [Name]),
    format(string(M), "\"~w\" must be a number between ~w and ~w", [Field, Min, Max]),
    detail(Field, "number.range", M, D).
algorithm_detail(_, D) :-
    detail("request.algorithm", "any.invalid", "\"request.algorithm\" is invalid", D).

% problem_json(+Term, -Json): a validation problem (Prolog term) as JSON, without losing its parts:
% foo(a, [b]) -> {"code": "foo", "arguments": ["a", ["b"]]}
problem_json(T, J) :- is_dict(T), !, J = T.
problem_json(T, J) :- is_list(T), !, maplist(problem_json, T, J).
problem_json(T, J) :- ( number(T) ; string(T) ), !, J = T.
problem_json(T, J) :- atom(T), !, atom_string(T, J).
problem_json(T, _{code: Code, arguments: Args}) :-
    compound_name_arguments(T, Name, As),
    atom_string(Name, Code),
    maplist(problem_json, As, Args).

detail(Field, Type, Message, _{field: Field, type: Type, message: Message}).

validation_error(Details, Body) :-
    error_body(400, "VALIDATION_ERROR", "Validation failed.", Details, Body).

error_body(Status, Code, Message, Details,
           _{error: _{status: Status, code: Code, message: Message, details: Details}}).
