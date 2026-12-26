% The shared example of the scheduling contract (fixtures/schedule-example.json), for the tests.
%
%   shared_example(-Doc)    the whole document: request, snapshot and result. It has an order already
%                           started (grp-t00: one pizza ready, one in the oven) and two waiting ones.
%   waiting_example(-Doc)   the same document without the started order: the base that most tests
%                           change. The started order was chosen so that the waiting pizzas have the
%                           same activities with and without it; only the totals are different.

:- module(schedule_example, [shared_example/1, waiting_example/1]).

:- use_module(library(apply)).
:- use_module(library(lists)).
:- use_module(library(http/json)).

shared_example(Doc) :-
    setup_call_cleanup(open('fixtures/schedule-example.json', read, In, [encoding(utf8)]),
                       json_read_dict(In, Doc), close(In)).

waiting_example(Doc) :-
    shared_example(Doc0),
    Queue = Doc0.snapshot.queue, Result = Doc0.result,
    exclude(started_group(id), Queue.groups, Groups),
    exclude(started_group(groupId), Queue.pizzas, Pizzas),
    exclude(started_group(groupId), Result.activities, Activities),
    exclude(started_group(groupId), Result.tables, Tables),
    maplist([P, Id]>>get_dict(id, P, Id), Pizzas, Ids),
    include([Id]>>memberchk(Id, Ids), Result.dispatchSequence, Sequence),
    sum_of(waitingSeconds, Tables, Waiting),
    sum_of(readinessGapSeconds, Tables, Gap),
    Doc = Doc0.put(snapshot/queue, _{ groups: Groups, pizzas: Pizzas })
              .put(result/activities, Activities)
              .put(result/tables, Tables)
              .put(result/dispatchSequence, Sequence)
              .put(result/objective/totalWaitingSeconds, Waiting)
              .put(result/objective/totalReadinessGapSeconds, Gap).

started_group(Key, Dict) :- get_dict(Key, Dict, "grp-t00").

sum_of(Key, Dicts, Sum) :-
    maplist([D, V]>>get_dict(Key, D, V), Dicts, Vs),
    sum_list(Vs, Sum).
