% Tests of POST /service/schedule (AI07.6) over HTTP: service key, body validation, plan and errors.
% No back end is involved. How to run:  swipl -q -g run_tests -t halt test/schedule_service.plt

:- use_module(library(plunit)).
:- use_module(schedule_example).
:- use_module(library(http/json)).
:- use_module(library(http/thread_httpd)).
:- use_module(library(http/http_dispatch)).
:- use_module(library(http/http_json)).
:- use_module(library(http/http_open)).
:- use_module('../server').

service_key("test-service-key-0123456789abcdef0123456789").

:- dynamic test_port/1.

start_ai :-
    service_key(Key), setenv('AI_SERVICE_KEY', Key),
    http_server(http_dispatch, [port('127.0.0.1':Port)]),
    retractall(test_port(_)), assertz(test_port(Port)).

stop_ai :-
    test_port(Port), http_stop_server('127.0.0.1':Port, []),
    setenv('AI_SERVICE_KEY', '').

% post_schedule(+Method, +KeyOption, +Body, -Status, -Reply). KeyOption: key(K) | no_key
post_schedule(Method, KeyOption, Body, Status, Reply) :-
    test_port(Port),
    format(atom(Url), 'http://127.0.0.1:~w/service/schedule', [Port]),
    ( KeyOption = key(K) -> Headers = [request_header('X-Api-Key' = K)] ; Headers = [] ),
    (   Body = raw(Text) -> Post = post(atom('application/json', Text)) ; Post = post(json(Body)) ),
    (   Method == post -> Options = [Post|Headers] ; Options = Headers ),
    setup_call_cleanup(
        http_open(Url, In, [method(Method), status_code(Status)|Options]),
        read_string(In, _, Answer),
        close(In)),
    (   catch(atom_json_dict(Answer, Reply0, []), _, fail) -> Reply = Reply0 ; Reply = Answer ).

valid_body(Body) :-
    shared_example(Doc),
    Body = _{ request: Doc.request, snapshot: Doc.snapshot }.

error_code(Reply, Code) :- get_dict(error, Reply, E), get_dict(code, E, Code).

:- begin_tests(schedule_route, [setup(start_ai), cleanup(stop_ai)]).

test(a_valid_request_gets_the_plan) :-
    service_key(K), valid_body(B),
    post_schedule(post, key(K), B, 200, R),
    get_dict(status, R, "ok"),
    get_dict(objective, R, O),
    get_dict(totalWaitingSeconds, O, 439),
    get_dict(totalReadinessGapSeconds, O, 52),
    get_dict(dispatchSequence, R,
             ["ord-0000-0-0", "ord-0000-1-0", "ord-0001-0-0", "ord-0001-1-0", "ord-0002-0-0"]),
    get_dict(planOrigin, R, "2026-12-10T10:00:00+00:00").

test(the_plan_is_the_hand_calculated_one_of_the_shared_example) :-
    % the same JSON the back end, the SPA and the viewer documentation share
    service_key(K), valid_body(B),
    post_schedule(post, key(K), B, 200, R),
    shared_example(Doc),
    get_dict(activities, R, A1), get_dict(activities, Doc.result, A2),
    get_dict(tables, R, T1), get_dict(tables, Doc.result, T2),
    json_text(A1, TA1), json_text(A2, TA2), json_text(T1, TT1), json_text(T2, TT2),
    assertion(TA1 == TA2),
    assertion(TT1 == TT2).

% Key order is not significant: compare sorted pairs recursively.
json_text(Value, Norm) :- norm(Value, Norm).
norm(Dict, d(Pairs)) :- is_dict(Dict), !,
    dict_pairs(Dict, _, Ps), findall(K-N, ( member(K-V, Ps), norm(V, N) ), Pairs0), msort(Pairs0, Pairs).
norm(List, Ns) :- is_list(List), !, maplist(norm, List, Ns).
norm(X, S) :- ( atom(X) ; string(X) ), !, text_to_string(X, S).
norm(X, X).

test(without_key_is_401) :-
    valid_body(B),
    post_schedule(post, no_key, B, 401, R),
    error_code(R, "SERVICE_UNAUTHORIZED").

test(wrong_key_is_401) :-
    valid_body(B),
    post_schedule(post, key("not-the-key-not-the-key-not-the-key-0000"), B, 401, R),
    error_code(R, "SERVICE_UNAUTHORIZED").

test(get_is_405) :-
    service_key(K),
    post_schedule(get, key(K), none, 405, _).

test(malformed_json_is_400) :-
    service_key(K),
    post_schedule(post, key(K), raw("{not json"), 400, R),
    error_code(R, "VALIDATION_ERROR").

test(unknown_algorithm_is_400) :-
    service_key(K), valid_body(B0),
    B = B0.put(request/algorithm, _{ name: "magic", parameters: _{} }),
    post_schedule(post, key(K), B, 400, R),
    error_code(R, "VALIDATION_ERROR").

test(invalid_snapshot_is_422_not_500) :-
    service_key(K), valid_body(B0),
    B = B0.put(snapshot/kitchenConfiguration/activeRuleVersion, null),
    post_schedule(post, key(K), B, 422, R),
    error_code(R, "AI_INVALID_DATA").

test(exhaustive_is_selectable_over_http) :-
    service_key(K), valid_body(B0),
    B = B0.put(request/algorithm, _{ name: "exhaustive", parameters: _{ timeLimitSeconds: 5 } }),
    post_schedule(post, key(K), B, 200, R),
    get_dict(objective, R, O), get_dict(totalWaitingSeconds, O, 427),
    get_dict(algorithm, R, A), get_dict(search, A, S), get_dict(status, S, "complete").

test(heuristics_are_selectable_over_http) :-
    service_key(K), valid_body(B0),
    forall(member(Name, ["constructive", "insertion-local-search", "best-of-both"]),
           ( B = B0.put(request/algorithm, _{ name: Name, parameters: _{} }),
             post_schedule(post, key(K), B, 200, R),
             get_dict(algorithm, R, A), get_dict(name, A, Got), assertion(Got == Name),
             get_dict(search, A, S), get_dict(status, S, Status), assertion(string(Status)) )).

:- end_tests(schedule_route).
