% Independent validator of schedules (AI12.11).
%
% It reads only the JSON that goes in and out of the AI service: the request (planOrigin, snapshot)
% and the result. It imports no other file of the project, on purpose: the decoder, the model, the
% snapshot reader and check_schedule/3 are what is being checked, so a mistake there cannot hide
% itself here. The rules come from the scheduling contract and are calculated in another way: there
% are no calendars, the usable capacity of a resource is read from the overrides at each moment.
%
% validate_schedule(+Body, +Result, -Violations): [] when the plan is valid. Every violation is
% reported, none stops the others:
%   coverage      pizza_missing(P), pizza_repeated(P), pizza_unknown(P), wrong_group(P),
%                 wrong_dispatch_sequence, malformed_activity(Position)
%   durations     wrong_duration(P, Activity)
%   precedence    before_release(P), cooking_before_assembly_end(P), cooking_in_the_past(P)
%   resources     unknown_resource(P, R), unknown_slot(P, Oven, Slot),
%                 resource_unavailable(P, R, Offset), overlap(R, Slot, P1, P2)
%   started work  started_work_changed(P, Activity), wrong_state(P, Activity)
%   blocked work  blocked_without_reason(P), blocked_with_activity(P), wrong_feasible
%   values        table_missing(G), table_unknown(G), wrong_table(G, Field), wrong_objective(Field),
%                 deadline_missed(G)
%
% Slot K of an oven needs K usable slots during the whole cooking, and two pizzas never share a
% slot, so an oven never has more planned pizzas than its capacity. Work already started is a fact:
% it must be kept as it was, but it is not checked against the availability.
%
% Not checked: if the plan is good (that is the objective), and how a protected deadline was
% calculated (it needs the decoder); only that the table finishes in time.
%
% One file with request, snapshot and result, from ai-scheduling/ (exit code 1 when it is not valid):
%   swipl -g "validate_file('fixtures/schedule-example.json')" -t halt schedule_validator.pl

:- module(schedule_validator, [validate_schedule/3, validate_file/1]).

:- use_module(library(aggregate)).
:- use_module(library(apply)).
:- use_module(library(http/json)).
:- use_module(library(lists)).

validate_file(File) :-
    setup_call_cleanup(open(File, read, In, [encoding(utf8)]), json_read_dict(In, Doc), close(In)),
    validate_schedule(Doc, Doc.result, Violations),
    (   Violations == []
    ->  format("valid~n")
    ;   forall(member(V, Violations), format("~q~n", [V])),
        fail
    ).

validate_schedule(Body, Result, Violations) :-
    epoch(Body.request.planOrigin, Origin),
    Snapshot = Body.snapshot,
    maplist(pizza_facts(Origin, Snapshot), Snapshot.queue.pizzas, Pizzas),
    maplist(resource_facts(Origin, Snapshot.kitchenConfiguration),
            Snapshot.kitchenConfiguration.operationalResources, Resources),
    findall(I-A, ( nth1(I, Result.activities, D), activity_facts(D, A) ), Numbered),
    findall(A, member(_-A, Numbered), Activities),
    blocked_facts(Result, Blocked),
    findall(V,
            (   nth1(I, Result.activities, _), \+ memberchk(I-_, Numbered), V = malformed_activity(I)
            ;   coverage(Pizzas, Activities, Blocked, Result, V)
            ;   member(A, Activities), member(P, Pizzas), P.id == A.id,
                activity_violation(P, A, Resources, V)
            ;   overlap(Activities, V)
            ;   blocked_violation(Blocked, Activities, Resources, Result, V)
            ;   table_violation(Origin, Snapshot.queue.groups, Pizzas, Activities, Blocked, Result, V)
            ;   objective_violation(Activities, Blocked, Result, V)
            ),
            Found),
    sort(Found, Violations).

% ---------------------------------------------------------------------------------------------
% Facts read from the JSON (ids as atoms, times as seconds from the plan origin, not rounded)
% ---------------------------------------------------------------------------------------------

pizza_facts(Origin, Snapshot, D, pizza{ id: Id, group: Group, release: Release, assembly: Assembly,
                                        cooking: Cooking, started: Started }) :-
    atom_of(D.id, Id), atom_of(D.groupId, Group),
    offset(Origin, D.releaseAt, Release),
    member(Rule, Snapshot.kitchenConfiguration.activeRuleVersion.sizeRules),
    atom_of(Rule.pizzaSizeId, Size), atom_of(D.sizeId, Size), !,
    rule_seconds(Rule, D.components, Assembly, Cooking),
    (   value(D, status, S) -> atom_of(S, Status) ; Status = 'QUEUED' ),
    (   Status \== 'QUEUED', value(D, execution, X)
    ->  started_facts(Origin, X, Assembly, Cooking, Started)
    ;   Started = started{ assembly: none, cooking: none }
    ).

% The timing rules of the statement, from the components of the pizza.
rule_seconds(Rule, Components, Assembly, Cooking) :-
    findall(Role-C, ( member(C, Components), atom_of(C.role, Role) ), Entries),
    memberchk('DOUGH'-Dough, Entries),
    Units = Dough.stockUnits,
    aggregate_all(count, member('SAUCE'-_, Entries), Sauces),
    aggregate_all(count, member('TOPPING'-_, Entries), Toppings),
    aggregate_all(count, member('CHEESE'-_, Entries), Cheeses),
    A = Rule.assemblyRule, C = Rule.cookingRule,
    (   Sauces > 0 -> Sauce is A.sauceBaseSeconds + A.saucePerDoughUnitSeconds * Units ; Sauce = 0 ),
    Assembly is A.doughBaseSeconds + A.doughPerUnitSeconds * Units + Sauce
                + A.perToppingOrCheeseEntrySeconds * (Toppings + Cheeses),
    Cooking is C.baseDurationSeconds + C.perDoughUnitSeconds * (Units - 1)
               + C.perToppingEntrySeconds * Toppings.

% Started work as the result must show it: act(Resource, Slot, Start, End, State). Starts are rounded
% down and ends up. An open activity ends after its calculated duration, never before the origin.
started_facts(Origin, X, Assembly, Cooking, started{ assembly: A, cooking: C }) :-
    started_activity(Origin, X.assembly, employeeId, Assembly, A),
    A = act(_, _, _, AssemblyEnd, _),
    (   value(X, cooking, CD)
    ->  started_activity(Origin, CD, ovenId, Cooking, act(O, Slot, S0, E0, State)),
        S is max(S0, AssemblyEnd),
        (   State == completed -> E is max(E0, S + 1) ; E = E0 ),
        C = act(O, Slot, S, E, State)
    ;   C = none
    ).

started_activity(Origin, D, Key, Duration, act(Resource, Slot, Start, End, State)) :-
    get_dict(Key, D, R), atom_of(R, Resource),
    (   value(D, slot, Slot) -> true ; Slot = 1 ),
    offset(Origin, D.startedAt, S), Start is floor(S),
    (   value(D, endedAt, Ended)
    ->  offset(Origin, Ended, E), End is ceiling(E), State = completed
    ;   End is max(0, ceiling(S + Duration)), State = in_progress
    ).

% resource{id, type, slots, now, changes, limits}: slots of the oven, usable slots without overrides,
% changes At-Usable in time order and limits limit(From, To, Usable).
resource_facts(Origin, Kitchen, R, resource{ id: Id, type: Type, slots: Slots, now: Now,
                                             changes: Changes, limits: Limits }) :-
    atom_of(R.id, Id), atom_of(R.type, Type),
    (   Type == 'OVEN' -> Slots = R.capacity ; Slots = 1 ),
    (   value(R, availability, false) -> Now = 0 ; Now = Slots ),
    (   value(Kitchen, resourceAvailabilityOverrides, All) -> true ; All = [] ),
    findall(O, ( member(O, All), atom_of(O.resourceId, Id) ), Overrides),
    findall(At-Usable, ( member(O, Overrides), value(O, effectiveAt, T), offset(Origin, T, At),
                         override_usable(O, Slots, Usable) ), Changes0),
    keysort(Changes0, Changes),
    findall(limit(From, To, Usable),
            ( member(O, Overrides), value(O, startAt, T1), value(O, endAt, T2),
              offset(Origin, T1, From), offset(Origin, T2, To), override_usable(O, Slots, Usable) ),
            Limits).

override_usable(O, Slots, Usable) :-
    (   O.available == false -> Usable = 0
    ;   value(O, effectiveCapacity, C) -> Usable = C
    ;   Usable = Slots
    ).

% usable_at(+Resource, +Time, -Usable): the last change in force, then the lowest limit.
usable_at(R, Time, Usable) :-
    findall(U, ( member(At-U, R.changes), At =< Time ), Us),
    (   last(Us, Base) -> true ; Base = R.now ),
    findall(U, ( member(limit(From, To, U), R.limits), From =< Time, Time < To ), Ls),
    min_list([Base|Ls], Usable).

activity_facts(D, activity{ id: Id, group: Group, assembly: A, cooking: C }) :-
    is_dict(D), value(D, pizzaId, Id0), atom_of(Id0, Id), value(D, groupId, G0), atom_of(G0, Group),
    value(D, assembly, AD), planned_part(AD, employeeId, A),
    value(D, cooking, CD), planned_part(CD, ovenId, C).

planned_part(D, Key, part{ resource: R, slot: Slot, start: S, end: E, duration: Length, state: State }) :-
    value(D, Key, R0), atom_of(R0, R),
    (   Key == ovenId -> value(D, slot, Slot), integer(Slot) ; Slot = 1 ),
    value(D, startOffset, S), integer(S), value(D, endOffset, E), integer(E),
    value(D, duration, Length),
    value(D, state, State0), atom_of(State0, State).

blocked_facts(Result, Blocked) :-
    (   value(Result.diagnostics, blocked, Ds) -> true ; Ds = [] ),
    findall(blocked(P, G, Activity),
            ( member(D, Ds), atom_of(D.pizzaId, P), atom_of(D.groupId, G), atom_of(D.activity, Activity) ),
            Blocked).

% ---------------------------------------------------------------------------------------------
% Rules: each one is true once for every violation
% ---------------------------------------------------------------------------------------------

coverage(Pizzas, Activities, Blocked, _, V) :-
    member(P, Pizzas), Id = P.id,
    findall(A, ( member(A, Activities), A.id == Id ), Mine),
    (   Mine = [], \+ memberchk(blocked(Id, _, _), Blocked), V = pizza_missing(Id)
    ;   Mine = [_, _|_], V = pizza_repeated(Id)
    ;   member(A, Mine), A.group \== P.group, V = wrong_group(Id)
    ).
coverage(Pizzas, Activities, Blocked, _, pizza_unknown(Id)) :-
    (   member(A, Activities), Id = A.id ; member(blocked(Id, _, _), Blocked) ),
    \+ ( member(P, Pizzas), P.id == Id ).
coverage(_, Activities, _, Result, wrong_dispatch_sequence) :-
    maplist(atom_of, Result.dispatchSequence, Sequence), msort(Sequence, Sorted),
    findall(Id, ( member(A, Activities), Id = A.id ), Ids0), msort(Ids0, Ids),
    Sorted \== Ids.

activity_violation(P, A, Resources, V) :-
    part_violation(assembly, 'ASSEMBLY_EMPLOYEE', P, A.assembly, Resources, V).
activity_violation(P, A, Resources, V) :-
    part_violation(cooking, 'OVEN', P, A.cooking, Resources, V).
activity_violation(P, A, _, before_release(P.id)) :-
    P.started.assembly == none, S = A.assembly.start,
    ( S < 0 ; S < P.release ), !.
activity_violation(P, A, _, cooking_before_assembly_end(P.id)) :- A.cooking.start < A.assembly.end.
activity_violation(P, A, _, cooking_in_the_past(P.id)) :- P.started.cooking == none, A.cooking.start < 0.

% part_violation(+Activity, +ResourceType, +Pizza, +Part, +Resources, -Violation)
part_violation(Activity, _, P, X, _, wrong_duration(P.id, Activity)) :- X.duration =\= X.end - X.start.
part_violation(Activity, _, P, X, _, V) :-
    get_dict(Activity, P.started, act(R, Slot, S, E, State)),
    (   [X.resource, X.slot, X.start, X.end] \== [R, Slot, S, E], V = started_work_changed(P.id, Activity)
    ;   X.state \== State, V = wrong_state(P.id, Activity)
    ).
part_violation(Activity, Type, P, X, Resources, V) :-
    get_dict(Activity, P.started, none),
    (   X.state \== planned, V = wrong_state(P.id, Activity)
    ;   get_dict(Activity, P, Seconds), X.end - X.start =\= Seconds, V = wrong_duration(P.id, Activity)
    ;   planned_resource(Type, P.id, X, Resources, V)
    ).

planned_resource(Type, Id, X, Resources, V) :-
    (   member(R, Resources), R.id == X.resource, R.type == Type
    ->  (   ( X.slot < 1 ; X.slot > R.slots )
        ->  V = unknown_slot(Id, X.resource, X.slot)
        ;   unusable_moment(R, X, At), V = resource_unavailable(Id, X.resource, At)
        )
    ;   V = unknown_resource(Id, X.resource)
    ).

% The usable slots only change when an override starts or ends, so these moments are enough.
unusable_moment(R, X, Second) :-
    findall(T, ( T = X.start ; member(T-_, R.changes) ; member(limit(T, _, _), R.limits) ), Ts0),
    sort(Ts0, Ts),
    member(At, Ts), At >= X.start, At < X.end,
    usable_at(R, At, Usable), Usable < X.slot, !,
    Second is floor(At).

% Two started activities may overlap (real times, rounded outwards); a planned one never does.
overlap(Activities, overlap(R, Slot, P1, P2)) :-
    member(Kind, [assembly, cooking]),
    findall(Use, ( member(A, Activities), get_dict(Kind, A, X),
                   Use = use(X.resource, X.slot, X.start, X.end, X.state, A.id) ), Uses0),
    msort(Uses0, Uses),
    append(_, [use(R, Slot, S1, E1, State1, P1)|Later], Uses),
    member(use(R, Slot, S2, E2, State2, P2), Later),
    S1 < E2, S2 < E1,
    once(( State1 == planned ; State2 == planned )).

% Blocked work needs every resource of its type unusable after the last change.
blocked_violation(Blocked, Activities, _, _, blocked_with_activity(P)) :-
    member(blocked(P, _, _), Blocked), once(( member(A, Activities), A.id == P )).
blocked_violation(Blocked, _, Resources, _, blocked_without_reason(P)) :-
    member(blocked(P, _, Activity), Blocked),
    (   Activity == assembly -> Type = 'ASSEMBLY_EMPLOYEE' ; Type = 'OVEN' ),
    once(( member(R, Resources), R.type == Type,
           ( last(R.changes, _-Usable) -> true ; Usable = R.now ), Usable > 0 )).
blocked_violation(Blocked, _, _, Result, wrong_feasible) :-
    (   Blocked == [] -> Expected = true ; Expected = false ),
    Result.diagnostics.feasible \== Expected.

% The values of each table, calculated again from the activities.
table_violation(_, _, Pizzas, _, _, Result, table_unknown(G)) :-
    member(T, Result.tables), atom_of(T.groupId, G), \+ ( member(P, Pizzas), P.group == G ).
table_violation(Origin, Groups, Pizzas, Activities, Blocked, Result, V) :-
    member(D, Groups), atom_of(D.id, G), once(( member(P, Pizzas), P.group == G )),
    (   member(T, Result.tables), atom_of(T.groupId, G)
    ->  offset(Origin, D.confirmedAt, C), Confirmed is floor(C),
        aggregate_all(count, ( member(P, Pizzas), P.group == G,
                              P.started.cooking = act(_, _, _, _, completed) ), Completed),
        ready_values(G, Confirmed, Activities, Blocked, First, Last, Waiting, Gap),
        (   member(Field-Expected, [ confirmedOffset-Confirmed, firstReadyOffset-First,
                                     lastReadyOffset-Last, waitingSeconds-Waiting,
                                     readinessGapSeconds-Gap, completedPizzas-Completed ]),
            \+ get_dict(Field, T, Expected),
            V = wrong_table(G, Field)
        ;   value(T, protectedDeadlineOffset, Deadline), integer(Last), Last > Deadline,
            V = deadline_missed(G)
        )
    ;   V = table_missing(G)
    ).

ready_values(G, _, _, Blocked, null, null, null, null) :- memberchk(blocked(_, G, _), Blocked), !.
ready_values(G, Confirmed, Activities, _, First, Last, Waiting, Gap) :-
    findall(E, ( member(A, Activities), A.group == G, E = A.cooking.end ), Ends),
    (   Ends == [] -> First = null, Last = null, Waiting = null, Gap = null
    ;   min_list(Ends, First), max_list(Ends, Last),
        Waiting is Last - Confirmed, Gap is Last - First
    ).

objective_violation(Activities, Blocked, Result, wrong_objective(Field)) :-
    (   Blocked == [], Activities \== []
    ->  aggregate_all(sum(W), ( member(T, Result.tables), W = T.waitingSeconds, integer(W) ), Waiting),
        aggregate_all(sum(W), ( member(T, Result.tables), W = T.readinessGapSeconds, integer(W) ), Gap),
        aggregate_all(max(E), ( member(A, Activities), E = A.cooking.end ), Finish)
    ;   Waiting = null, Gap = null, Finish = null
    ),
    member(Field-Expected, [ totalWaitingSeconds-Waiting, totalReadinessGapSeconds-Gap,
                             planFinishSeconds-Finish ]),
    \+ get_dict(Field, Result.objective, Expected).

% ---------------------------------------------------------------------------------------------

% value(+Dict, +Key, ?Value): the value, when the key exists and is not null.
value(Dict, Key, Value) :- get_dict(Key, Dict, V), V \== null, Value = V.

atom_of(Text, Atom) :- atom_string(A, Text), Atom = A.

epoch(Text, Epoch) :- parse_time(Text, iso_8601, Epoch).

offset(Origin, Text, Offset) :- epoch(Text, E), Offset is E - Origin.
