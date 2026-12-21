# Assembly Line as One Queue: Belt Schedule, Arms by Role and Oven Transfers

* Status: accepted
* Deciders: Development Team
* Date: 2026-12-21

Technical Story: [VIS08] AI-Directed Pizza Assembly-Line Animation

## Context and Problem Statement

The kitchen has one physical assembly line (VIS03): one crust dispenser over one receiving platform, one conveyor belt, six robotic arms along it and an oven at its end. The AI plan (AI07), however, assigns assembly to several employees working in parallel and cooking to several ovens with several slots each. VIS08 asks the crusts to drop one by one from the dispenser, be conveyed along the counter while the appropriate arms deposit the selected ingredients, and cook in the oven and slot assigned by the AI, up to each oven's capacity, with the assembly employees shown through station markers, labels or a linked timeline (no animated human models). We must decide how parallel assemblies share the single line without crusts overlapping, which arm deposits each ingredient, and how a crust reaches an oven that is not at the end of the belt.

## Decision Drivers

* Respect the AI start/end times and resources: the animation fits the plan, never the reverse.
* Never show two crusts on the same spot, nor one moving through another.
* Work for any number of employees, arms and ovens (scenario parameters, BCK13), and for ovens placed in the line or elsewhere in the kitchen.
* Keep the 3D scene as a view of the configuration, not an authority on resources: every resource is mapped through its `elementId`, with no silent remapping.
* Pure, testable rules.

## Considered Options

* One station per employee (duplicated dispensers, belts and arms, or fixed drop spots per employee)
* One line used as a queue, with the employee shown on the crust being assembled
* Crusts moving independently along the belt, allowed to cross each other

## Decision Outcome

Chosen option: "One line used as a queue, with the employee shown on the crust being assembled".

* **Belt schedule** (`belt-schedule.js`, pure). Crusts enter the line in order of planned assembly start (AI dispatch sequence for ties). Each one falls from the dispenser onto the platform (5% of its assembly), waits on the platform while it is busy or while the belt entry is not clear, slides onto the belt (5%) and is conveyed linearly until its planned assembly end. Its stop point (`queueTarget`) is the end of the belt or the farthest point that keeps it one crust diameter behind every earlier crust for as long as both are on the belt; since both motions are linear between their breakpoints, the gap is only checked at those instants. If waiting would leave less than 50% of the assembly for the belt, the crust goes at once and, when a faster crust catches up, it rises 12 cm and passes over (`overtakeLift`), the only case where crusts cross.
* **Standalone mode**: consecutive standalone assemblies start at least 2.5 s apart (the time to fall, slide and move one diameter), so simulated pizzas never wait and all travel at the same pace. In AI mode the plan's start times are kept as they are.
* **Arms by role** (`scene-mapping.js`, `deposition-schedule.js`). The arms, sorted by their position along the line, are split into consecutive groups for sauce, cheese and toppings (with fewer than three arms, neighbouring roles share one). Each sauce, cheese or topping BOM entry is deposited once by an arm of its group, at the instant the crust passes under it; entries of one role take turns between the arms the crust reaches (a queued crust may stop before the last ones). The dough comes from the dispenser.
* **Ovens** (`oven-geometry.js`, `oven-animation.js`). At the planned cooking start the crust is carried, within the first 20% of the cooking (at most 1.5 s, since the plan gives transfers no time), to the oven: in one 35 cm arc to an oven in line with the belt, along the branch belt (L-shaped path) to an oven beside the line, or in one high arc (0.3 m per metre) to an oven placed elsewhere in the kitchen, converted from the kitchen frame to the line frame. The dome hides the inside, so one indicator per slot above the oven shows the pizza turning from raw to baked and a bar filling over the AI cooking duration; slots cook at once up to the capacity. The longest belt of the line is the main belt; shorter ones are branches.
* **Employees** (`employee-markers.js`, `timeline-model.js`). A label with the employee id, in the employee's colour, floats over the crust the employee is assembling, during the planned assembly. The playback panel shows a timeline with one row per employee and per oven slot, the AI activity bars, the same colours and a cursor at the simulated time.

### Positive Consequences

* The single VIS03 line is reused unchanged; the number of employees, ovens and slots comes from the configuration.
* No overlap in the standalone mode and in the shared AI example (verified frame by frame in the tests); crossing happens only when the plan makes it unavoidable, and it is shown as a pass-over, not as an overlap.
* The AI timing is kept for every activity: crusts reach their stop point at the planned assembly end and the oven at the planned cooking start.

### Negative Consequences

* In AI mode two assemblies starting together cannot fall at the same time: the second waits on the platform and then moves a little faster on the belt.
* A crust stopped short of the end of the belt (behind another one) is only served by the arms it reaches.
* The inside of the ovens is not visible; the cooking state is shown by the slot indicators.

## Pros and Cons of the Options

### One station per employee

* Good, because each employee would have a visible place.
* Bad, because the line would have to change with the number of employees configured, or crusts would cross on their way to fixed spots (tested and rejected: the second crust slid through the first).

### One line used as a queue

* Good, because it matches a real conveyor and the VIS03 model.
* Good, because the rules are pure functions of the plan.
* Bad, because the stop points depend on the other crusts, which needs the queue computation.

### Independent crusts allowed to cross

* Good, because it is the simplest rule.
* Bad, because crusts overlap whenever a later one is faster, which the team rejected after testing it in the browser.

## Links

* [ADR-0062](./0062-plan-driven-playback-with-tween-js-on-a-shared-simulation-clock.md) - Plan-driven playback with tween.js on a shared simulation clock
* [ADR-0050](./0050-perspective-camera-controls-with-limits-derived-from-the-kitchen.md) - Perspective camera controls with limits derived from the kitchen
