% Replanning of the AI service (AI08, contract 1.1): the previous plan and the protection of the
% orders it accepted (rule D11: new orders never make an accepted order finish later).
%
% replan_request(+Body, -Replan)
%   Replan = none                      no request.replan: a first plan (AI07)
%          | replan(Reason, PlanId, PreviousOriginEpoch, PreviousSequence, PreviousOps)
%   Reason = new_work | resource_availability | rule_change | special_pizza | manual
%   PreviousOps = the previous activities as op/9 terms (offsets from the previous origin)
%   Throws schedule_error(invalid_replan(Problems)) with every problem found.
%
% comparison(+Replan, +OriginEpoch, +Instance, +Ops, +Metrics, -Comparison)   (contract 1.1, 3.4)
%   Old and new values over the same groups, the membership changes, the pizzas whose
%   allocation changed and whether the previous plan still fits the current constraints.
%
% protection(+Instance, +Replan, -Protection)
%   Protection = none | protection(Deadlines, StableSequence)
%   Every group of the previous plan that is still in the snapshot is protected:
%     1. reference schedule = only the pizzas of the protected groups, the ones of the previous
%        plan first in its dispatch order, decoded with the current constraints (fixed work,
%        availability, rules);
%     2. Deadlines = [GroupId-LastReadyOffset] of the protected groups in that reference;
%     3. a schedule is accepted only if no protected group finishes after its deadline
%        (meets_deadlines/2). Delays caused by disruptions are already in the reference, so they
%        are allowed; delays caused by new orders are not.
%   StableSequence = the reference sequence, then the other pizzas in acceptance order. The decoder
%   never inserts a later pizza into an earlier gap, so this sequence always meets the deadlines:
%   there is always an accepted plan.

:- module(schedule_replan, [replan_request/2, protection/3, meets_deadlines/2,
                            protected_instance/3, comparison/6]).

:- use_module(library(apply)).
:- use_module(library(lists)).
:- use_module(library(ordsets)).
:- use_module(library(pairs)).
:- use_module(library(yall)).
:- use_module(schedule_model).

replan_request(Body, Replan) :-
    (   \+ ( get_dict(request, Body, Req), is_dict(Req), get_dict(replan, Req, R), R \== null )
    ->  Replan = none
    ;   get_dict(request, Body, Req), get_dict(replan, Req, R),
        replan_term(R, Replan, Problems),
        (   Problems == [] -> true ; throw(schedule_error(invalid_replan(Problems))) )
    ).

replan_term(R, none, [not_an_object(replan)]) :- \+ is_dict(R), !.
replan_term(R, replan(Reason, PlanId, Origin, Sequence, Activities), Problems) :-
    (   get_dict(reason, R, Text), reason_atom(Text, Reason0) -> Reason = Reason0, P1 = []
    ;   Reason = none, P1 = [invalid_field(reason)]
    ),
    (   get_dict(previousPlan, R, Prev), is_dict(Prev)
    ->  previous_plan(Prev, PlanId, Origin, Sequence, Activities, P2)
    ;   PlanId = none, Origin = 0, Sequence = [], Activities = [],
        P2 = [missing_field(previousPlan)]
    ),
    append(P1, P2, Problems).

reason_atom(Text, Reason) :-
    text_to_string(Text, S),
    reasons(Reasons),
    memberchk(S-Reason, Reasons).

reason_text(Reason, Text) :-
    reasons(Reasons),
    memberchk(Text-Reason, Reasons).

reasons([ "NEW_WORK"-new_work, "RESOURCE_AVAILABILITY"-resource_availability,
          "RULE_CHANGE"-rule_change, "SPECIAL_PIZZA"-special_pizza, "MANUAL"-manual ]).

previous_plan(Prev, PlanId, Origin, Sequence, Activities, Problems) :-
    (   get_dict(planId, Prev, Id), Id \== null -> PlanId = Id, P1 = []
    ;   PlanId = none, P1 = [missing_field('previousPlan.planId')]
    ),
    (   get_dict(planOrigin, Prev, Text), has_timezone(Text),
        catch(parse_time(Text, iso_8601, E), _, fail)
    ->  Origin = E, P2 = []
    ;   Origin = 0, P2 = [invalid_field('previousPlan.planOrigin')]
    ),
    (   get_dict(dispatchSequence, Prev, Seq0), is_list(Seq0), maplist(text_id, Seq0, Seq)
    ->  Sequence = Seq, P3 = []
    ;   Sequence = [], P3 = [invalid_field('previousPlan.dispatchSequence')]
    ),
    (   get_dict(activities, Prev, Acts), is_list(Acts), maplist(previous_op, Acts, Ops)
    ->  Activities = Ops, P4 = []
    ;   Activities = [], P4 = [invalid_field('previousPlan.activities')]
    ),
    append([P1, P2, P3, P4], Problems).

% previous_op(+ActivityDict, -Op): an activity of the previous result (contract 1.0 or 1.1) as an
% op/9 term, offsets still from the previous origin.
previous_op(A, op(P, G, E, AS, AE, O, S, CS, CE)) :-
    is_dict(A),
    get_dict(pizzaId, A, P0), text_id(P0, P),
    get_dict(groupId, A, G0), text_id(G0, G),
    get_dict(assembly, A, AD), is_dict(AD),
    get_dict(employeeId, AD, E0), text_id(E0, E),
    get_dict(startOffset, AD, AS), integer(AS),
    get_dict(endOffset, AD, AE), integer(AE),
    get_dict(cooking, A, CD), is_dict(CD),
    get_dict(ovenId, CD, O0), text_id(O0, O),
    get_dict(slot, CD, S), integer(S),
    get_dict(startOffset, CD, CS), integer(CS),
    get_dict(endOffset, CD, CE), integer(CE).

text_id(Text, Id) :-
    ( atom(Text) ; string(Text) ), !,
    (   atom(Text) -> Id = Text ; atom_string(Id, Text) ).

% The origin must say its timezone, as the plan origin of the request.
has_timezone(Text) :-
    ( atom(Text) ; string(Text) ),
    text_to_string(Text, S),
    (   sub_string(S, _, 1, 0, "Z")
    ;   sub_string(S, _, 6, 0, Tail), sub_string(Tail, 0, 1, _, Sign), memberchk(Sign, ["+", "-"]),
        sub_string(Tail, 3, 1, _, ":")
    ), !.

% --- protection (D11) -----------------------------------------------------------------------

protection(_, none, none) :- !.
protection(Instance, replan(_, _, _, PrevSequence, PrevActivities), Protection) :-
    Instance = instance(Groups, Pizzas, Employees, Ovens),
    previous_ids(PrevSequence, PrevActivities, PrevIds),
    findall(G, ( member(R, Groups), group_parts(R, G, _, Fixed),
                 group_was_planned(G, Fixed, Pizzas, PrevIds) ),
            Protected),
    (   Protected == []
    ->  Protection = protection([], StableSequence),
        StableSequence = Pizzas
    ;   include(in_groups(Protected), Pizzas, ProtectedPizzas),
        exclude(in_groups(Protected), Pizzas, NewPizzas),
        previous_order(PrevSequence, ProtectedPizzas, ReferenceSequence),
        include(group_in(Protected), Groups, ReferenceGroups),
        decode(instance(ReferenceGroups, ReferenceSequence, Employees, Ovens),
               ReferenceSequence, Reference),
        schedule_metrics(instance(ReferenceGroups, ReferenceSequence, Employees, Ovens),
                         Reference, Metrics),
        findall(G-Last, ( member(T, Metrics.tables), G = T.groupId, Last = T.lastReadyAt ),
                Deadlines),
        append(ReferenceSequence, NewPizzas, StableSequence),
        Protection = protection(Deadlines, StableSequence)
    ).

% Pizzas of the previous plan: its dispatch sequence and its activities.
previous_ids(Sequence, PrevOps, Ids) :-
    findall(Id, member(op(Id, _, _, _, _, _, _, _, _), PrevOps), FromActivities),
    append(Sequence, FromActivities, Ids0),
    sort(Ids0, Ids).

group_was_planned(G, Fixed, Pizzas, PrevIds) :-
    (   member(pizza(P, G, _, _, _), Pizzas), memberchk(P, PrevIds)
    ;   member(fixed(P, _, _, _, _, _, _, _), Fixed), memberchk(P, PrevIds)
    ), !.

in_groups(Groups, pizza(_, G, _, _, _)) :- memberchk(G, Groups).

group_in(Groups, R) :- group_parts(R, G, _, _), memberchk(G, Groups).

% previous_order(+PrevSequence, +Pizzas, -Ordered): the pizzas of the previous dispatch sequence
% in that order, then the others in their (acceptance) order.
previous_order(PrevSequence, Pizzas, Ordered) :-
    findall(P, ( member(Id, PrevSequence), member(P, Pizzas), arg(1, P, Id) ), First),
    exclude(already_in(First), Pizzas, Rest),
    append(First, Rest, Ordered).

already_in(List, X) :- memberchk(X, List).

% meets_deadlines(+Protection, +Schedule): no protected group finishes after its deadline.
meets_deadlines(none, _) :- !.
meets_deadlines(protection(Deadlines, _), Schedule) :-
    \+ ( member(op(_, G, _, _, _, _, _, _, CE), Schedule),
         memberchk(G-Deadline, Deadlines),
         CE > Deadline ).

% protected_instance(+Instance, +Protection, -Ordered): the same instance with its pizzas in the
% stable sequence, so a search that starts from the input order starts from an accepted plan.
protected_instance(Instance, none, Instance) :- !.
protected_instance(instance(Groups, _, Employees, Ovens), protection(_, Stable),
                   instance(Groups, Stable, Employees, Ovens)).
                   
% --- comparison with the previous plan (contract 1.1, 3.4) ----------------------------------
% The previous offsets are moved to the new origin. Old and new totals use only the groups that
% are in both plans (sameGroups), so they can be compared; membership changes are listed.

comparison(replan(Reason, PlanId, OldOrigin, PrevSequence, PrevOps0), Origin, Instance, Ops,
           Metrics, Comparison) :-
    Shift is round(OldOrigin - Origin),
    maplist(shift_op(Shift), PrevOps0, PrevOps),
    Instance = instance(Groups, Pizzas, _, _),
    findall(G, ( member(R, Groups), group_parts(R, G, _, _) ), CurrentGroups0),
    sort(CurrentGroups0, CurrentGroups),
    findall(G, member(op(_, G, _, _, _, _, _, _, _), PrevOps), FromOps),
    current_pizzas(Instance, Current),
    findall(G, ( member(Id, PrevSequence), memberchk(Id-G, Current) ), FromSeq),
    append(FromOps, FromSeq, PrevGroups0),
    sort(PrevGroups0, PrevGroups),
    ord_intersection(CurrentGroups, PrevGroups, Same),
    ord_subtract(CurrentGroups, PrevGroups, Added),
    ord_subtract(PrevGroups, CurrentGroups, Removed),
    pairs_keys(Current, CurrentPizzas0),
    sort(CurrentPizzas0, CurrentPizzas),
    previous_ids(PrevSequence, PrevOps, PrevPizzas),
    ord_subtract(CurrentPizzas, PrevPizzas, AddedPizzas),
    ord_subtract(PrevPizzas, CurrentPizzas, RemovedPizzas),
    metric_tables(Metrics, MetricTables),
    maplist(group_change(Groups, PrevOps, MetricTables), Same, Tables),
    totals(Tables, previous, Previous),
    totals(Tables, revised, Revised),
    findall(G, ( member(T, Tables), integer(T.deltaSeconds), T.deltaSeconds > 0, G = T.groupId ),
            Delayed),
    findall(A, ( member(Op, Ops), Op = op(P, _, _, _, _, _, _, _, _),
                 once(member(op(P, OG, OE, OAS, OAE, OO, OS, OCS, OCE), PrevOps)),
                 affected(op(P, OG, OE, OAS, OAE, OO, OS, OCS, OCE), Op, A) ),
            Affected),
    previous_still_feasible(Instance, Pizzas, PrevOps, Feasible, Problems),
    reason_text(Reason, ReasonText),
    Comparison = _{ previousPlanId: PlanId, reason: ReasonText,
                    sameGroups: Same, addedGroups: Added, removedGroups: Removed,
                    addedPizzas: AddedPizzas, removedPizzas: RemovedPizzas,
                    previous: Previous, revised: Revised, tables: Tables,
                    affectedPizzas: Affected, delayedGroups: Delayed,
                    previousPlanStillFeasible: Feasible, previousPlanProblems: Problems }.

shift_op(Shift, op(P, G, E, AS, AE, O, S, CS, CE), op(P, G, E, AS1, AE1, O, S, CS1, CE1)) :-
    AS1 is AS + Shift, AE1 is AE + Shift, CS1 is CS + Shift, CE1 is CE + Shift.

% metric_tables(+Metrics, -Tables): none when every group has blocked work.
metric_tables(none, []) :- !.
metric_tables(Metrics, Tables) :- get_dict(tables, Metrics, Tables).

% current_pizzas(+Instance, -PizzaId-GroupId pairs): every pizza of the snapshot, planned, fixed
% or blocked.
current_pizzas(instance(Groups, Pizzas, _, _), Current) :-
    fixed_ops(Groups, FixedOps),
    findall(P-G, ( member(pizza(P, G, _, _, _), Pizzas)
                 ; member(op(P, G, _, _, _, _, _, _, _), FixedOps) ), Current).

% group_change(+Groups, +PrevOps, +MetricTables, +GroupId, -Table): previous values are null when
% the previous plan sent no activity of the group; revised values are null when the group has
% blocked work.
group_change(Groups, PrevOps, MetricTables, G,
             _{ groupId: G,
                previousLastReadyOffset: PrevLast, revisedLastReadyOffset: Last,
                deltaSeconds: Delta,
                previousReadinessGapSeconds: PrevGap, revisedReadinessGapSeconds: Gap,
                previousWaitingSeconds: PrevWait, revisedWaitingSeconds: Wait }) :-
    (   member(T, MetricTables), T.groupId == G
    ->  Last = T.lastReadyAt, Gap = T.readinessGapSeconds, Wait = T.waitingSeconds
    ;   Last = null, Gap = null, Wait = null
    ),
    once(( member(R, Groups), group_parts(R, G, Conf, _) )),
    findall(CE, member(op(_, G, _, _, _, _, _, _, CE), PrevOps), Ends),
    (   Ends == []
    ->  PrevLast = null, PrevGap = null, PrevWait = null, Delta = null
    ;   max_list(Ends, PrevLast), min_list(Ends, PrevFirst),
        PrevGap is PrevLast - PrevFirst,
        PrevWait is PrevLast - Conf,
        ( integer(Last) -> Delta is Last - PrevLast ; Delta = null )
    ).

% totals(+Tables, +previous|revised, -Totals): null when a previous value is missing.
totals(Tables, Which, _{ totalWaitingSeconds: W, totalReadinessGapSeconds: G }) :-
    (   Which == previous -> WK = previousWaitingSeconds, GK = previousReadinessGapSeconds
    ;   WK = revisedWaitingSeconds, GK = revisedReadinessGapSeconds
    ),
    findall(Wv-Gv, ( member(T, Tables), get_dict(WK, T, Wv), get_dict(GK, T, Gv) ), Values),
    (   ( member(null-_, Values) ; member(_-null, Values) )
    ->  W = null, G = null
    ;   foldl([Wv-Gv, W0-G0, W1-G1]>>(W1 is W0 + Wv, G1 is G0 + Gv), Values, 0-0, W-G)
    ).

% affected(+Old, +New, -Dict): fails when nothing changed.
affected(op(P, _, E0, AS0, AE0, O0, S0, CS0, CE0), op(P, _, E, AS, AE, O, S, CS, CE),
         _{ pizzaId: P, changes: Changes,
            previous: _{ assembly: _{ employeeId: E0, startOffset: AS0, endOffset: AE0 },
                         cooking: _{ ovenId: O0, slot: S0, startOffset: CS0, endOffset: CE0 } },
            revised: _{ assembly: _{ employeeId: E, startOffset: AS, endOffset: AE },
                        cooking: _{ ovenId: O, slot: S, startOffset: CS, endOffset: CE } } }) :-
    findall(C, ( member(C-(X-Y), [ employee-(E0-E), assemblyStart-(AS0-AS), oven-(O0-O),
                                   slot-(S0-S), cookingStart-(CS0-CS) ]),
                 X \== Y ),
            Changes),
    Changes \== [].

% previous_still_feasible(+Instance, +Pizzas, +PrevOps, -Feasible, -Problems): the previous
% allocations of the pizzas that are still unstarted, checked against the current constraints
% (availability, fixed work, durations, nothing in the past) by the independent checker.
previous_still_feasible(instance(Groups, _, Employees, Ovens), Pizzas, PrevOps, Feasible, Problems) :-
    findall(P-Op, ( member(P, Pizzas), P = pizza(Id, _, _, A, _), integer(A),
                    once(( member(Op, PrevOps), arg(1, Op, Id) )) ),
            Pairs),
    pairs_keys_values(Pairs, Still, StillOps),
    check_schedule(instance(Groups, Still, Employees, Ovens), StillOps, Terms),
    maplist([T, S]>>format(string(S), "~q", [T]), Terms, Problems),
    (   Problems == [] -> Feasible = true ; Feasible = false ).