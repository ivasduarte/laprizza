# VIS08 UC4 - Follow Employees and Oven Slots

| Attribute        | Value                                                                                                    |
| ---------------- | -------------------------------------------------------------------------------------------------------- |
| C4 view          | Dynamic diagram, Level 2 (Container)                                                                     |
| SAD view         | Process View, Level 2                                                                                    |
| Containers       | Web Application, 3D Visualization                                                                        |
| Endpoints        | None (client-side only).                                                                                 |
| Allowed roles    | Users with the `kitchen:read` permission (MANAGER, EMPLOYEE), who see the playback on `/visualization3d` |
| Success response | n/a (labels, slot indicators and timeline follow the simulated time)                                     |
| Error handling   | No plan or no activities: the timeline shows "No planned activities to show."                            |
| ADRs             | [ADR-0063](../../adr/0063-assembly-line-as-one-queue.md)                                                 |

## Description

VIS08 represents the assembly employees through labels and a linked timeline, without animated human models. When a plan is loaded, a label with the employee id (`emp-1`, `emp-2`, ...) is attached to each crust, in the colour of its employee; it is visible from the planned assembly start to its end, so it follows the crust from the dispenser along the belt, and moves to the next crust when the employee starts the next pizza. Parallel employees show their labels at the same time.

Above each oven, one indicator per slot shows the pizza cooking in that slot: a mini pizza turning from raw to baked and a bar filling over the AI cooking duration; several slots fill at the same time up to the oven capacity, and the slot empties at the planned cooking end.

The playback panel shows the timeline (shown by default, "Timeline" button): one row per employee and per oven slot, in configuration order, with the AI activity bars (short pizza id, special pizzas with a dashed outline), the employee colours of the labels and a cursor at the simulated time. The bars under the cursor are highlighted. The panel refreshes the state four times per second and on every status or plan change.

## Diagram

```mermaid
---
title: "VIS08 UC4 - Follow Employees and Oven Slots - C4 Dynamic, Level 2 (Container)"
---
sequenceDiagram
    autonumber
    actor manager as Manager<br/>[Person]
    participant spa as Web Application<br/>[Container: React, Vite]
    participant viz as 3D Visualization<br/>[Container: WebGL, Three.js, tween.js]

    activate manager
    activate viz
    Note over viz: PLAN_LOADED
    viz->>viz: One label per crust (employee id, employee colour), hidden
    viz->>viz: One slot tween per cooking activity, started at the planned cooking start
    viz-->>spa: PLAN_LOADED
    activate spa
    spa->>spa: buildTimeline(plan, mapping): rows per employee and oven slot, AI bars
    loop Every rendered frame while "running"
        viz->>viz: Label visible while assembly start <= simTime < assembly end
        viz->>viz: Slot indicator: colour raw to baked, bar = cooking progress
        opt Planned cooking end
            viz->>viz: Empty the slot
        end
    end
    loop Every 250 ms and on every status change
        spa->>viz: getState()
        viz-->>spa: { mode, status, simTime, speed, ... }
        spa->>spa: Move the cursor, highlight the bars under it
    end
    opt "Timeline" button
        manager->>spa: Hide or show the timeline
    end
    spa-->>manager: Labels over the crusts, slot indicators, timeline in the same colours
    deactivate spa
    deactivate viz
    deactivate manager
```

See the [README](./README.md) for the notation key and the element catalogue.
