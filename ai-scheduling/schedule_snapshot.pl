% Scheduling request (back-end snapshot) -> scheduling instance (AI07.3).
%
% instance_from_request(+Body, -Instance, -Info)
%   Body     the request body of the contract: _{request: _{planOrigin}, snapshot: _{...}}
%   Instance instance(Groups, Pizzas, Employees, Ovens) of schedule_model.pl, all times in
%            integer seconds from planOrigin; ids are atoms
%   Info     _{planOrigin, snapshotId, kitchenConfigurationId, resourceConfigVersion, ruleVersion,
%              markers: [GroupId-Marker|null], excludedResources: [Id],
%              availabilityNotes: [_{resourceId, note[, seconds]}]}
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
% Resource availability (BCK13 overrides) -> the "available from" start of the decoder:
%   - state at the origin = base resource, then the effectiveAt overrides already in force (the
%     latest wins); effectiveCapacity lowers the slots of an oven;
%   - one future effectiveAt that makes an unavailable resource available -> available from then;
%   - what the decoder cannot represent yet (unavailability after the origin, active blocking
%     intervals, several future changes) leaves the resource out and says so in availabilityNotes:
%     the plan stays feasible, never silently ignoring the block. Intervals in the decoder
%     belong to AI08. Blocking intervals that ended before the origin are history and ignored.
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
    maplist(group_term(Origin), GroupDicts, Groups, Markers, GroupProblems),
    maplist(pizza_term(Origin, RuleVersion), PizzaDicts, PizzaTerms, PizzaProblems),
    maplist(acceptance_key, PizzaDicts, PizzaTerms, Keyed, SeqProblems),
    keyed_in_acceptance_order(Keyed, Pizzas),
    duplicate_sequences(Keyed, DuplicateProblems),
    append(GroupProblems, GroupProblemList),
    append(PizzaProblems, PizzaProblemList),
    append(SeqProblems, SeqProblemList),
    append([ResourceProblems, GroupProblemList, PizzaProblemList, SeqProblemList, DuplicateProblems],
           Problems),
    (   Problems == []
    ->  true
    ;   throw(schedule_error(invalid_snapshot(Problems)))
    ),
    Instance = instance(Groups, Pizzas, Employees, Ovens),
    validate_instance(Instance),
    optional(Body.snapshot, [meta, snapshotId], SnapshotId),
    optional(Kitchen, [id], KitchenId),
    optional(Kitchen, [resourceConfigVersion], ResourceVersion),
    optional(RuleVersion, [version], RuleVersionNumber),
    Info = _{ planOrigin: OriginText, snapshotId: SnapshotId,
              kitchenConfigurationId: KitchenId, resourceConfigVersion: ResourceVersion,
              ruleVersion: RuleVersionNumber, markers: Markers, excludedResources: Excluded,
              availabilityNotes: Notes }.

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
    findall(E, member(employee(E), Items), Employees),
    findall(O, member(oven(O), Items), Ovens),
    findall(X, member(excluded(X), Items), Excluded),
    findall(N, member(note(N), Items), Notes),
    findall(P, member(problem(P), Items), ItemProblems),
    append(OverrideProblems, ItemProblems, Problems).

% resource_items(+Overrides, +Origin, +ResourceDict, -Items): employee(E) | oven(O) | excluded(Id)
% | note(Dict) | problem(P). Resources of other types are ignored.
resource_items(_, _, R, [problem(malformed_resource(R))]) :- \+ is_dict(R), !.
resource_items(Overrides, Origin, R, Items) :-
    (   get_dict(type, R, Type), memberchk(Type, ["ASSEMBLY_EMPLOYEE", "OVEN"])
    ->  resource_id(R, Id),
        base_state(R, Type, Base),
        include(for_resource(Id), Overrides, Mine),
        resource_plan(Base, Mine, Origin, Plan),
        plan_items(Type, Id, Base, Plan, Items)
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

% resource_plan(+Base, +Overrides, +Origin, -Plan): Plan = usable(Capacity, FromSeconds) |
% unusable(Reason).
resource_plan(Base, Overrides, Origin, Plan) :-
    Base = state(_, BaseCap),
    findall(E-S-OV, ( member(OV, Overrides), OV = ov(_, interval(S, E), _, _, _), E > Origin ),
            Blocking),
    findall(T-OV, ( member(OV, Overrides), OV = ov(_, at(T), _, _, _) ), At0),
    keysort(At0, At),                           % stable: equal instants keep the list order
    partition(in_force(Origin), At, Past, Future),
    foldl(apply_override(BaseCap), Past, Base, Now),
    (   Blocking \== []
    ->  Plan = unusable(blocking_interval_not_supported)
    ;   Future == []
    ->  state_plan(Now, 0, Plan)
    ;   Future = [T-OV], Now = state(false, _)
    ->  apply_override(BaseCap, T-OV, Now, Later),
        From is max(0, ceiling(T - Origin)),
        state_plan(Later, From, Plan)
    ;   Plan = unusable(future_change_not_supported)
    ).

in_force(Origin, When-_) :- When =< Origin.

apply_override(BaseCap, _-ov(_, _, Available, CapOverride, _), _, state(Available, Capacity)) :-
    (   Available == false -> Capacity = 0
    ;   integer(CapOverride) -> Capacity = CapOverride
    ;   Capacity = BaseCap
    ).

state_plan(state(true, Capacity), From, Plan) :-
    (   Capacity == missing ; integer(Capacity), Capacity > 0 ), !,
    Plan = usable(Capacity, From).
state_plan(state(true, Capacity), From, usable(Capacity, From)) :-
    \+ integer(Capacity), !.                    % invalid capacity: reported by validate_instance
state_plan(_, _, unusable(unavailable)).

plan_items(_, Id, _, unusable(Reason), [excluded(Id), note(availability_note{resourceId: Id, note: Reason})]) :- !.
plan_items("ASSEMBLY_EMPLOYEE", Id, _, usable(_, From), [employee(employee(Id, From))|Notes]) :-
    from_note(Id, From, Notes).
plan_items("OVEN", Id, state(_, BaseCap), usable(Slots, From), [oven(oven(Id, Slots, From))|Notes]) :-
    from_note(Id, From, FromNotes),
    (   integer(Slots), integer(BaseCap), Slots < BaseCap
    ->  Notes = [note(availability_note{resourceId: Id, note: capacity_reduced, slots: Slots})|FromNotes]
    ;   Notes = FromNotes
    ).

from_note(Id, From, Notes) :-
    (   From > 0 -> Notes = [note(availability_note{resourceId: Id, note: available_from, seconds: From})]
    ;   Notes = []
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

pizza_term(Origin, RuleVersion, Dict, pizza(Id, Group, Release, Assembly, Cooking), Problems) :-
    item_id(Dict, pizza, Id, P1),
    (   is_dict(Dict), get_dict(groupId, Dict, G) -> to_atom(G, Group), P2 = []
    ;   Group = '?', P2 = [missing_field(pizza(Id), groupId)]
    ),
    (   is_dict(Dict), get_dict(releaseAt, Dict, At), offset(Origin, At, ceiling, R0)
    ->  Release is max(0, R0), P3 = []
    ;   Release = bad, P3 = [invalid_time(pizza(Id), releaseAt)]
    ),
    durations(RuleVersion, Dict, Id, Assembly, Cooking, P4),
    append([P1, P2, P3, P4], Problems).

% acceptance_key(+Dict, +PizzaTerm, -k(Seq, Id, PizzaTerm), -Problems)
acceptance_key(Dict, Pizza, k(Seq, Id, Pizza), Problems) :-
    Pizza = pizza(Id, _, _, _, _),
    (   is_dict(Dict), get_dict(acceptanceSeq, Dict, Seq0), integer(Seq0), Seq0 >= 0
    ->  Seq = Seq0, Problems = []
    ;   Seq = none, Problems = [invalid_acceptance_seq(Id)]
    ).

% duplicate_sequences(+Keyed, -Problems): one problem per repeated sequence number.
duplicate_sequences(Keyed, Problems) :-
    findall(Seq-Id, ( member(k(Seq, Id, _), Keyed), integer(Seq) ), Pairs0),
    msort(Pairs0, Pairs),
    group_pairs_by_key(Pairs, Groups),
    findall(duplicate_acceptance_seq(Seq, Ids), ( member(Seq-Ids, Groups), Ids = [_, _|_] ),
            Problems).

keyed_in_acceptance_order(Keyed, Pizzas) :-
    msort(Keyed, Sorted),                       % by Seq (an invalid one sorts last), then Id
    findall(P, member(k(_, _, P), Sorted), Pizzas).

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
