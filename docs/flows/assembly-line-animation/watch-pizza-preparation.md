# VIS08 UC3 - Watch the Pizza Preparation

| Attribute        | Value                                                                                                                                                                                                                                                            |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C4 view          | Dynamic diagram, Level 2 (Container)                                                                                                                                                                                                                             |
| SAD view         | Process View, Level 2                                                                                                                                                                                                                                            |
| Containers       | Web Application, 3D Visualization                                                                                                                                                                                                                                |
| Endpoints        | None (client-side only).                                                                                                                                                                                                                                         |
| Allowed roles    | Users with the `kitchen:read` permission (MANAGER, EMPLOYEE), who see the playback on `/visualization3d`                                                                                                                                                         |
| Success response | n/a (the preparation is animated until no scheduled pending or in-flight work remains)                                                                                                                                                                           |
| Error handling   | Model parts not mounted yet (dispenser chute, belt, arms): the crusts and ingredients are still shown at their instants. Oven element not found: the crust leaves the belt at its cooking start. Rendering error: shown inside the viewer by the error boundary. |
| ADRs             | [ADR-0062](../../adr/0062-plan-driven-playback-with-tween-js-on-a-shared-simulation-clock.md), [ADR-0063](../../adr/0063-assembly-line-as-one-queue.md)                                                                                                          |

## Description

While a plan plays (UC1 or UC2), the `PlaybackDriver` calls `frame(delta)` once per rendered frame: the simulation clock advances by `delta × speed`, the scheduler emits the events that are due, the tween group is updated with the simulated time and the per-frame hooks run. When the plan was loaded, the animations built their tweens from the whole plan, each one starting at its planned instant:

1. **Dispenser:** at its fall start, the crust appears under the dispenser chute and falls onto the receiving platform (5% of its assembly) while the chute pushes down and back.
2. **Queue:** the crust waits on the platform while it is busy or the belt entry is not clear, slides onto the belt (5%) and is conveyed linearly to its stop point (end of the belt, or one diameter behind every earlier crust still on the belt), which it reaches at the planned assembly end. The belt slats and rollers move while crusts are conveyed. A crust that could not wait passes 12 cm over a slower one.
3. **Arms:** when the crust is under an arm of the role of one of its BOM entries, the arm dips (shoulder down, elbow keeping the nozzle vertical) and the ingredient appears on the crust: sauce, cheese, then each topping.
4. **Oven:** at the planned cooking start, the crust is carried into the oven assigned by the AI (arc, branch belt or high arc, within 20% of the cooking, at most 1.5 s) and the indicator of its slot fills over the AI cooking duration (UC4).
5. **Ready:** at the planned cooking end the slot empties and the pizza leaves the scene; the scheduler emits `PIZZA_READY`. When no scheduled work remains, the status becomes **Finished** and no more frames are requested.

## Diagram

```mermaid
---
title: "VIS08 UC3 - Watch the Pizza Preparation - C4 Dynamic, Level 2 (Container)"
---
sequenceDiagram
    autonumber
    actor manager as Manager<br/>[Person]
    participant spa as Web Application<br/>[Container: React, Vite]
    participant viz as 3D Visualization<br/>[Container: WebGL, Three.js, tween.js]

    Note over spa,viz: A plan was loaded (UC1 or UC2), PLAN_LOADED built every tween at its planned instant
    activate manager
    activate viz
    loop Every rendered frame while "running"
        viz->>viz: clock.tick(delta): simTime += min(delta, 0.1 s) × speed
        viz->>viz: scheduler.advanceTo(simTime): emit due events once, in plan order
        viz->>viz: tweens.update(simTimeMs)
        opt A crust reaches its fall start
            viz->>viz: Show the crust under the chute, fall onto the platform, chute down and back
        end
        opt Platform free and belt entry clear
            viz->>viz: Slide onto the belt, convey linearly to the stop point (belt slats move)
        end
        opt Crust under an arm of one of its BOM roles
            viz->>viz: Arm dips, ingredient appears on the crust
        end
        opt COOKING_STARTED
            viz->>viz: Carry the crust into its oven (arc, branch belt or high arc)
        end
        opt PIZZA_READY
            viz->>viz: Empty the slot, remove the pizza from the scene
        end
        viz->>viz: onFrame hooks: pass-over lift, employee labels
        viz->>viz: Render the frame
    end
    alt No scheduled pending or in-flight work
        viz->>viz: Status "finished", stop requesting frames
        viz-->>spa: STATUS_CHANGED (finished)
        spa-->>manager: Badge "Finished"
    end
    deactivate viz
    deactivate manager
```

See the [README](./README.md) for the notation key, the queue rules and the element catalogue.
