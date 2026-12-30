% Readiness-gap post-optimization (AI12.15).
% The decoder starts every cooking as early as possible, so the first pizzas of a table can be ready
% long before the last one. This step starts some cookings later, only when that lowers the total
% readiness gap. Every method uses it on every schedule it compares, the exhaustive search
% included, so they are still compared on the same rules.
%
% What never changes: the assemblies, the oven slot of each pizza, the order of the pizzas in each
% slot, and the time the last pizza of each table is ready. So the total waiting is the same, and
% the ready times promised to the accepted orders (AI08) are kept.
%
% Rule, with Last(g) and First(g) the last and first ready times of table g:
%   1. from the end to the beginning of each slot, the latest end of each cooking: not after
%      Last(g), not after the start of the next cooking of the slot, outside the busy periods;
%   2. Target(g) = the smallest latest end of table g; the pizzas already cooked or in the oven
%      count with their real end, which does not move;
%   3. from the beginning to the end of each slot, each cooking moves only what is needed: until it
%      ends at Target(g) or later, or to leave the slot free for one that moved.
%
% Every latest end of step 1 is the largest one possible at the same time as all the others, so
% no other delay gives a smaller gap to any table, for that sequence, slots and total waiting.
% Without a smaller gap nothing moves. A schedule with blocked work (AI08) is not changed: its
% objective is infinite with any start.
%
% Cost for N pizzas: O(N log N), without busy periods.

:- module(readiness_gap, [ close_readiness_gaps/4, decode_closing_gaps/4, improving_schedule/6 ]).

:- use_module(library(apply)).
:- use_module(library(assoc)).
:- use_module(library(lists)).
:- use_module(library(pairs)).
:- use_module(schedule_model).

% decode_closing_gaps(+Prepared, +Groups, +Sequence, -Schedule): the schedule of a sequence.
decode_closing_gaps(Prepared, Groups, Sequence, Schedule) :-
    decode_prepared(Prepared, Sequence, Schedule0),
    close_readiness_gaps(Prepared, Groups, Schedule0, Schedule).

% improving_schedule(+Prepared, +Groups, +Schedule0, +Best, -Key, -Schedule)
% True when Schedule0, with its gaps closed, is strictly better than Best (a key of schedule_key/3,
% or none). The step does not change the waiting, so it is skipped when the waiting already decides.
improving_schedule(Prepared, Groups, Schedule0, Best, Key, Schedule) :-
    (   Best == none -> true
    ;   schedule_key(Groups, Schedule0, Blocked-(Wait-_)),
        schedule_key_better(Blocked-(Wait-0), Best)
    ),
    close_readiness_gaps(Prepared, Groups, Schedule0, Schedule),
    schedule_key(Groups, Schedule, Key),
    ( Best == none -> true ; schedule_key_better(Key, Best) ).

% close_readiness_gaps(+Prepared, +Groups, +Schedule0, -Schedule)
%   Prepared   of schedule_model:prepare/2 (busy periods of the slots, started work included)
%   Schedule0  of the decoder: in dispatch order, so the cookings of a slot are in time order
close_readiness_gaps(prepared(_, Slots), Groups, Schedule0, Schedule) :-
    group_ready_times(Groups, Schedule0, Ready),
    (   \+ ( member(_-(_-Last), Ready), \+ integer(Last) ),
        once(( member(_-(First-Last1), Ready), First < Last1 )),
        slot_queues(Schedule0, Slots, Queues),
        ord_list_to_assoc(Ready, ReadyOf),
        latest_ends(Queues, ReadyOf, Latest),
        targets(Groups, Latest, Targets),
        once(( member(G-Target, Targets), get_assoc(G, ReadyOf, First1-_), Target > First1 ))
    ->  ord_list_to_assoc(Targets, TargetOf),
        foldl(delay_queue(TargetOf), Queues, [], Moved),
        keysort(Moved, Ordered),
        pairs_values(Ordered, Schedule)
    ;   Schedule = Schedule0
    ).

% slot_queues(+Schedule, +Slots, -Queues): queue(Busy, [Position-Op]) of each slot in use.
slot_queues(Schedule, Slots, Queues) :-
    number_ops(Schedule, 1, Pairs),
    keysort(Pairs, Sorted),
    group_pairs_by_key(Sorted, BySlot),
    maplist(slot_queue(Slots), BySlot, Queues).

number_ops([], _, []).
number_ops([Op|Ops], N, [slot(O, S)-(N-Op)|Pairs]) :-
    arg(6, Op, O), arg(7, Op, S),
    N1 is N + 1,
    number_ops(Ops, N1, Pairs).

slot_queue(Slots, Slot-Items, queue(Busy, Items)) :-
    memberchk(Slot-res(_, Busy), Slots).

% latest_ends(+Queues, +ReadyOf, -Latest): GroupId-End of every planned cooking (step 1).
latest_ends(Queues, ReadyOf, Latest) :-
    foldl(latest_queue(ReadyOf), Queues, [], Latest).

latest_queue(ReadyOf, queue(Busy, Items), Latest0, Latest) :-
    reverse(Items, Backwards),
    reverse(Busy, BusyBackwards),
    latest_items(Backwards, inf, BusyBackwards, ReadyOf, Latest0, Latest).

latest_items([], _, _, _, Latest, Latest).
latest_items([_-op(_, G, _, _, _, _, _, CS, CE)|Items], NextStart, Busy, ReadyOf, Latest0, Latest) :-
    get_assoc(G, ReadyOf, _-Last),
    ( Last =< NextStart -> End0 = Last ; End0 = NextStart ),
    Duration is CE - CS,
    last_fit(Busy, End0, Duration, End),
    Start is End - Duration,
    latest_items(Items, Start, Busy, ReadyOf, [G-End|Latest0], Latest).

% last_fit(+BusyFromTheLast, +End0, +Duration, -End): latest End =< End0 where [End - Duration, End)
% overlaps no busy period. The periods come by descending start.
last_fit([], End, _, End).
last_fit([BS-BE|Busy], End0, Duration, End) :-
    (   BS < End0, End0 - Duration < BE -> End1 = BS ; End1 = End0 ),
    last_fit(Busy, End1, Duration, End).

% targets(+Groups, +Latest, -Targets): GroupId-Target, by GroupId (step 2).
targets(Groups, Latest, Targets) :-
    fixed_ops(Groups, FixedOps),
    foldl(fixed_end, FixedOps, Latest, All),
    keysort(All, Sorted),
    group_pairs_by_key(Sorted, ByGroup),
    maplist(smallest_end, ByGroup, Targets).

fixed_end(op(_, G, _, _, _, _, _, _, CE), Ends, [G-CE|Ends]).

smallest_end(G-Ends, G-Target) :- min_list(Ends, Target).

% delay_queue(+TargetOf, +Queue, +Moved0, -Moved): Position-Op with the new cooking times (step 3).
delay_queue(TargetOf, queue(Busy, Items), Moved0, Moved) :-
    delay_items(Items, 0, Busy, TargetOf, Moved0, Moved).

delay_items([], _, _, _, Moved, Moved).
delay_items([N-op(P, G, E, AS, AE, O, S, CS0, CE0)|Items], Free, Busy, TargetOf, Moved0, Moved) :-
    get_assoc(G, TargetOf, Target),
    Duration is CE0 - CS0,
    Ready is max(CS0, Target - Duration),
    earliest_start(Ready, Free, Duration, Busy, CS),
    CE is CS + Duration,
    delay_items(Items, CE, Busy, TargetOf, [N-op(P, G, E, AS, AE, O, S, CS, CE)|Moved0], Moved).
