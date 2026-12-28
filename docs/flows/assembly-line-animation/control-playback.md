# VIS08 UC5 - Control the Playback

| Attribute        | Value                                                                                                                                                         |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C4 view          | Dynamic diagram, Level 2 (Container)                                                                                                                          |
| SAD view         | Process View, Level 2                                                                                                                                         |
| Containers       | Web Application, 3D Visualization                                                                                                                             |
| Endpoints        | None (client-side only).                                                                                                                                      |
| Allowed roles    | Users with the `kitchen:read` permission (MANAGER, EMPLOYEE), who see the playback on `/visualization3d`                                                      |
| Success response | n/a (the playback is accelerated, paused or resumed at the same simulated instant)                                                                            |
| Error handling   | Speed outside 1× to 60×: rejected by the clock (the panel only offers the presets). "Pause" is disabled unless the playback runs; "Resume" only while paused. |
| ADRs             | [ADR-0062](../../adr/0062-plan-driven-playback-with-tween-js-on-a-shared-simulation-clock.md)                                                                 |

## Description

The playback panel always shows the visible speed factor: one button per preset (1×, 2×, 5×, 10×, 20×), the current one highlighted. At 1×, one simulated second lasts one real second; at 10×, a planned 60-second bake lasts six real seconds. Choosing a speed changes only the factor of the shared simulation clock: the current simulated instant and the progress of every activity are kept, and every tween, the labels, the slot indicators and the timeline are scaled the same way, because they all use the simulated time. The AI plan, its time units and values are not changed and no operational event is generated. With an AI plan the panel also shows the planned time (plan origin plus simulated time), the same as in the plan details. One frame advances at most 0.1 real seconds, so below 10 frames per second the playback is slower than the speed shown.

"Pause" stops the clock: no frame is requested and the scene stays as it is. "Resume" restarts it from the same instant: the first frame after an idle period advances nothing (`frame-stepper.js`), because it measures all the time without frames. Loading a new plan while paused updates the scene once and keeps the playback paused.

## Diagram

```mermaid
---
title: "VIS08 UC5 - Control the Playback - C4 Dynamic, Level 2 (Container)"
---
sequenceDiagram
    autonumber
    actor manager as Manager<br/>[Person]
    participant spa as Web Application<br/>[Container: React, Vite]
    participant viz as 3D Visualization<br/>[Container: WebGL, Three.js, tween.js]

    activate manager
    alt Speed preset (1×, 2×, 5×, 10×, 20×)
        manager->>spa: Click the speed button
        activate spa
        spa->>viz: setSpeed(factor)
        activate viz
        viz->>viz: clock.setSpeed(factor): same simTime, new factor
        viz-->>spa: getState().speed = factor
        deactivate viz
        spa-->>manager: The button is highlighted, the next frames advance factor × delta
        deactivate spa
    else "Pause"
        manager->>spa: Click "Pause"
        activate spa
        spa->>viz: pause()
        activate viz
        viz->>viz: clock.pause(), status "paused"
        viz-->>spa: STATUS_CHANGED (paused)
        deactivate viz
        spa-->>manager: Badge "Paused", button "Resume"
        deactivate spa
    else "Resume"
        manager->>spa: Click "Resume"
        activate spa
        spa->>viz: resume()
        activate viz
        viz->>viz: clock.resume(), status "running", request a frame
        viz-->>spa: STATUS_CHANGED (running)
        deactivate viz
        spa-->>manager: Badge "Running" from the same simulated instant
        deactivate spa
    end
    Note over viz: Plan, units and values unchanged, no operational event
    deactivate manager
```

See the [README](./README.md) for the notation key, the playback controls and the element catalogue.
