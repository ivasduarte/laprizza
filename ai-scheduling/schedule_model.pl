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
%     group(GroupId, ConfirmedAt, Fixed)               (AI08) with work that never moves:
%       Fixed = [fixed(PizzaId, EmployeeId, AssemblyStart, AssemblyEnd,
%                      OvenId, Slot, CookingStart, CookingEnd)]
%       pizzas whose cooking already started (in progress or completed), with their real times
%       (offsets may be negative). They are not sequenced, but they occupy their employee and
%       slot and count in the table objective (a ready first pizza fixes the first readiness).
%     pizza(PizzaId, GroupId, ReleaseAt, AssemblySeconds, CookingSeconds)
%     pizza(PizzaId, GroupId, ReleaseAt, assembled(EmployeeId, Start, End), CookingSeconds)
%       (AI08) assembly started or done: it never moves; only the cooking is planned, ready at
%       End and never before 0.
%     employee(EmployeeId, AvailableFrom) or employee(EmployeeId, AvailableFrom, Busy)
%     oven(OvenId, Slots, AvailableFrom) or oven(OvenId, Slots, AvailableFrom, Busy)
% 
% Busy (AI08): periods in which the resource cannot work. Employee: [Start-End];
% oven: [busy(Slot, Start, End)]. Start < end, integer offsets (End may be inf: never again); 
% periods may overlap. The shorter forms means Busy = [].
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
                            schedule_key/3, schedule_key_better/2,
                            group_ready_times/3, earliest_start/5,
                            schedule_metrics/3, check_schedule/3,
                            op_dict/2, group_parts/4, fixed_ops/2, op_blocked/2 ]).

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
    { findall(G, ( member(R, Groups), group_parts(R, G, _, _) ), Ids) },
    duplicates(group, Ids),
    foldl_dcg(group_problem, Groups).

group_problem(R) -->
    { group_parts(R, G, Conf, Fixed) }, !,
    ( { integer(Conf) } -> [] ; [invalid_value(group(G), confirmedAt, Conf)] ),
    (   { is_list(Fixed) }
    ->  foldl_dcg(fixed_problem(G), Fixed)
    ;   [invalid_value(group(G), fixed, Fixed)]
    ).
group_problem(Other) --> [malformed(group, Other)].

% Real times of fixed work: assembly, then cooking, each with a positive length.
fixed_problem(_, fixed(P, _, AS, AE, _, S, CS, CE)) -->
    !,
    (   { maplist(integer, [AS, AE, S, CS, CE]), S >= 1, AS < AE, AE =< CS, CS < CE } -> []
    ;   [invalid_fixed_work(P)]
    ).
fixed_problem(G, Other) --> [malformed(fixed, G, Other)].

% group_parts/4 accepts both forms of a group (with or without fixed work).
group_parts(group(G, Conf), G, Conf, []).
group_parts(group(G, Conf, Fixed), G, Conf, Fixed).

% Both are called for every decoded sequence (exhaustive search): first the cheap checks.
group_confirmation(Groups, G, Conf) :-
    (   memberchk(group(G, Conf0), Groups) -> Conf = Conf0
    ;   memberchk(group(G, Conf0, _), Groups) -> Conf = Conf0
    ).

% fixed_ops(+Groups, -Ops): the fixed work as op/9 terms (same shape as the schedule).
fixed_ops(Groups, Ops) :-
    (   memberchk(group(_, _, _), Groups)
    ->  findall(op(P, G, E, AS, AE, O, S, CS, CE),
                ( member(group(G, _, Fixed), Groups), is_list(Fixed),
                  member(fixed(P, E, AS, AE, O, S, CS, CE), Fixed) ),
                Ops)
    ;   Ops = []
    ).

pizza_problems(Pizzas, Groups) -->
    { fixed_ops(Groups, FixedOps) },
    ( { Pizzas == [], FixedOps == [] } -> [no_pizzas] ; [] ),
    { findall(P, member(pizza(P, _, _, _, _), Pizzas), Ids0),
      findall(P, member(op(P, _, _, _, _, _, _, _, _), FixedOps), FixedIds),
      append(Ids0, FixedIds, Ids) },
    duplicates(pizza, Ids),
    foldl_dcg(pizza_problem(Groups), Pizzas).

pizza_problem(Groups, pizza(P, G, Release, A, C)) -->
    !,
    (   { group_confirmation(Groups, G, Conf) }
    ->  ( { integer(Release), Release >= Conf } -> []
        ; [release_before_confirmation(P, Release, Conf)] )
    ;   [unknown_group(P, G)]
    ),
    assembly_problem(P, A),
    positive(pizza(P), cookingSeconds, C).
pizza_problem(_, Other) --> [malformed(pizza, Other)].

assembly_problem(P, assembled(_, AS, AE)) --> !,
    (   { integer(AS), integer(AE), AS < AE } -> []
    ;   [invalid_value(pizza(P), assembly, assembled(AS, AE))]
    ).
assembly_problem(P, A) -->
    positive(pizza(P), assemblySeconds, A).

employee_problems(Employees) -->
    ( { Employees == [] } -> [no_employees] ; [] ),
    { findall(E, ( member(R, Employees), employee_parts(R, E, _, _) ), Ids) },
    duplicates(employee, Ids),
    foldl_dcg(employee_problem, Employees).

employee_problem(R) -->
    { employee_parts(R, E, From, Busy) }, !,
    nonneg(employee(E), availableFrom, From),
    busy_problems(employee(E), none, Busy).
employee_problem(Other) --> [malformed(employee, Other)].

oven_problems(Ovens) -->
    ( { Ovens == [] } -> [no_ovens] ; [] ),
    { findall(O, ( member(R, Ovens), oven_parts(R, O, _, _, _) ), Ids) },
    duplicates(oven, Ids),
    foldl_dcg(oven_problem, Ovens).

oven_problem(R) -->
    { oven_parts(R, O, Slots, From, Busy) }, !,
    positive(oven(O), slots, Slots), nonneg(oven(O), availableFrom, From),
    busy_problems(oven(O), Slots, Busy).
oven_problem(Other) --> [malformed(oven, Other)].

% employee_parts/4 and oven_parts/5 accept both forms of a resource (with or without Busy).
employee_parts(employee(E, From), E, From, []).
employee_parts(employee(E, From, Busy), E, From, Busy).

oven_parts(oven(O, Slots, From), O, Slots, From, []).
oven_parts(oven(O, Slots, From, Busy), O, Slots, From, Busy).

% busy_problems(+What, +SlotsOrNone, +Busy): employees use Start-End, ovens busy(Slot, Start, End).
busy_problems(What, Slots, Busy) -->
    (   { is_list(Busy) }
    ->  foldl_dcg(busy_problem(What, Slots), Busy)
    ;   [invalid_value(What, busy, Busy)]
    ).

busy_problem(What, none, Start-End) --> !,
    busy_interval(What, Start-End).
busy_problem(What, Slots, busy(Slot, Start, End)) -->
    { Slots \== none }, !,
    (   { integer(Slot), integer(Slots), Slot >= 1, Slot =< Slots } -> []
    ;   [invalid_busy_slot(What, Slot)]
    ),
    busy_interval(What, Start-End).
busy_problem(What, _, Other) --> [invalid_busy_period(What, Other)].

% End may be inf: the resource never works again from Start
% (the decoder uses another resource of the same type; the snapshot guarantees one exists).
busy_interval(What, Start-End) -->
    (   { integer(Start), ( integer(End) ; float(End), End =:= inf ), Start < End } -> []
    ;   [invalid_busy_period(What, Start-End)]
    ).

% Every group must have at least one pizza: an empty group has no readiness time.
membership_problems(Groups, Pizzas) -->
    foldl_dcg(group_has_pizza(Pizzas), Groups).

group_has_pizza(Pizzas, R) -->
    { group_parts(R, G, _, Fixed) }, !,
    ( { memberchk(pizza(_, G, _, _, _), Pizzas) ; Fixed = [_|_] } -> [] 
    ; [empty_group(G)] 
    ).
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
%   2. each employee gets its earliest feasible start: not before the ready time, not before
%      the employee is free, and the whole activity outside its busy periods (an activity is
%      never split). Employee = best fit: the earliest start; ties: the one that became free
%      last; then declaration order;
%   3. cooking is ready at AssemblyEnd; oven slot chosen by the same best-fit rule over all
%      slots (ovens in declaration order, slots 1..Slots);
%   4. end = start + duration.
% Without busy periods this is the AI07 rule (among free resources the one freed last, else the
% one freed earliest). Best fit keeps earlier-free resources for later pizzas that become ready
% sooner. The rule is deterministic, so a sequence has exactly one schedule.

% Fixed work (AI08): the assemblies and cookings that already started are busy periods of their
% employee / slot, so planned work never overlaps them; a pizza already assembled only gets a
% cooking slot (step 3), ready at its assembly end and never before 0.

% prepare(+Instance, -Prepared): validated resource state, reused for every decoded sequence.
% Each resource is Id-res(FreeFrom, SortedBusyPeriods).
prepare(Instance, prepared(Emps, Slots)) :-
    validate_instance(Instance),
    Instance = instance(Groups, Pizzas, Employees, Ovens),
    fixed_occupation(Groups, Pizzas, Occupation),
    maplist(employee_state(Occupation), Employees, Emps),
    findall(slot(O, S)-res(From, SlotBusy),
            ( member(R, Ovens), oven_parts(R, O, N, From, Busy), between(1, N, S),
              slot_busy(Occupation, O, Busy, S, SlotBusy) ),
            Slots).

% fixed_occupation(+Groups, +Pizzas, -Occupation): Resource-(Start-End) of the work that
% already started; Resource = employee Id | slot(OvenId, Slot).
fixed_occupation(Groups, Pizzas, Occupation) :-
    fixed_ops(Groups, FixedOps),
    findall(E-(AS-AE), member(op(_, _, E, AS, AE, _, _, _, _), FixedOps), FromFixed),
    findall(E-(AS-AE), member(pizza(_, _, _, assembled(E, AS, AE), _), Pizzas), FromAssembled),
    findall(slot(O, S)-(CS-CE), member(op(_, _, _, _, _, O, S, CS, CE), FixedOps), FromCooking),
    append([FromFixed, FromAssembled, FromCooking], Occupation).

employee_state(Occupation, R, E-res(From, Sorted)) :-
    employee_parts(R, E, From, Busy),
    findall(P, member(E-P, Occupation), Occupied),
    append(Busy, Occupied, All),
    msort(All, Sorted).

slot_busy(Occupation, Oven, Busy, Slot, Sorted) :-
    findall(Start-End, member(busy(Slot, Start, End), Busy), Periods),
    findall(P, member(slot(Oven, Slot)-P, Occupation), Occupied),
    append(Periods, Occupied, All),
    msort(All, Sorted).

decode(Instance, Sequence, Schedule) :-
    prepare(Instance, Prepared),
    decode_prepared(Prepared, Sequence, Schedule).

% Sequence: list of pizza/5 terms (a permutation of the instance pizzas).
decode_prepared(prepared(Emps, Slots), Sequence, Schedule) :-
    decode_seq(Sequence, Emps, Slots, Schedule).

decode_seq([], _, _, []).
decode_seq([pizza(P, G, _, assembled(E, AS, AE), C)|Ps], Emps, Slots0,
           [op(P, G, E, AS, AE, O, S, CS, CE)|Ops]) :-
    !,
    Ready is max(AE, 0),                        % never planned in the past
    best_fit(Slots0, Ready, C, slot(O, S), CS),
    time_plus(CS, C, CE),
    take(Slots0, slot(O, S), CE, Slots1),
    decode_seq(Ps, Emps, Slots1, Ops).
decode_seq([pizza(P, G, Release, A, C)|Ps], Emps0, Slots0,
           [op(P, G, E, AS, AE, O, S, CS, CE)|Ops]) :-
    best_fit(Emps0, Release, A, E, AS),
    time_plus(AS, A, AE),
    take(Emps0, E, AE, Emps1),
    best_fit(Slots0, AE, C, slot(O, S), CS),
    time_plus(CS, C, CE),
    take(Slots0, slot(O, S), CE, Slots1),
    decode_seq(Ps, Emps1, Slots1, Ops).

% best_fit(+Resources, +ReadyAt, +Duration, -Resource, -Start)
best_fit([R0-res(F0, B0)|Rs], Ready, Duration, R, Start) :-
    earliest_start(Ready, F0, Duration, B0, S0),
    best_fit_(Rs, Ready, Duration, R0, S0, F0, R, Start).

best_fit_([], _, _, R, S, _, R, S).
best_fit_([R1-res(F1, B1)|Rs], Ready, Duration, R0, S0, F0, R, S) :-
    earliest_start(Ready, F1, Duration, B1, S1),
    (   better_fit(S1, F1, S0, F0)
    ->  best_fit_(Rs, Ready, Duration, R1, S1, F1, R, S)
    ;   best_fit_(Rs, Ready, Duration, R0, S0, F0, R, S)
    ).

% better_fit(+Start1, +Free1, +Start0, +Free0): candidate strictly better than the current one
% (earlier start, then freed last), so ties keep declaration order.
better_fit(S1, F1, S0, F0) :-
    (   S1 < S0 -> true
    ;   S1 =:= S0, F1 > F0
    ).

% earliest_start(+Ready, +Free, +Duration, +SortedBusy, -Start): first instant >= Ready and >= Free
% where [Start, Start + Duration) overlaps no busy period.
earliest_start(Ready, Free, Duration, Busy, Start) :-
    T0 is max(Ready, Free),
    first_fit(Busy, T0, Duration, Start).

first_fit([], T, _, T).
first_fit([BS-BE|Bs], T, Duration, Start) :-
    (   BE =< T                         % the period is already over
    ->  first_fit(Bs, T, Duration, Start)
    ;   T + Duration =< BS              % the activity ends before the period starts
    ->  Start = T
    ;   T1 is max(T, BE),               % otherwise wait until the period ends
        first_fit(Bs, T1, Duration, Start)
    ).

% take(+Resources, +Resource, +End, -Resources1): the resource is busy until End; blocked work
% (AI08, infinite End) takes nothing, so it never blocks the pizzas that come after it.
take(Resources, R, End, Resources1) :-
    (   integer(End) -> set_free(Resources, R, End, Resources1) ; Resources1 = Resources ).

set_free([R-res(_, B)|Rs], R, F, [R-res(F, B)|Rs]) :- !.
set_free([X|Rs], R, F, [X|Rs1]) :- set_free(Rs, R, F, Rs1).

% ---------------------------------------------------------------------------------------------
% Objective (lexicographic): 1) sum of table waiting times; 2) sum of readiness gaps
% ---------------------------------------------------------------------------------------------
% Waiting(g) = last cooking end of g - ConfirmedAt(g); Gap(g) = last - first cooking end.
% Every group has equal weight; a single-pizza group has gap 0.

% Fixed work (AI08) counts with its real cooking end: the confirmation is never reset, and a
% pizza already ready keeps the first readiness of its group.

% objective_key(+Groups, +Schedule, -Wait-Gap)
objective_key(Groups, Schedule, Wait-Gap) :-
    group_ready_times(Groups, Schedule, ByGroup),
    foldl(add_group(Groups), ByGroup, 0-0, Wait-Gap).

add_group(Groups, G-(First-Last), W0-G0, W-Gp) :-
    group_confirmation(Groups, G, Conf),
    span(Conf, Last, Wait),
    span(First, Last, Gap),
    time_plus(W0, Wait, W),
    time_plus(G0, Gap, Gp).

% ByGroup: GroupId-(FirstReady-LastReady), sorted by GroupId; planned and fixed cooking ends.
group_ready_times(Groups, Schedule, ByGroup) :-
    fixed_ops(Groups, FixedOps),
    append(FixedOps, Schedule, All),
    maplist([op(_, G, _, _, _, _, _, _, CE), G-CE]>>true, All, Pairs),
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

% schedule_key(+Groups, +Schedule, -Key): Key = Blocked-(Wait-Gap), the comparison used by every
% search (AI10, AI12). Blocked work (AI08) makes the waiting infinite, so plans that cannot be done
% are first compared by the number of blocked activities (fewer is better); they are only counted
% when the waiting is infinite.
schedule_key(Groups, Schedule, Blocked-(Wait-Gap)) :-
    objective_key(Groups, Schedule, Wait-Gap),
    (   integer(Wait) -> Blocked = 0
    ;   aggregate_all(count, ( member(Op, Schedule), op_blocked(Op, _) ), Blocked)
    ).

% schedule_key_better(+A, +B): A is strictly better than B.
schedule_key_better(B1-K1, B2-K2) :-
    (   B1 < B2 -> true
    ;   B1 =:= B2, key_better(K1, K2)
    ).

% schedule_metrics(+Instance, +Schedule, -Metrics): everything AI07 must report, in seconds.
schedule_metrics(instance(Groups, _, _, _), Schedule, Metrics) :-
    group_ready_times(Groups, Schedule, ByGroup),
    maplist(group_metric(Groups), ByGroup, Tables),
    objective_key(Groups, Schedule, Wait-Gap),
    fixed_ops(Groups, FixedOps),
    append(FixedOps, Schedule, All),
    maplist([op(_, _, _, _, _, _, _, _, CE), CE]>>true, All, Ends),
    max_list(Ends, Finish),
    Metrics = _{ totalWaitingSeconds: Wait, totalReadinessGapSeconds: Gap,
                 planFinishSeconds: Finish, tables: Tables }.

group_metric(Groups, G-(First-Last),
             _{ groupId: G, confirmedAt: Conf, firstReadyAt: First, lastReadyAt: Last,
                waitingSeconds: W, readinessGapSeconds: Gap }) :-
    group_confirmation(Groups, G, Conf),
    span(Conf, Last, W),
    span(First, Last, Gap).

op_dict(op(P, G, E, AS, AE, O, S, CS, CE),
        _{ pizzaId: P, groupId: G,
           assembly: _{ employeeId: E, start: AS, end: AE, duration: AD },
           cooking: _{ ovenId: O, slot: S, start: CS, end: CE, duration: CD } }) :-
    span(AS, AE, AD),
    span(CS, CE, CD).

% span(+Start, +End, -Length): End - Start, or inf for blocked work (AI08): an activity that no
% resource can ever take has infinite times, and inf - inf is undefined.
span(Start, End, Length) :-
    (   infinite(End) -> Length = End ; Length is End - Start ).

% time_plus(+A, +B, -Sum): A + B, inf when either is inf (SWI raises float_overflow on inf + 1).
time_plus(A, B, Sum) :-
    (   infinite(A) -> Sum = A
    ;   infinite(B) -> Sum = B
    ;   Sum is A + B
    ).

infinite(X) :- float(X), X =:= inf.

% op_blocked(+Op, -Activity): the op could not be planned (AI08): no employee (assembly) or no
% oven slot (cooking) will ever be usable for it, so its decoded start is infinite.
op_blocked(op(_, _, _, AS, _, _, _, CS, _), Activity) :-
    (   \+ integer(AS) -> Activity = assembly
    ;   \+ integer(CS) -> Activity = cooking
    ).

% ---------------------------------------------------------------------------------------------
% Independent feasibility check (used by tests and as a guard for any algorithm)
% ---------------------------------------------------------------------------------------------
% check_schedule(+Instance, +Schedule, -Problems): [] when feasible. Checks each rule directly
% instead of replaying the decoder, so a decoder bug cannot hide itself.

% Fixed work (AI08) is not part of the schedule, but planned work must not overlap it.
check_schedule(instance(Groups, Pizzas, Employees, Ovens), Schedule, Problems) :-
    fixed_ops(Groups, FixedOps),
    append(FixedOps, Schedule, All),
    partition(real_assembly(Pizzas, FixedOps), All, RealOps, PlannedOps),
    phrase(( coverage(Pizzas, Schedule),
             foldl_dcg(op_rules(Groups, Pizzas, Employees, Ovens), Schedule),
             no_resource_overlap(employee, RealOps, PlannedOps),
             no_resource_overlap(slot, FixedOps, Schedule) ), Problems).

% real_assembly(+Pizzas, +FixedOps, +Op): the assembly of Op has already started or ended.
real_assembly(_, FixedOps, Op) :- memberchk(Op, FixedOps), !.
real_assembly(Pizzas, _, op(P, _, _, _, _, _, _, _, _)) :-
    memberchk(pizza(P, _, _, assembled(_, _, _), _), Pizzas).

coverage(Pizzas, Schedule) -->
    { maplist([pizza(P, _, _, _, _), P]>>true, Pizzas, Expected0), msort(Expected0, Expected),
      maplist([op(P, _, _, _, _, _, _, _, _), P]>>true, Schedule, Got0), msort(Got0, Got) },
    ( { Expected == Got } -> [] ; [coverage(expected(Expected), scheduled(Got))] ).

op_rules(Groups, Pizzas, Employees, Ovens, op(P, G, E, AS, AE, O, S, CS, CE)) -->
    (   { memberchk(pizza(P, G0, Release, A, C), Pizzas) }
    ->  rule(G == G0, wrong_group(P)),
        { group_confirmation(Groups, G0, Conf) },
        assembly_rules(A, P, Release, Conf, Employees, E, AS, AE),
        rule(CS >= AE, cooking_before_assembly_end(P)),
        rule(CS >= 0, cooking_in_the_past(P)),
        rule(CE - CS =:= C, wrong_cooking_duration(P)),
        (   { once(( member(OR, Ovens), oven_parts(OR, O, Slots, OFrom, OBusy) )) }
        ->  rule(( integer(S), S >= 1, S =< Slots ), unknown_slot(P, O, S)),
            rule(CS >= OFrom, oven_unavailable(P, O)),
            rule(\+ overlaps_slot_busy(CS, CE, S, OBusy), oven_busy(P, O, S))
        ;   [unknown_oven(P, O)]
        )
    ;   [unknown_pizza(P)]
    ).

% A fixed assembly (AI08) must be kept exactly as it was; it is real work, so the planning rules
% (release, duration, availability) do not apply to it.
assembly_rules(assembled(FE, FAS, FAE), P, _, _, _, E, AS, AE) --> !,
    rule(( E == FE, AS == FAS, AE == FAE ), fixed_assembly_changed(P)).
assembly_rules(A, P, Release, Conf, Employees, E, AS, AE) -->
    rule(AS >= Release, assembly_before_release(P)),
    rule(AS >= Conf, assembly_before_confirmation(P)),
    rule(AE - AS =:= A, wrong_assembly_duration(P)),
    (   { once(( member(ER, Employees), employee_parts(ER, E, EFrom, EBusy) )) }
    ->  rule(AS >= EFrom, employee_unavailable(P, E)),
        rule(\+ overlaps_busy(AS, AE, EBusy), employee_busy(P, E))
    ;   [unknown_employee(P, E)]
    ).

rule(Goal, Problem) --> ( { call(Goal) } -> [] ; [Problem] ).


% An activity [Start, End) may touch a busy period but never overlap it.
overlaps_busy(Start, End, Busy) :-
    member(BS-BE, Busy), Start < BE, BS < End, !.

overlaps_slot_busy(Start, End, Slot, Busy) :-
    member(busy(Slot, BS, BE), Busy), Start < BE, BS < End, !.

% Intervals on the same employee / oven slot must not overlap (end == next start is fine).
no_overlap(Kind, Schedule) -->
    { findall(R-(S-E-P), ( member(Op, Schedule), interval(Kind, Op, R, S, E, P) ), Pairs),
      keysort(Pairs, Sorted), group_pairs_by_key(Sorted, ByRes),
      findall(overlap(Kind, R, P1, P2),
              ( member(R-Is, ByRes), msort(Is, Ordered),
                nextto(_-E1-P1, S2-_-P2, Ordered), S2 < E1 ),
              Overlaps) },
    Overlaps.

% no_resource_overlap(+Kind, +RealOps, +PlannedOps): planned activities overlap neither each other
% nor real work. Two real activities on the same resource may overlap: they are facts, not planning
% errors, and must not stop the planning of every other pizza. For example:
%   - employee: a pizza started before the previous one was recorded as finished;
%   - slot: two cookings one after the other in the same second, because real times are rounded
%     outwards to whole seconds.
no_resource_overlap(Kind, RealOps, PlannedOps) -->
    no_overlap(Kind, PlannedOps),
    { findall(overlap(Kind, R, P1, P2),
              ( member(Real, RealOps), interval(Kind, Real, R, S1, E1, P1),
                member(Planned, PlannedOps), interval(Kind, Planned, R, S2, E2, P2),
                S1 < E2, S2 < E1 ),
              Overlaps) },
    Overlaps.

interval(employee, op(P, _, E, AS, AE, _, _, _, _), E, AS, AE, P).
interval(slot, op(P, _, _, _, _, O, S, CS, CE), O/S, CS, CE, P).