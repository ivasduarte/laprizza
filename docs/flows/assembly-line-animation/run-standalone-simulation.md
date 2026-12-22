# VIS08 UC1 - Run the Standalone Simulation

| Attribute        | Value                                                                                                                                                                                                          |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C4 view          | Dynamic diagram, Level 2 (Container)                                                                                                                                                                           |
| SAD view         | Process View, Level 2                                                                                                                                                                                          |
| Containers       | Web Application, 3D Visualization                                                                                                                                                                              |
| Endpoints        | None (client-side only). The kitchen layout and operational resources come from `GET /kitchen-configurations/active` (see [WEB06 UC3](../kitchen-configuration/get-active-kitchen-configuration.md)).          |
| Allowed roles    | Users with the `kitchen:read` permission (MANAGER, EMPLOYEE), who see the playback on `/visualization3d`                                                                                                       |
| Success response | n/a (the standalone plan plays, marked as a simulation)                                                                                                                                                        |
| Error handling   | Kitchen without available employees or oven slots: the plan is infeasible and the viewer is **Blocked** with the reason. Resource without a 3D element or line without its parts: **Blocked** (scene mapping). |
| ADRs             | [ADR-0062](../../adr/0062-plan-driven-playback-with-tween-js-on-a-shared-simulation-clock.md), [ADR-0063](../../adr/0063-assembly-line-as-one-queue.md)                                                        |

## Description

The Manager clicks "Start simulation" in the playback panel. The playback builds a standalone plan in the shared planning contract (`buildStandalonePlan`): the pending pizzas are taken in FIFO arrival order, each one is assigned to the assembly employee that becomes free first (10 s of assembly, at least 2.5 s after the previous start, since the line has one dispenser) and then to the oven slot where it can start cooking first (5 s of cooking). The plan is marked `simulation: true`, algorithm `standalone-fifo`, and goes through the same validation, scheduler and animations as an AI plan. The badge shows "Standalone simulation · FIFO, 5 s baking".

The Manager then clicks "+ Simulated pizza": a local pizza `sim-N` (1 to 3 dough units, tomato sauce, mozzarella, 0 to 3 different toppings) is added to the registry. In standalone mode, a new pizza replans from the current instant: pizzas whose assembly has started keep their activities, the others are planned again and the new one is released now. A finished simulation starts running again. Simulated pizzas never leave the browser: no order, no stock change, no execution record.

## Diagram

```mermaid
---
title: "VIS08 UC1 - Run the Standalone Simulation - C4 Dynamic, Level 2 (Container)"
---
sequenceDiagram
    autonumber
    actor manager as Manager<br/>[Person]
    participant spa as Web Application<br/>[Container: React, Vite]
    participant viz as 3D Visualization<br/>[Container: WebGL, Three.js, tween.js]

    Note over spa,viz: Kitchen rendered with the active configuration and its operational resources (WEB06 UC3, BCK13)
    activate manager
    manager->>spa: Click "Start simulation"
    activate spa
    spa->>viz: startStandalone()
    activate viz
    viz->>viz: buildStandalonePlan(pizzas in arrival order, resources, from 0)
    viz->>viz: validatePlan(plan) and scene mapping
    alt Plan infeasible or mapping problem
        viz-->>spa: Status "blocked" + reason
        spa-->>manager: Badge "Blocked" and the reason
    else Valid
        viz->>viz: Seek the clock to 0, create the scheduler, emit PLAN_LOADED (animations build their tweens)
        viz-->>spa: Status "running", mode "standalone"
        spa-->>manager: Badge "Standalone simulation · FIFO, 5 s baking"
    end
    deactivate viz
    loop For each "+ Simulated pizza"
        manager->>spa: Click "+ Simulated pizza"
        spa->>viz: upsertPizzas([createSimulatedPizza(n)])
        activate viz
        viz->>viz: Registry: add sim-n (stable id, arrival order)
        viz->>viz: buildStandalonePlan(from = current instant, previous plan)
        Note right of viz: Started pizzas keep their activities, the others are planned again
        viz->>viz: validatePlan, emit PLAN_LOADED at the current instant
        viz-->>spa: Status "running"
        deactivate viz
    end
    Note over spa,viz: The plan is played as in UC3 - Watch the Pizza Preparation
    spa-->>manager: Simulated preparation in the 3D kitchen
    deactivate spa
    deactivate manager
```

See the [README](./README.md) for the notation key, the queue rules and the element catalogue.
