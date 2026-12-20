% Scheduling request (back-end snapshot) -> scheduling instance (AI07.3).
%
% instance_from_request(+Body, -Instance, -Info)
%   Body     the request body of the contract: _{request: _{planOrigin}, snapshot: _{...}}
%   Instance instance(Groups, Pizzas, Employees, Ovens) of schedule_model.pl, all times in
%            integer seconds from planOrigin; ids are atoms
%   Info     _{planOrigin, snapshotId, kitchenConfigurationId, resourceConfigVersion, ruleVersion,
%              markers: [GroupId-Marker|null], excludedResources: [Id],
%              availabilityNotes: [_{resourceId, note[, seconds]}],
%              pizzaStates: [PizzaId-states(Assembly, Cooking)]   planned|in_progress|completed,
%              executionWarnings: [warning{code, pizzaId, ...}],  (AI08, contract 1.1)
%              releases: [PizzaId-ReleaseOffset]}  releaseAt - origin rounded up, not clamped
%                        (the plan clamps it to 0 only for work still to be planned)
%
% The snapshot is plain input: nothing is asserted, and nothing is written anywhere.
% Every problem is collected and reported together, never replaced by a default:
%   schedule_error(invalid_snapshot(Problems))  missing/invalid snapshot data
%   schedule_error(invalid_instance(Problems))  the resulting instance is not valid (schedule_model)
%
% Time rules (offsets are integer seconds, so sub-second values are rounded conservatively):
%   - a group's confirmation offset is rounded down and may be negative (it was confirmed before
%     the plan origin; the elapsed waiting is kept, never reset by planning);
%   - a pizza's release offset is rounded up and never earlier than 0: nothing can be planned in
%     the past, and a pizza released before the origin is available at the origin.
% Resource availability (BCK13 overrides) -> a calendar per employee / oven slot (AI08):
%   - effectiveAt overrides change the state from that instant on: the state at the origin is
%     the base resource plus the overrides already in force (the latest wins), then every future
%     override in time order. effectiveCapacity is the number of usable slots of an oven;
%   - a blocking interval (startAt/endAt) applies its state only inside the interval and only
%     restricts: available false = 0 slots, effectiveCapacity = that many slots, available true
%     without capacity changes nothing. Intervals that ended before the origin are history;
%   - slot K of an oven (an employee has one slot) is busy whenever fewer than K slots are usable.
%     Busy periods are rounded outwards (start down, end up), so a resource is never used while
%     it is unavailable; a period that never ends has End = inf;
%   - slots busy for ever from the origin are left out (capacity_reduced); a resource with none
%     left is excluded (unavailable); a busy period from the origin shared by every slot becomes
%     the "available from" of the resource (available_from); the other periods are reported as
%     unavailable_during. Nothing is ignored silently;
%   - when every resource of a type is unavailable at the origin, they are kept busy for ever
%     (still listed as excluded): the work that needs them is then reported as blocked work by
%     the planner (AI08), and planning never invents a resource. Only a kitchen without any
%     employee or oven at all is an invalid instance.
% The pizzas of the instance are in acceptance order (acceptanceSeq): that order is the baseline
% sequence and the input order of the exhaustive search. The back end gives every pizza its own
% sequence number, so a repeated one is bad data and is rejected, not tie-broken.
% Groups are keyed by their own id: the delivery marker is a label, so a reused marker never
% merges two orders.

:- module(schedule_snapshot, [instance_from_request/3]).

:- use_module(library(apply)).
:- use_module(library(lists)).
:- use_module(schedule_model).

instance_from_request(Body, instance(Groups, Pizzas, Employees, Ovens), Info) :-
    request_parts(Body, parts(OriginText, Origin, Kitchen, RuleVersion, GroupDicts, PizzaDicts)),
    resources(Kitchen, Origin, Employees, Ovens, Excluded, Notes, ResourceProblems),
    maplist(group_term(Origin), GroupDicts, Groups0, Markers, GroupProblems),
    maplist(pizza_term(Origin, RuleVersion), PizzaDicts, Works, PizzaProblems),
    maplist(acceptance_key, PizzaDicts, Works, Keyed, SeqProblems),
    keyed_in_acceptance_order(Keyed, Ordered),
    duplicate_sequences(Keyed, DuplicateProblems),
    split_work(Ordered, Pizzas, Fixed, States, OverrunWarnings),
    maplist(with_fixed(Fixed), Groups0, Groups),
    slot_problems(Kitchen, Fixed, SlotProblems),
    fixed_resource_warnings(Ordered, Employees, Ovens, Excluded, ResourceWarnings),
    append(OverrunWarnings, ResourceWarnings, ExecutionWarnings),
    append(GroupProblems, GroupProblemList),
    append(PizzaProblems, PizzaProblemList),
    append(SeqProblems, SeqProblemList),
    append([ResourceProblems, GroupProblemList, PizzaProblemList, SeqProblemList, DuplicateProblems,
            SlotProblems],
           Problems),
    (   Problems == []
    ->  true
    ;   throw(schedule_error(invalid_snapshot(Problems)))
    ),
    Instance = instance(Groups, Pizzas, Employees, Ovens),
    validate_instance(Instance),
    optional(Body.snapshot, [meta, snapshotId], SnapshotId),
    convlist(release_offset(Origin), PizzaDicts, Releases),
    optional(Kitchen, [id], KitchenId),
    optional(Kitchen, [resourceConfigVersion], ResourceVersion),
    optional(RuleVersion, [version], RuleVersionNumber),
    Info = _{ planOrigin: OriginText, snapshotId: SnapshotId,
              kitchenConfigurationId: KitchenId, resourceConfigVersion: ResourceVersion,
              ruleVersion: RuleVersionNumber, markers: Markers, excludedResources: Excluded,
              availabilityNotes: Notes, pizzaStates: States,
              executionWarnings: ExecutionWarnings, releases: Releases }.

% --- required parts -------------------------------------------------------------------------

request_parts(Body, parts(OriginText, Origin, Kitchen, RuleVersion, Groups, Pizzas)) :-
    required(Body, [request, planOrigin], OriginText, P1),
    required(Body, [snapshot, kitchenConfiguration], Kitchen, P2),
    required(Body, [snapshot, queue, groups], Groups, P3),
    required(Body, [snapshot, queue, pizzas], Pizzas, P4),
    required(Kitchen, [operationalResources], _, P5),
    required(Kitchen, [activeRuleVersion], RuleVersion, P6),
    required(Kitchen, [activeRuleVersion, sizeRules], _, P7),
    origin_epoch(OriginText, Origin, P8),
    lists_shape(Groups, groups, P9),
    lists_shape(Pizzas, pizzas, P10),
    versions_problems(Body, Kitchen, RuleVersion, P11),
    append([P1, P2, P3, P4, P5, P6, P7, P8, P9, P10, P11], Problems),
    (   Problems == []
    ->  true
    ;   throw(schedule_error(invalid_snapshot(Problems)))
    ).

% The result reports the versions it was calculated with: a snapshot without them is incomplete,
% it is not answered with null versions. Parts that are themselves missing are already reported.
versions_problems(Body, Kitchen, RuleVersion, Problems) :-
    findall(missing_field(Path),
            ( version_field(Path, Root, Subpath),
              version_root(Root, Body, Kitchen, RuleVersion, Dict),
              nonvar(Dict),
              \+ ( path_value(Dict, Subpath, V), V \== null ) ),
            Problems).

version_field([snapshot, meta, snapshotId], snapshot, [meta, snapshotId]).
version_field([snapshot, kitchenConfiguration, id], kitchen, [id]).
version_field([snapshot, kitchenConfiguration, resourceConfigVersion], kitchen, [resourceConfigVersion]).
version_field([snapshot, kitchenConfiguration, activeRuleVersion, version], rule, [version]).

version_root(snapshot, Body, _, _, Snapshot) :- ( path_value(Body, [snapshot], Snapshot) -> true ; true ).
version_root(kitchen, _, Kitchen, _, Kitchen).
version_root(rule, _, _, RuleVersion, RuleVersion).

required(Dict, Path, Value, Problems) :-
    (   path_value(Dict, Path, V), V \== null
    ->  Value = V, Problems = []
    ;   Problems = [missing_field(Path)]
    ).

optional(Dict, Path, Value) :-
    (   path_value(Dict, Path, V), V \== null -> Value = V ; Value = null ).

path_value(Value, [], Value).
path_value(Dict, [Key|Keys], Value) :-
    is_dict(Dict),
    get_dict(Key, Dict, Next),
    path_value(Next, Keys, Value).

lists_shape(Value, _, []) :- ( var(Value) ; is_list(Value) ), !.
lists_shape(_, Name, [not_a_list(Name)]).

origin_epoch(Text, Epoch, Problems) :-
    (   var(Text)                               % already reported as a missing field
    ->  Epoch = 0, Problems = []
    ;   epoch_of(Text, E)
    ->  Epoch = E, Problems = []
    ;   Epoch = 0, Problems = [invalid_plan_origin(Text)]
    ).

% The origin must say its timezone (Z or +hh:mm): a local time would make offsets ambiguous.
has_timezone(Text) :-
    text_to_string(Text, S),
    (   sub_string(S, _, 1, 0, "Z")
    ;   sub_string(S, _, 6, 0, Tail), sub_string(Tail, 0, 1, _, Sign), memberchk(Sign, ["+", "-"]),
        sub_string(Tail, 3, 1, _, ":")
    ), !.

% --- resources ------------------------------------------------------------------------------

resources(Kitchen, Origin, Employees, Ovens, Excluded, Notes, Problems) :-
    get_dict(operationalResources, Kitchen, Resources0),
    (   is_list(Resources0) -> Resources = Resources0 ; Resources = [] ),
    overrides(Kitchen, Origin, Overrides, OverrideProblems),
    maplist(resource_items(Overrides, Origin), Resources, ItemLists),
    append(ItemLists, Items),
    findall(E, member(employee(E), Items), Employees0),
    findall(E, member(blocked(employee(E)), Items), BlockedEmployees),
    findall(O, member(oven(O), Items), Ovens0),
    findall(O, member(blocked(oven(O)), Items), BlockedOvens),
    (   Employees0 == [] -> Employees = BlockedEmployees ; Employees = Employees0 ),
    (   Ovens0 == [] -> Ovens = BlockedOvens ; Ovens = Ovens0 ),
    findall(X, member(excluded(X), Items), Excluded),
    findall(N, member(note(N), Items), Notes),
    findall(P, member(problem(P), Items), ItemProblems),
    append(OverrideProblems, ItemProblems, Problems).

% resource_items(+Overrides, +Origin, +ResourceDict, -Items): employee(E) | oven(O) | excluded(Id)
% | note(Dict) | problem(P) | blocked(Term) (the resource busy for ever, used only when no
% resource of its type is usable). Resources of other types are ignored.
resource_items(_, _, R, [problem(malformed_resource(R))]) :- \+ is_dict(R), !.
resource_items(Overrides, Origin, R, Items) :-
    (   get_dict(type, R, Type), memberchk(Type, ["ASSEMBLY_EMPLOYEE", "OVEN"])
    ->  resource_id(R, Id),
        base_state(R, Type, Base),
        include(for_resource(Id), Overrides, Mine),
        resource_calendar(Base, Mine, Origin, Calendar),
        calendar_items(Type, Id, Base, Calendar, Items)
    ;   Items = []
    ).

resource_id(R, Id) :-
    (   get_dict(id, R, Id0) -> to_atom(Id0, Id) ; Id = '?' ).

% base_state(+Resource, +Type, -state(Available, Capacity)): capacity "missing" or invalid is
% passed on, validate_instance/1 reports it.
base_state(R, Type, state(Available, Capacity)) :-
    (   get_dict(availability, R, false) -> Available = false ; Available = true ),
    (   Type == "ASSEMBLY_EMPLOYEE" -> Capacity = 1
    ;   get_dict(capacity, R, Capacity0) -> Capacity = Capacity0
    ;   Capacity = missing
    ).

for_resource(Id, ov(Id, _, _, _, _)).

% resource_calendar(+Base, +Overrides, +Origin, -Calendar)
%   Calendar = invalid(Capacity)   the base capacity is not a positive integer: passed on as it
%                                  is, validate_instance/1 reports it
%            | slots(Periods)      Periods = one merged list of Start-End offsets per slot 1..N
resource_calendar(state(_, BaseCap), _, _, invalid(BaseCap)) :-
    \+ ( integer(BaseCap), BaseCap > 0 ), !.
resource_calendar(Base, Overrides, Origin, slots(Periods)) :-
    Base = state(_, BaseCap),
    step_segments(Base, Overrides, Origin, Segments),
    interval_limits(Overrides, Origin, Limits),
    numlist(1, BaseCap, Slots),
    maplist(slot_periods(Segments, Limits), Slots, Periods).

% step_segments(+Base, +Overrides, +Origin, -Segments): Start-End-Capacity from offset 0 on,
% one per state of the effectiveAt overrides; the last one has End = inf.
step_segments(Base, Overrides, Origin, Segments) :-
    Base = state(_, BaseCap),
    findall(T-OV, ( member(OV, Overrides), OV = ov(_, at(T), _, _, _) ), At0),
    keysort(At0, At),                           % stable: equal instants keep the list order
    partition(in_force(Origin), At, Past, Future),
    foldl(apply_override(BaseCap), Past, Base, Now),
    segments_from(0, Now, Future, Origin, BaseCap, Segments).

segments_from(Start, State, [], _, _, [Start-Inf-Cap]) :-
    Inf is inf,
    state_capacity(State, Cap).
segments_from(Start, State, [T-OV|Rest], Origin, BaseCap, [Start-End-Cap|Segments]) :-
    state_capacity(State, Cap),
    End is T - Origin,
    apply_override(BaseCap, T-OV, State, Next),
    segments_from(End, Next, Rest, Origin, BaseCap, Segments).

in_force(Origin, When-_) :- When =< Origin.

apply_override(BaseCap, _-ov(_, _, Available, CapOverride, _), _, state(Available, Capacity)) :-
    (   Available == false -> Capacity = 0
    ;   integer(CapOverride) -> Capacity = CapOverride
    ;   Capacity = BaseCap
    ).

% Usable slots of a state; an invalid override (reported elsewhere) counts as unusable.
state_capacity(state(true, Cap), Cap) :- integer(Cap), !.
state_capacity(_, 0).

% interval_limits(+Overrides, +Origin, -Limits): Start-End-Capacity of the blocking intervals
% that still matter (end after the origin) and restrict something.
interval_limits(Overrides, Origin, Limits) :-
    findall(S-E-Cap,
            ( member(ov(_, interval(SE, EE), Available, CapOverride, _), Overrides),
              EE > Origin,
              interval_capacity(Available, CapOverride, Cap),
              S is SE - Origin, E is EE - Origin ),
            Limits).

interval_capacity(false, _, 0).
interval_capacity(true, Cap, Cap) :- integer(Cap).

% slot_periods(+Segments, +Limits, +Slot, -Periods): when slot K is busy (fewer than K usable
% slots), rounded outwards, clipped to the origin, sorted and merged.
slot_periods(Segments, Limits, Slot, Periods) :-
    findall(S-E, ( ( member(S-E-Cap, Segments) ; member(S-E-Cap, Limits) ), Cap < Slot ), Raw),
    findall(P, ( member(R, Raw), rounded_period(R, P) ), Rounded),
    msort(Rounded, Sorted),
    merge_periods(Sorted, Periods).

rounded_period(S-E, S1-E1) :-
    S1 is max(0, floor(S)),
    (   infinite(E) -> E1 = E ; E1 is ceiling(E) ),
    S1 < E1.

merge_periods([], []).
merge_periods([P], [P]) :- !.
merge_periods([S1-E1, S2-E2|Ps], Merged) :-
    (   S2 =< E1                                % overlapping or touching: one period
    ->  E is max(E1, E2),
        merge_periods([S1-E|Ps], Merged)
    ;   Merged = [S1-E1|Rest],
        merge_periods([S2-E2|Ps], Rest)
    ).

infinite(X) :- float(X), X =:= inf.

% calendar_items(+Type, +Id, +Base, +Calendar, -Items)
calendar_items("ASSEMBLY_EMPLOYEE", Id, _, invalid(_), [employee(employee(Id, 0))]) :- !.
calendar_items("OVEN", Id, _, invalid(Cap), [oven(oven(Id, Cap, 0))]) :- !.
calendar_items(Type, Id, state(_, BaseCap), slots(Periods0), Items) :-
    exclude(busy_for_ever, Periods0, Periods),  % always a top suffix: fewer slots means more busy
    length(Periods, N),
    (   N =:= 0
    ->  busy_for_ever_term(Type, Id, BaseCap, Blocked),
        Items = [excluded(Id), note(availability_note{resourceId: Id, note: unavailable}),
                 blocked(Blocked)]
    ;   common_start(Periods, From, Rest),
        resource_term(Type, Id, N, From, Rest, Term, _),
        notes(Type, Id, BaseCap, N, From, Rest, Notes),
        Items = [Term|Notes]
    ).

busy_for_ever([0-E]) :- infinite(E).

% common_start(+Periods, -From, -Rest): a period from the origin shared by every slot becomes the
% "available from" of the resource.
common_start(Periods, From, Rest) :-
    (   Periods = [[0-F|_]|_], integer(F),
        forall(member(P, Periods), P = [0-F|_])
    ->  From = F,
        maplist(without_first, Periods, Rest)
    ;   From = 0, Rest = Periods
    ).

without_first([_|Rest], Rest).

resource_term("ASSEMBLY_EMPLOYEE", Id, _, From, [Busy], employee(Term), assembly_employee) :-
    (   Busy == [] -> Term = employee(Id, From) ; Term = employee(Id, From, Busy) ).
resource_term("OVEN", Id, N, From, Rest, oven(Term), oven) :-
    findall(busy(K, S, E), ( nth1(K, Rest, Ps), member(S-E, Ps) ), Busy),
    (   Busy == [] -> Term = oven(Id, N, From) ; Term = oven(Id, N, From, Busy) ).

% busy_for_ever_term(+Type, +Id, +Capacity, -Term): the real resource, busy for ever.
busy_for_ever_term("ASSEMBLY_EMPLOYEE", Id, _, employee(employee(Id, 0, [0-Inf]))) :- Inf is inf.
busy_for_ever_term("OVEN", Id, Cap, oven(oven(Id, Cap, 0, Busy))) :-
    Inf is inf,
    findall(busy(K, 0, Inf), between(1, Cap, K), Busy).

notes(Type, Id, BaseCap, N, From, Rest, Notes) :-
    (   N < BaseCap
    ->  N1 = [note(availability_note{resourceId: Id, note: capacity_reduced, slots: N})] ; N1 = [] ),
    (   From > 0
    ->  N2 = [note(availability_note{resourceId: Id, note: available_from, seconds: From})] ; N2 = [] ),
    findall(P, ( nth1(K, Rest, Ps), member(S-E, Ps), period_dict(Type, K, S, E, P) ), Periods),
    (   Periods == [] -> N3 = []
    ;   N3 = [note(availability_note{resourceId: Id, note: unavailable_during, periods: Periods})] ),
    append([N1, N2, N3], Notes).

% endOffset null: unavailable for ever from startOffset.
period_dict(Type, K, S, E, Dict) :-
    (   infinite(E) -> End = null ; End = E ),
    (   Type == "OVEN"
    ->  Dict = period{slot: K, startOffset: S, endOffset: End}
    ;   Dict = period{startOffset: S, endOffset: End}
    ).

% overrides(+Kitchen, +OriginEpoch, -Overrides, -Problems): ov(ResourceId, When, Available,
% CapacityOrNull, OverrideId), When = at(Epoch) | interval(StartEpoch, EndEpoch).
overrides(Kitchen, _, Overrides, Problems) :-
    optional(Kitchen, [resourceAvailabilityOverrides], Raw0),
    (   is_list(Raw0) -> Raw = Raw0 ; Raw = [] ),
    maplist(override_term, Raw, Overrides, ProblemLists),
    append(ProblemLists, Problems).

override_term(D, ov(Resource, When, Available, Capacity, Id), Problems) :-
    (   is_dict(D) -> true ; Id = '?', Resource = '?', When = bad, Available = bad, Capacity = null,
                       Problems = [malformed_override(D)] ),
    (   var(Problems)
    ->  optional(D, [id], Id0), to_atom_or(Id0, Id),
        optional(D, [resourceId], Res0), to_atom_or(Res0, Resource),
        optional(D, [effectiveCapacity], Capacity),
        (   get_dict(available, D, Available), memberchk(Available, [true, false])
        ->  P1 = [] ; Available = bad, P1 = [invalid_override(Id, available)] ),
        override_when(D, Id, When, P2),
        append(P1, P2, Problems)
    ;   true
    ).

override_when(D, Id, When, Problems) :-
    optional(D, [effectiveAt], At), optional(D, [startAt], Start), optional(D, [endAt], End),
    (   At \== null, Start == null, End == null
    ->  (   epoch_of(At, T) -> When = at(T), Problems = []
        ;   When = bad, Problems = [invalid_override(Id, effectiveAt)] )
    ;   At == null, Start \== null, End \== null
    ->  (   epoch_of(Start, S), epoch_of(End, E), E > S
        ->  When = interval(S, E), Problems = []
        ;   When = bad, Problems = [invalid_override(Id, blocking_interval)] )
    ;   When = bad, Problems = [invalid_override(Id, effectiveAt_or_interval)]
    ).

to_atom_or(null, '?') :- !.
to_atom_or(Text, Atom) :- to_atom(Text, Atom).

% --- groups and pizzas ----------------------------------------------------------------------

group_term(Origin, Dict, group(Id, Conf), Id-Marker, Problems) :-
    item_id(Dict, group, Id, P1),
    (   is_dict(Dict), get_dict(confirmedAt, Dict, At), offset(Origin, At, floor, Conf0)
    ->  Conf = Conf0, P2 = []
    ;   Conf = bad, P2 = [invalid_time(group(Id), confirmedAt)]
    ),
    (   is_dict(Dict), get_dict(deliveryMarker, Dict, M), M \== null -> Marker = M ; Marker = null ),
    append(P1, P2, Problems).

% pizza_term(+Origin, +RuleVersion, +Dict, -Work, -Problems)
%   Work = work(Id, Group, plan(PizzaTerm) | fixed(FixedTerm), states(Assembly, Cooking), Warnings)
%   States are planned | in_progress | completed (contract 1.1).
pizza_term(Origin, RuleVersion, Dict, Work, Problems) :-
    item_id(Dict, pizza, Id, P1),
    (   is_dict(Dict), get_dict(groupId, Dict, G) -> to_atom(G, Group), P2 = []
    ;   Group = '?', P2 = [missing_field(pizza(Id), groupId)]
    ),
    (   is_dict(Dict), get_dict(releaseAt, Dict, At), offset(Origin, At, ceiling, R0)
    ->  Release is max(0, R0), P3 = []
    ;   Release = bad, P3 = [invalid_time(pizza(Id), releaseAt)]
    ),
    durations(RuleVersion, Dict, Id, Assembly, Cooking, P4),
    execution_work(Origin, Dict, pizza(Id, Group, Release, Assembly, Cooking), Work, P5),
    append([P1, P2, P3, P4, P5], Problems).

% release_offset(+Origin, +PizzaDict, -Id-Offset): the release of a valid pizza (WEB11).
release_offset(Origin, Dict, Id-Offset) :-
    get_dict(id, Dict, Id0), to_atom(Id0, Id),
    get_dict(releaseAt, Dict, At), offset(Origin, At, ceiling, Offset).

% acceptance_key(+Dict, +Work, -k(Seq, Id, Work), -Problems)
acceptance_key(Dict, Work, k(Seq, Id, Work), Problems) :-
    Work = work(Id, _, _, _, _),
    (   is_dict(Dict), get_dict(acceptanceSeq, Dict, Seq0), integer(Seq0), Seq0 >= 0
    ->  Seq = Seq0, Problems = []
    ;   Seq = none, Problems = [invalid_acceptance_seq(Id)]
    ).

% --- execution of started pizzas (AI08) -----------------------------------------------
% status QUEUED (or no status, contract 1.0): everything is planned. IN_PROGRESS / COMPLETED:
% the execution block is required and its real times are kept (start rounded down, end up):
%   assembly open                -> assembled(E, Start, AssumedEnd), cooking planned
%   assembly ended, no cooking   -> assembled(E, Start, End), cooking planned
%   cooking open or ended        -> fixed(...) in its group, nothing planned
% An open activity ends at max(start + calculated duration, origin) (overrun rule): a past end is
% never assumed and an activity is never restarted; the overrun is reported as a warning.

execution_work(Origin, Dict, Pizza, Work, Problems) :-
    Pizza = pizza(Id, Group, _, A, C),
    Queued = work(Id, Group, plan(Pizza), states(planned, planned), []),
    pizza_status(Dict, Status),
    (   Status == queued
    ->  Work = Queued, Problems = []
    ;   Status == bad
    ->  Work = Queued, Problems = [invalid_execution(Id, status)]
    ;   \+ ( integer(A), integer(C) )           % timing problem, already reported
    ->  Work = Queued, Problems = []
    ;   get_dict(execution, Dict, X), is_dict(X)
    ->  execution_parts(Origin, X, Id, Parts, PartProblems),
        (   PartProblems == []
        ->  started_work(Status, Pizza, Parts, Work0, Problems),
            (   Problems == [] -> Work = Work0 ; Work = Queued )
        ;   Work = Queued, Problems = PartProblems
        )
    ;   Work = Queued, Problems = [missing_execution(Id)]
    ).

pizza_status(Dict, Status) :-
    (   \+ ( is_dict(Dict), get_dict(status, Dict, S), S \== null ) -> Status = queued
    ;   get_dict(status, Dict, S), text_status(S, Status0) -> Status = Status0
    ;   Status = bad
    ).

text_status(Text, Status) :-
    text_to_string(Text, S),
    memberchk(S-Status, ["QUEUED"-queued, "IN_PROGRESS"-in_progress, "COMPLETED"-completed]).

% execution_parts(+Origin, +Execution, +Id, -parts(Assembly, Cooking), -Problems)
%   Assembly = act(EmployeeId, Start, End|open); Cooking = none | act(OvenId-Slot, Start, End|open)
%   Start and End are exact offsets (floats) from the origin.
execution_parts(Origin, X, Id, parts(Assembly, Cooking), Problems) :-
    (   get_dict(assembly, X, AD), is_dict(AD)
    ->  activity_part(Origin, Id, assembly, AD, Assembly, P1)
    ;   Assembly = none, P1 = [invalid_execution(Id, assembly)]
    ),
    (   ( \+ get_dict(cooking, X, _) ; get_dict(cooking, X, null) )
    ->  Cooking = none, P2 = []
    ;   get_dict(cooking, X, CD), is_dict(CD)
    ->  activity_part(Origin, Id, cooking, CD, Cooking, P2)
    ;   Cooking = none, P2 = [invalid_execution(Id, cooking)]
    ),
    append(P1, P2, Problems).

activity_part(Origin, Id, Kind, D, act(Resource, Start, End), Problems) :-
    activity_resource(Kind, D, Id, Resource, P1),
    (   get_dict(startedAt, D, S), epoch_of(S, SE) -> Start is SE - Origin, P2 = []
    ;   Start = 0, field_problem(Id, Kind, startedAt, P2)
    ),
    (   ( \+ get_dict(endedAt, D, _) ; get_dict(endedAt, D, null) ) -> End = open, P3 = []
    ;   get_dict(endedAt, D, T), epoch_of(T, TE) -> End is TE - Origin, P3 = []
    ;   End = open, field_problem(Id, Kind, endedAt, P3)
    ),
    append([P1, P2, P3], Problems).

activity_resource(assembly, D, Id, E, Problems) :-
    (   get_dict(employeeId, D, E0), E0 \== null -> to_atom(E0, E), Problems = []
    ;   E = '?', field_problem(Id, assembly, employeeId, Problems)
    ).
activity_resource(cooking, D, Id, O-Slot, Problems) :-
    (   get_dict(ovenId, D, O0), O0 \== null -> to_atom(O0, O), P1 = []
    ;   O = '?', field_problem(Id, cooking, ovenId, P1)
    ),
    (   get_dict(slot, D, Slot), integer(Slot), Slot >= 1 -> P2 = []
    ;   Slot = 1, field_problem(Id, cooking, slot, P2)
    ),
    append(P1, P2, Problems).

% invalid_execution(Id, cooking_startedAt), ...
field_problem(Id, Kind, Field, [invalid_execution(Id, Name)]) :-
    atomic_list_concat([Kind, '_', Field], Name).

% started_work(+Status, +Pizza, +Parts, -Work, -Problems): Work is only used when Problems == [].
started_work(Status, Pizza, parts(act(E, AS0, open), none), Work, Problems) :-
    !,                                          % assembly in progress
    Pizza = pizza(Id, _, _, _, C),
    (   Status == completed -> Problems = [invalid_execution(Id, assembly_endedAt)] ; Problems = [] ),
    started_assembly(Pizza, AS0, E, open, C, Work).
started_work(Status, Pizza, parts(act(E, AS0, AEnd), none), Work, Problems) :-
    !,                                          % assembly done, cooking not started
    Pizza = pizza(Id, _, _, _, C),
    (   Status == completed -> P1 = [invalid_execution(Id, cooking)] ; P1 = [] ),
    chronology(Id, AS0 < AEnd, P2),
    append(P1, P2, Problems),
    started_assembly(Pizza, AS0, E, AEnd, C, Work).
started_work(_, pizza(Id, _, _, _, _), parts(act(_, _, open), act(_, _, _)), none,
             [invalid_execution(Id, assembly_endedAt)]) :- !.
started_work(Status, pizza(Id, Group, _, _, C), parts(act(E, AS0, AEnd), act(O-Slot, CS0, CEnd)),
             work(Id, Group, fixed(fixed(Id, E, AS, AE, O, Slot, CS, CE)), States, Warnings),
             Problems) :-
    AS is floor(AS0),
    AE is ceiling(AEnd),
    CS is max(floor(CS0), AE),                  % same second, rounded apart: keep the order
    chronology(Id, ( AS0 < AEnd, AEnd =< CS0 ), P1),
    (   CEnd == open                            % cooking in progress
    ->  (   Status == completed -> P2 = [invalid_execution(Id, cooking_endedAt)] ; P2 = [] ),
        assumed_end(Id, cooking, CS0, C, CE, Warnings),
        States = states(completed, in_progress)
    ;   chronology(Id, CS0 < CEnd, P2),
        CE is max(ceiling(CEnd), CS + 1),
        Warnings = [],
        States = states(completed, completed)
    ),
    append(P1, P2, Problems).

% started_assembly(+Pizza, +ExactStart, +Employee, +ExactEnd|open, +Cooking, -Work)
started_assembly(pizza(Id, Group, Release, A, _), AS0, E, AEnd, C,
                 work(Id, Group, plan(pizza(Id, Group, Release, assembled(E, AS, AE), C)),
                      States, Warnings)) :-
    AS is floor(AS0),
    (   AEnd == open
    ->  assumed_end(Id, assembly, AS0, A, AE, Warnings),
        States = states(in_progress, planned)
    ;   AE is ceiling(AEnd),
        Warnings = [],
        States = states(completed, planned)
    ).

% assumed_end(+Id, +Activity, +ExactStart, +Duration, -End, -Warnings): overrun rule.
assumed_end(Id, Activity, Start, Duration, End, Warnings) :-
    Expected is ceiling(Start + Duration),
    (   Expected < 0
    ->  End = 0,
        Overrun is -Expected,
        Warnings = [warning{ code: activity_overrun, pizzaId: Id, activity: Activity,
                             overrunSeconds: Overrun }]
    ;   End = Expected, Warnings = []
    ).

chronology(Id, Goal, Problems) :-
    (   call(Goal) -> Problems = [] ; Problems = [execution_chronology(Id)] ).

% split_work(+Ordered, -Pizzas, -Fixed, -States, -Warnings): planned pizzas (acceptance order),
% fixed work as Group-FixedTerm, the states of every pizza and the overrun warnings.
split_work(Ordered, Pizzas, Fixed, States, Warnings) :-
    findall(P, member(work(_, _, plan(P), _, _), Ordered), Pizzas),
    findall(G-F, member(work(_, G, fixed(F), _, _), Ordered), Fixed),
    findall(Id-S, member(work(Id, _, _, S, _), Ordered), States),
    findall(W, ( member(work(_, _, _, _, Ws), Ordered), member(W, Ws) ), Warnings).

with_fixed(Fixed, group(G, Conf), Group) :-
    findall(F, member(G-F, Fixed), Fs),
    (   Fs == [] -> Group = group(G, Conf) ; Group = group(G, Conf, Fs) ).

% A fixed cooking must use a slot that the oven has (base capacity of the configuration).
slot_problems(Kitchen, Fixed, Problems) :-
    get_dict(operationalResources, Kitchen, Resources0),
    (   is_list(Resources0) -> Resources = Resources0 ; Resources = [] ),
    findall(invalid_execution(P, cooking_slot),
            ( member(_-fixed(P, _, _, _, O, Slot, _, _), Fixed),
              member(R, Resources), is_dict(R), get_dict(id, R, Id0), to_atom(Id0, O),
              get_dict(capacity, R, Cap), integer(Cap), Slot > Cap ),
            Problems).

% Work in progress on a resource that is excluded now (or unknown) is kept, and reported.
fixed_resource_warnings(Ordered, Employees, Ovens, Excluded, Warnings) :-
    findall(Id, ( member(T, Employees), arg(1, T, Id) ), EmployeeIds),
    findall(Id, ( member(T, Ovens), arg(1, T, Id) ), OvenIds),
    findall(warning{ code: fixed_on_unavailable_resource, pizzaId: P, resourceId: R },
            ( member(work(P, _, Kind, States, _), Ordered),
              in_progress_resource(Kind, States, R, Type),
              (   memberchk(R, Excluded) -> true
              ;   Type == employee -> \+ memberchk(R, EmployeeIds)
              ;   \+ memberchk(R, OvenIds)
              ) ),
            Warnings).

in_progress_resource(plan(pizza(_, _, _, assembled(E, _, _), _)), states(in_progress, _), E, employee).
in_progress_resource(fixed(fixed(_, _, _, _, O, _, _, _)), states(_, in_progress), O, oven).

% duplicate_sequences(+Keyed, -Problems): one problem per repeated sequence number.
duplicate_sequences(Keyed, Problems) :-
    findall(Seq-Id, ( member(k(Seq, Id, _), Keyed), integer(Seq) ), Pairs0),
    msort(Pairs0, Pairs),
    group_pairs_by_key(Pairs, Groups),
    findall(duplicate_acceptance_seq(Seq, Ids), ( member(Seq-Ids, Groups), Ids = [_, _|_] ),
            Problems).

keyed_in_acceptance_order(Keyed, Works) :-
    msort(Keyed, Sorted),                       % by Seq (an invalid one sorts last), then Id
    findall(P, member(k(_, _, P), Sorted), Works).

durations(RuleVersion, Dict, Id, Assembly, Cooking, Problems) :-
    (   is_dict(Dict), get_dict(sizeId, Dict, Size), get_dict(components, Dict, Components)
    ->  catch(( rule_for_size(RuleVersion, Size, Rule),
                recipe_from_components(Components, Recipe),
                pizza_durations(Rule, Recipe, Assembly, Cooking),
                Problems = [] ),
              schedule_error(Error),
              ( Assembly = bad, Cooking = bad, Problems = [pizza_timing(Id, Error)] ))
    ;   Assembly = bad, Cooking = bad,
        Problems = [missing_field(pizza(Id), sizeId_or_components)]
    ).

item_id(Dict, Kind, Id, Problems) :-
    (   is_dict(Dict), get_dict(id, Dict, Id0), Id0 \== null
    ->  to_atom(Id0, Id), Problems = []
    ;   Id = '?', Problems = [missing_field(Kind, id)]
    ).

% offset(+OriginEpoch, +IsoText, +floor|ceiling, -Seconds)
offset(Origin, Text, Rounding, Seconds) :-
    epoch_of(Text, Epoch),
    Delta is Epoch - Origin,
    (   Rounding == floor -> Seconds is floor(Delta) ; Seconds is ceiling(Delta) ).

% epoch_of(+IsoText, -Epoch): ISO-8601 with an explicit timezone; fails otherwise.
epoch_of(Text, Epoch) :-
    has_timezone(Text),
    catch(parse_time(Text, iso_8601, Epoch), _, fail).

to_atom(Text, Atom) :-
    (   atom(Text) -> Atom = Text ; atom_string(Atom, Text) ).
