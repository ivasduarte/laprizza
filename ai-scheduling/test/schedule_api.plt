:- use_module(library(plunit)).
:- use_module(schedule_example).
:- use_module(library(http/json)).
:- use_module('../schedule_api').

body(Body) :-
    shared_example(Doc),
    Body = _{ request: Doc.request, snapshot: Doc.snapshot }.

error_of(Body, Code, Details) :- E = Body.error, Code = E.code, Details = E.details.

:- begin_tests(schedule_response).

test(a_valid_request_is_a_plan) :-
    body(B), schedule_response(B, Status, R),
    assertion(Status == 200),
    assertion(R.status == "ok"),
    assertion(R.objective.totalWaitingSeconds == 439).

test(body_that_is_not_an_object) :-
    schedule_response(invalid_body, Status, R),
    assertion(Status == 400),
    error_of(R, Code, [D]), assertion(Code == "VALIDATION_ERROR"),
    assertion(D.type == "object.base").

test(request_and_snapshot_are_required) :-
    schedule_response(_{}, Status, R),
    assertion(Status == 400),
    error_of(R, _, Ds),
    findall(F, ( member(D, Ds), F = D.field ), Fields),
    assertion(Fields == ["request", "snapshot"]).

test(request_must_be_an_object) :-
    body(B0), B = B0.put(request, "x"),
    schedule_response(B, Status, R),
    assertion(Status == 400),
    error_of(R, _, [D]),
    assertion(D.field == "request"), assertion(D.type == "object.base").

test(unknown_algorithm_is_a_validation_error) :-
    body(B0), B = B0.put(request/algorithm, _{ name: "magic", parameters: _{} }),
    schedule_response(B, Status, R),
    assertion(Status == 400),
    error_of(R, _, [D]),
    assertion(D.field == "request.algorithm.name"), assertion(D.type == "any.only"),
    assertion(\+ sub_string(D.message, _, _, _, "magic")).       % never repeats the value sent

test(time_limit_out_of_range) :-
    body(B0), B = B0.put(request/algorithm, _{ name: "exhaustive", parameters: _{ timeLimitSeconds: 99999 } }),
    schedule_response(B, Status, R),
    assertion(Status == 400),
    error_of(R, _, [D]),
    assertion(D.field == "request.algorithm.parameters.timeLimitSeconds"),
    assertion(D.type == "number.range"),
    assertion(\+ sub_string(D.message, _, _, _, "99999")).

test(evaluation_budget_out_of_range) :-
    body(B0),
    B = B0.put(request/algorithm, _{ name: "insertion-local-search", parameters: _{ maxEvaluations: 7654321 } }),
    schedule_response(B, Status, R),
    assertion(Status == 400),
    error_of(R, _, [D]),
    assertion(D.field == "request.algorithm.parameters.maxEvaluations"),
    assertion(D.type == "number.range"),
    assertion(\+ sub_string(D.message, _, _, _, "7654321")).

test(parameters_must_be_an_object) :-
    body(B0), B = B0.put(request/algorithm, _{ name: "constructive", parameters: "halt" }),
    schedule_response(B, Status, R),
    assertion(Status == 400),
    error_of(R, _, [D]),
    assertion(D.field == "request.algorithm.parameters"), assertion(D.type == "object.base").

% Work that no oven will ever cook is an infeasible plan (200, feasible false), not an error.
test(infeasible_is_different_from_every_error) :-
    body(B0),
    findall(_{ id: Id, resourceId: Id, available: false, reason: "t",
               effectiveAt: "2026-12-10T09:00:00+00:00" },
            ( member(O, B0.snapshot.kitchenConfiguration.operationalResources),
              get_dict(type, O, "OVEN"), get_dict(id, O, Id) ), Overrides),
    B1 = B0.put(snapshot/kitchenConfiguration/resourceAvailabilityOverrides, Overrides),
    forall(member(Name, ["constructive", "insertion-local-search", "best-of-both"]),
           ( B = B1.put(request/algorithm, _{ name: Name, parameters: _{} }),
             schedule_response(B, Status, R),
             assertion(Status == 200),
             assertion(R.diagnostics.feasible == false),
             assertion(R.diagnostics.blocked = [_|_]) )).

test(missing_algorithm_name) :-
    body(B0), B = B0.put(request/algorithm, _{}),
    schedule_response(B, Status, R),
    assertion(Status == 400),
    error_of(R, _, [D]),
    assertion(D.field == "request.algorithm.name"), assertion(D.type == "any.required").

test(invalid_snapshot_is_422_with_every_problem) :-
    body(B0), B = B0.put(snapshot/kitchenConfiguration/activeRuleVersion, null),
    schedule_response(B, Status, R),
    assertion(Status == 422),
    error_of(R, Code, Details),
    assertion(Code == "AI_INVALID_DATA"),
    assertion(Details.kind == "snapshot"),
    findall(C, ( member(P, Details.problems), C = P.code ), Codes),
    assertion(memberchk("missing_field", Codes)).

test(nested_problems_keep_their_parts) :-
    body(B0),
    Pizzas0 = B0.snapshot.queue.pizzas, Pizzas0 = [P0|Rest],
    B = B0.put(snapshot/queue/pizzas, [P0.put(sizeId, "size-xl")|Rest]),
    schedule_response(B, 422, R),
    error_of(R, _, Details),
    Details.problems = [Problem],
    assertion(Problem.code == "pizza_timing"),
    Problem.arguments = [PizzaId, Inner],
    assertion(PizzaId == "ord-0000-0-0"),
    assertion(Inner.code == "missing_size_rule"),
    assertion(Inner.arguments == ["size-xl"]).

% AI08 (#561): unavailable employees give blocked work; a kitchen without employees is invalid.
test(invalid_instance_is_422) :-
    body(B0),
    exclude([R]>>get_dict(type, R, "ASSEMBLY_EMPLOYEE"),
            B0.snapshot.kitchenConfiguration.operationalResources, Rs),
    B = B0.put(snapshot/kitchenConfiguration/operationalResources, Rs),
    schedule_response(B, Status, R),
    assertion(Status == 422),
    error_of(R, Code, Details),
    assertion(Code == "AI_INVALID_DATA"),
    assertion(Details.kind == "instance"),
    assertion(Details.problems == ["no_employees"]).

test(label_is_the_algorithm_name) :-
    body(B), schedule_label(B, L1), assertion(L1 == "baseline"),
    schedule_label(invalid_body, L2), assertion(L2 == ""),
    schedule_label(_{ request: _{} }, L3), assertion(L3 == "").

:- end_tests(schedule_response).
