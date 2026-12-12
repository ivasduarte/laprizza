% Shared two-stage scheduling model of the LaPrizza AI service (Sprint 3: AI07, AI10, AI12).
% One model for every algorithm, so exhaustive search and heuristics are compared on the same
% rules (AI07: "use the same model for exhaustive sequencing and the two heuristics").
%
%   pizza -> assembly (one employee) -> cooking (one oven slot)
%
% Contents:
%   - duration rules of the Sprint 3 statement (assembly and cooking, in seconds);
%   - the instance term and its validation;
%   - the deterministic decoder: a sequence of pizzas -> a feasible schedule;
%   - the table-level objective (total waiting, then total readiness gap);
%   - an independent feasibility checker (does not reuse the decoder).
%
% Times are integer seconds from one plan origin (offset 0). The model never reads or changes
% the knowledge base: callers (AI07 from kb.pl facts, AI10 from a generated benchmark) build
% the instance term.
%
% Instance:
%   instance(Groups, Pizzas, Employees, Ovens)
%     group(GroupId, ConfirmedAt)                      table-service/order group
%     pizza(PizzaId, GroupId, ReleaseAt, AssemblySeconds, CookingSeconds)
%     employee(EmployeeId, AvailableFrom)
%     oven(OvenId, Slots, AvailableFrom)
%
% Schedule: list of
%   op(PizzaId, GroupId, EmployeeId, AssemblyStart, AssemblyEnd,
%      OvenId, Slot, CookingStart, CookingEnd)
% in dispatch (sequence) order.

:- module(schedule_model, [ assembly_seconds/2, cooking_seconds/2, pizza_durations/3,
                            assembly_seconds/3, cooking_seconds/3, pizza_durations/4,
                            statement_rule/1, timing_rule_from_dict/2, rule_for_size/3,
                            recipe_from_components/2,
                            validate_instance/1, instance_pizzas/2,
                            prepare/2, decode/3, decode_prepared/3,
                            objective/3, objective_key/3, key_better/2,
                            schedule_metrics/3, check_schedule/3,
                            op_dict/2 ]).

:- use_module(library(apply)).
:- use_module(library(lists)).
:- use_module(library(pairs)).
:- use_module(library(error)).
:- use_module(library(aggregate)).
:- use_module(library(yall)).          % compiles the lambdas (no copy at each call)

% ---------------------------------------------------------------------------------------------
% Duration rules (Sprint 3 statement, AI07 "Assembly Times" and "Cooking Times")
% ---------------------------------------------------------------------------------------------
% recipe(DoughUnits, SauceEntries, CheeseEntries, ToppingEntries)
%   DoughUnits: quantity of the selected dough in the pizza-size BOM (positive integer);
%   entries are BOM entries counted once (an aggregate topping counts once).
%
% Assembly = dough (20 + 5*DoughUnits)
%          + sauce (10 + 3*DoughUnits, only when the BOM has a sauce entry)
%          + 3 * (CheeseEntries + ToppingEntries)
% Cooking  = 60 + 10*(DoughUnits - 1) + 5*ToppingEntries   (sauce and cheese add nothing)

% The numbers come from a timing rule (versioned by the back end, one per pizza size):
%   timing_rule(DoughBase, DoughPerUnit, SauceBase, SaucePerDoughUnit, PerEntry,
%               CookBase, CookPerExtraDoughUnit, CookPerTopping)
% The statement values are kept in one place, statement_rule/1, for the callers that have no
% snapshot (AI10 benchmark, tests). The AI07 endpoint always uses the rule of the snapshot.

statement_rule(timing_rule(20, 5, 10, 3, 3, 60, 10, 5)).

assembly_seconds(Recipe, Seconds) :-
    statement_rule(Rule),
    assembly_seconds(Rule, Recipe, Seconds).

cooking_seconds(Recipe, Seconds) :-
    statement_rule(Rule),
    cooking_seconds(Rule, Recipe, Seconds).

pizza_durations(Recipe, Assembly, Cooking) :-
    statement_rule(Rule),
    pizza_durations(Rule, Recipe, Assembly, Cooking).

assembly_seconds(timing_rule(DoughBase, DoughPer, SauceBase, SaucePer, PerEntry, _, _, _),
                 recipe(Dough, Sauce, Cheese, Toppings), Seconds) :-
    check_recipe(recipe(Dough, Sauce, Cheese, Toppings)),
    DoughTime is DoughBase + DoughPer * Dough,
    (   Sauce > 0 -> SauceTime is SauceBase + SaucePer * Dough ; SauceTime = 0 ),
    Seconds is DoughTime + SauceTime + PerEntry * (Cheese + Toppings).

cooking_seconds(timing_rule(_, _, _, _, _, CookBase, CookPerDough, CookPerTopping),
                recipe(Dough, Sauce, Cheese, Toppings), Seconds) :-
    check_recipe(recipe(Dough, Sauce, Cheese, Toppings)),
    Seconds is CookBase + CookPerDough * (Dough - 1) + CookPerTopping * Toppings.

pizza_durations(Rule, Recipe, Assembly, Cooking) :-
    assembly_seconds(Rule, Recipe, Assembly),
    cooking_seconds(Rule, Recipe, Cooking).

% timing_rule_from_dict(+SizeRuleDict, -Rule): one element of sizeRules (back-end snapshot).
% Throws schedule_error(invalid_timing_rule(Problems)) listing every missing/invalid field.
timing_rule_from_dict(Dict, Rule) :-
    rule_fields(Fields),
    maplist(rule_value(Dict), Fields, Results),
    findall(Field, member(bad(Field), Results), Bad),
    (   Bad == []
    ->  findall(V, member(ok(V), Results), Values),
        Rule =.. [timing_rule|Values]
    ;   throw(schedule_error(invalid_timing_rule(Bad)))
    ).

rule_fields([ assemblyRule/doughBaseSeconds, assemblyRule/doughPerUnitSeconds,
              assemblyRule/sauceBaseSeconds, assemblyRule/saucePerDoughUnitSeconds,
              assemblyRule/perToppingOrCheeseEntrySeconds,
              cookingRule/baseDurationSeconds, cookingRule/perDoughUnitSeconds,
              cookingRule/perToppingEntrySeconds ]).

rule_value(Dict, Group/Key, Result) :-
    (   is_dict(Dict), get_dict(Group, Dict, G), is_dict(G), get_dict(Key, G, V),
        integer(V), V >= 0
    ->  Result = ok(V)
    ;   Result = bad(Group/Key)
    ).

% rule_for_size(+RuleVersionDict, +SizeId, -Rule): rule of the pizza size inside one rule version
% (activeRuleVersion of the snapshot). A size without rule is an error, never a default.
rule_for_size(RuleVersion, SizeId, Rule) :-
    (   is_dict(RuleVersion), get_dict(sizeRules, RuleVersion, SizeRules), is_list(SizeRules),
        member(SizeRule, SizeRules), is_dict(SizeRule), get_dict(pizzaSizeId, SizeRule, Id),
        same_text(Id, SizeId)
    ->  timing_rule_from_dict(SizeRule, Rule)
    ;   throw(schedule_error(missing_size_rule(SizeId)))
    ).

same_text(A, B) :-
    text_to_string(A, S),
    text_to_string(B, S).

% recipe_from_components(+Components, -Recipe): components of a queued pizza, each a dict
% with id, role (DOUGH | SAUCE | CHEESE | TOPPING) and stockUnits. The role is resolved by the
% back end; a missing or unknown role (null for custom component types) is an error.
%   DoughUnits = stockUnits of the single DOUGH entry (positive integer);
%   sauce, cheese and topping entries are counted once each; quantities are not validated again
%   (BOM cardinality rules belong to the earlier sprints).
recipe_from_components(Components, recipe(Units, Sauce, Cheese, Toppings)) :-
    must_be(list, Components),
    maplist(component_entry, Components, Entries),
    findall(Id, member(entry(unknown, Id, _), Entries), Unknown),
    findall(U, member(entry(dough, _, U), Entries), DoughUnits),
    entries_count(sauce, Entries, Sauce),
    entries_count(cheese, Entries, Cheese),
    entries_count(topping, Entries, Toppings),
    (   Unknown == [] -> P1 = [] ; P1 = [component_without_known_role(Unknown)] ),
    dough_problem(DoughUnits, P2),
    append(P1, P2, Problems),
    (   Problems == []
    ->  DoughUnits = [Units]
    ;   throw(schedule_error(invalid_recipe(Problems)))
    ).

component_entry(C, entry(Role, Id, Units)) :-
    (   is_dict(C), get_dict(role, C, R), role_atom(R, Role0) -> Role = Role0 ; Role = unknown ),
    (   is_dict(C), get_dict(id, C, Id0) -> Id = Id0 ; Id = '?' ),
    (   is_dict(C), get_dict(stockUnits, C, U0) -> Units = U0 ; Units = none ).

role_atom(Text, Role) :-
    text_to_string(Text, S),
    string_upper(S, Upper),
    memberchk(Upper-Role, ["DOUGH"-dough, "SAUCE"-sauce, "CHEESE"-cheese, "TOPPING"-topping]).

entries_count(Role, Entries, Count) :-
    aggregate_all(count, member(entry(Role, _, _), Entries), Count).

dough_problem([U], []) :- integer(U), U > 0, !.
dough_problem([U], [invalid_dough_units(U)]) :- !.
dough_problem(List, [dough_entries(N)]) :- length(List, N).     % none or more than one

check_recipe(recipe(Dough, Sauce, Cheese, Toppings)) :-
    !,
    must_be(positive_integer, Dough),
    must_be(nonneg, Sauce),
    must_be(nonneg, Cheese),
    must_be(nonneg, Toppings).
check_recipe(Other) :-
    type_error(recipe, Other).

% ---------------------------------------------------------------------------------------------
% Instance validation
% ---------------------------------------------------------------------------------------------
% Throws schedule_error(invalid_instance(Problems)) with every problem found, never defaults.

validate_instance(Instance) :-
    instance_problems(Instance, Problems),
    (   Problems == []
    ->  true
    ;   throw(schedule_error(invalid_instance(Problems)))
    ).

instance_problems(instance(Groups, Pizzas, Employees, Ovens), Problems) :-
    !,
    phrase(( group_problems(Groups),
             pizza_problems(Pizzas, Groups),
             employee_problems(Employees),
             oven_problems(Ovens),
             membership_problems(Groups, Pizzas) ), Problems).
instance_problems(Other, [not_an_instance(Other)]).

group_problems(Groups) -->
    { findall(G, member(group(G, _), Groups), Ids) },
    duplicates(group, Ids),
    foldl_dcg(group_problem, Groups).

group_problem(group(G, Conf)) -->
    !,
    ( { integer(Conf) } -> [] ; [invalid_value(group(G), confirmedAt, Conf)] ).
group_problem(Other) --> [malformed(group, Other)].

pizza_problems(Pizzas, Groups) -->
    ( { Pizzas == [] } -> [no_pizzas] ; [] ),
    { findall(P, member(pizza(P, _, _, _, _), Pizzas), Ids) },
    duplicates(pizza, Ids),
    foldl_dcg(pizza_problem(Groups), Pizzas).

pizza_problem(Groups, pizza(P, G, Release, A, C)) -->
    !,
    (   { memberchk(group(G, Conf), Groups) }
    ->  ( { integer(Release), Release >= Conf } -> []
        ; [release_before_confirmation(P, Release, Conf)] )
    ;   [unknown_group(P, G)]
    ),
    positive(pizza(P), assemblySeconds, A),
    positive(pizza(P), cookingSeconds, C).
pizza_problem(_, Other) --> [malformed(pizza, Other)].

employee_problems(Employees) -->
    ( { Employees == [] } -> [no_employees] ; [] ),
    { findall(E, member(employee(E, _), Employees), Ids) },
    duplicates(employee, Ids),
    foldl_dcg(employee_problem, Employees).

employee_problem(employee(E, From)) -->
    !, nonneg(employee(E), availableFrom, From).
employee_problem(Other) --> [malformed(employee, Other)].

oven_problems(Ovens) -->
    ( { Ovens == [] } -> [no_ovens] ; [] ),
    { findall(O, member(oven(O, _, _), Ovens), Ids) },
    duplicates(oven, Ids),
    foldl_dcg(oven_problem, Ovens).

oven_problem(oven(O, Slots, From)) -->
    !, positive(oven(O), slots, Slots), nonneg(oven(O), availableFrom, From).
oven_problem(Other) --> [malformed(oven, Other)].

% Every group must have at least one pizza: an empty group has no readiness time.
membership_problems(Groups, Pizzas) -->
    foldl_dcg(group_has_pizza(Pizzas), Groups).

group_has_pizza(Pizzas, group(G, _)) -->
    !,
    ( { memberchk(pizza(_, G, _, _, _), Pizzas) } -> [] ; [empty_group(G)] ).
group_has_pizza(_, _) --> [].

positive(What, Field, V) -->
    ( { integer(V), V > 0 } -> [] ; [invalid_value(What, Field, V)] ).
nonneg(What, Field, V) -->
    ( { integer(V), V >= 0 } -> [] ; [invalid_value(What, Field, V)] ).

duplicates(Kind, Ids) -->
    { msort(Ids, Sorted), dup_ids(Sorted, Dups) },
    ( { Dups == [] } -> [] ; [duplicate_ids(Kind, Dups)] ).

dup_ids([A, B|T], [A|D]) :- A == B, !, skip_same(A, T, T1), dup_ids(T1, D).
dup_ids([_|T], D) :- !, dup_ids(T, D).
dup_ids([], []).

skip_same(A, [B|T], R) :- A == B, !, skip_same(A, T, R).
skip_same(_, T, T).

foldl_dcg(G, Xs) --> foldl_dcg_(Xs, G).

foldl_dcg_([], _) --> [].
foldl_dcg_([X|Xs], G) --> call(G, X), foldl_dcg_(Xs, G).

instance_pizzas(instance(_, Pizzas, _, _), Pizzas).

% ---------------------------------------------------------------------------------------------
% Decoder: sequence -> schedule
% ---------------------------------------------------------------------------------------------
% Pizzas are dispatched in sequence order; each one is assigned before the next is considered
% (no later pizza is inserted into an earlier gap). For each pizza:
%   1. assembly is ready at ReleaseAt (>= ConfirmedAt, checked by validate_instance/1);
%   2. employee = best fit: among employees free by that time, the one that became free last;
%      if none is free, the one free earliest. Ties: declaration order;
%   3. cooking is ready at AssemblyEnd; oven slot chosen by the same best-fit rule over all
%      slots (ovens in declaration order, slots 1..Slots);
%   4. start = max(ready time, resource free time); end = start + duration.
% Best fit keeps earlier-free resources for later pizzas that become ready sooner.
% The rule is deterministic, so a sequence has exactly one schedule.

% prepare(+Instance, -Prepared): validated resource state, reused for every decoded sequence.
prepare(Instance, prepared(Emps, Slots)) :-
    validate_instance(Instance),
    Instance = instance(_, _, Employees, Ovens),
    maplist([employee(E, From), E-From]>>true, Employees, Emps),
    findall(slot(O, S)-From,
            ( member(oven(O, N, From), Ovens), between(1, N, S) ),
            Slots).

decode(Instance, Sequence, Schedule) :-
    prepare(Instance, Prepared),
    decode_prepared(Prepared, Sequence, Schedule).

% Sequence: list of pizza/5 terms (a permutation of the instance pizzas).
decode_prepared(prepared(Emps, Slots), Sequence, Schedule) :-
    decode_seq(Sequence, Emps, Slots, Schedule).

decode_seq([], _, _, []).
decode_seq([pizza(P, G, Release, A, C)|Ps], Emps0, Slots0,
           [op(P, G, E, AS, AE, O, S, CS, CE)|Ops]) :-
    best_fit(Emps0, Release, E, EFree),
    AS is max(Release, EFree), AE is AS + A,
    set_free(Emps0, E, AE, Emps1),
    best_fit(Slots0, AE, slot(O, S), SFree),
    CS is max(AE, SFree), CE is CS + C,
    set_free(Slots0, slot(O, S), CE, Slots1),
    decode_seq(Ps, Emps1, Slots1, Ops).

% best_fit(+Resources, +ReadyAt, -Resource, -Free)
best_fit([R0-F0|Rs], Ready, R, F) :-
    best_fit_(Rs, Ready, R0, F0, R, F).

best_fit_([], _, R, F, R, F).
best_fit_([R1-F1|Rs], Ready, R0, F0, R, F) :-
    (   better_fit(F1, F0, Ready)
    ->  best_fit_(Rs, Ready, R1, F1, R, F)
    ;   best_fit_(Rs, Ready, R0, F0, R, F)
    ).

% better_fit(+Candidate, +Current, +Ready): strictly better, so ties keep declaration order.
better_fit(F1, F0, Ready) :-
    (   F0 =< Ready
    ->  F1 =< Ready, F1 > F0          % both free: the one freed last
    ;   ( F1 =< Ready -> true ; F1 < F0 )   % current busy: any free one, or freed earlier
    ).

set_free([R-_|Rs], R, F, [R-F|Rs]) :- !.
set_free([X|Rs], R, F, [X|Rs1]) :- set_free(Rs, R, F, Rs1).

% ---------------------------------------------------------------------------------------------
% Objective (lexicographic): 1) sum of table waiting times; 2) sum of readiness gaps
% ---------------------------------------------------------------------------------------------
% Waiting(g) = last cooking end of g - ConfirmedAt(g); Gap(g) = last - first cooking end.
% Every group has equal weight; a single-pizza group has gap 0.

% objective_key(+Groups, +Schedule, -Wait-Gap)
objective_key(Groups, Schedule, Wait-Gap) :-
    group_ready_times(Schedule, ByGroup),
    foldl(add_group(Groups), ByGroup, 0-0, Wait-Gap).

add_group(Groups, G-(First-Last), W0-G0, W-Gp) :-
    memberchk(group(G, Conf), Groups),
    W is W0 + Last - Conf,
    Gp is G0 + Last - First.

% ByGroup: GroupId-(FirstReady-LastReady), sorted by GroupId.
group_ready_times(Schedule, ByGroup) :-
    maplist([op(_, G, _, _, _, _, _, _, CE), G-CE]>>true, Schedule, Pairs),
    keysort(Pairs, Sorted),
    group_pairs_by_key(Sorted, Grouped),
    maplist([G-Ends, G-(First-Last)]>>(min_list(Ends, First), max_list(Ends, Last)),
            Grouped, ByGroup).

objective(Instance, Schedule, Key) :-
    Instance = instance(Groups, _, _, _),
    objective_key(Groups, Schedule, Key).

% key_better(+A, +B): A is strictly better than B (lexicographic, both minimised).
key_better(W1-G1, W2-G2) :-
    (   W1 < W2 -> true
    ;   W1 =:= W2, G1 < G2
    ).

% schedule_metrics(+Instance, +Schedule, -Metrics): everything AI07 must report, in seconds.
schedule_metrics(instance(Groups, _, _, _), Schedule, Metrics) :-
    group_ready_times(Schedule, ByGroup),
    maplist(group_metric(Groups), ByGroup, Tables),
    objective_key(Groups, Schedule, Wait-Gap),
    maplist([op(_, _, _, _, _, _, _, _, CE), CE]>>true, Schedule, Ends),
    max_list(Ends, Finish),
    Metrics = _{ totalWaitingSeconds: Wait, totalReadinessGapSeconds: Gap,
                 planFinishSeconds: Finish, tables: Tables }.

group_metric(Groups, G-(First-Last),
             _{ groupId: G, confirmedAt: Conf, firstReadyAt: First, lastReadyAt: Last,
                waitingSeconds: W, readinessGapSeconds: Gap }) :-
    memberchk(group(G, Conf), Groups),
    W is Last - Conf,
    Gap is Last - First.

op_dict(op(P, G, E, AS, AE, O, S, CS, CE),
        _{ pizzaId: P, groupId: G,
           assembly: _{ employeeId: E, start: AS, end: AE, duration: AD },
           cooking: _{ ovenId: O, slot: S, start: CS, end: CE, duration: CD } }) :-
    AD is AE - AS,
    CD is CE - CS.

% ---------------------------------------------------------------------------------------------
% Independent feasibility check (used by tests and as a guard for any algorithm)
% ---------------------------------------------------------------------------------------------
% check_schedule(+Instance, +Schedule, -Problems): [] when feasible. Checks each rule directly
% instead of replaying the decoder, so a decoder bug cannot hide itself.

check_schedule(instance(Groups, Pizzas, Employees, Ovens), Schedule, Problems) :-
    phrase(( coverage(Pizzas, Schedule),
             foldl_dcg(op_rules(Groups, Pizzas, Employees, Ovens), Schedule),
             no_overlap(employee, Schedule),
             no_overlap(slot, Schedule) ), Problems).

coverage(Pizzas, Schedule) -->
    { maplist([pizza(P, _, _, _, _), P]>>true, Pizzas, Expected0), msort(Expected0, Expected),
      maplist([op(P, _, _, _, _, _, _, _, _), P]>>true, Schedule, Got0), msort(Got0, Got) },
    ( { Expected == Got } -> [] ; [coverage(expected(Expected), scheduled(Got))] ).

op_rules(Groups, Pizzas, Employees, Ovens, op(P, G, E, AS, AE, O, S, CS, CE)) -->
    (   { memberchk(pizza(P, G0, Release, A, C), Pizzas) }
    ->  rule(G == G0, wrong_group(P)),
        { memberchk(group(G0, Conf), Groups) },
        rule(AS >= Release, assembly_before_release(P)),
        rule(AS >= Conf, assembly_before_confirmation(P)),
        rule(AE - AS =:= A, wrong_assembly_duration(P)),
        rule(CS >= AE, cooking_before_assembly_end(P)),
        rule(CE - CS =:= C, wrong_cooking_duration(P)),
        (   { memberchk(employee(E, EFrom), Employees) }
        ->  rule(AS >= EFrom, employee_unavailable(P, E))
        ;   [unknown_employee(P, E)]
        ),
        (   { memberchk(oven(O, Slots, OFrom), Ovens) }
        ->  rule(( integer(S), S >= 1, S =< Slots ), unknown_slot(P, O, S)),
            rule(CS >= OFrom, oven_unavailable(P, O))
        ;   [unknown_oven(P, O)]
        )
    ;   [unknown_pizza(P)]
    ).

rule(Goal, Problem) --> ( { call(Goal) } -> [] ; [Problem] ).

% Intervals on the same employee / oven slot must not overlap (end == next start is fine).
no_overlap(Kind, Schedule) -->
    { findall(R-(S-E-P), ( member(Op, Schedule), interval(Kind, Op, R, S, E, P) ), Pairs),
      keysort(Pairs, Sorted), group_pairs_by_key(Sorted, ByRes),
      findall(overlap(Kind, R, P1, P2),
              ( member(R-Is, ByRes), msort(Is, Ordered),
                nextto(_-E1-P1, S2-_-P2, Ordered), S2 < E1 ),
              Overlaps) },
    Overlaps.

interval(employee, op(P, _, E, AS, AE, _, _, _, _), E, AS, AE, P).
interval(slot, op(P, _, _, _, _, O, S, CS, CE), O/S, CS, CE, P).