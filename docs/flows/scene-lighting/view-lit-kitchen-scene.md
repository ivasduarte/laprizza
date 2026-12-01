# VIS05 UC1 - View Lit Kitchen Scene

| Attribute | Value |
|---|---|
| C4 view | Dynamic diagram, Level 3 (Component) |
| SAD view | Process View, Level 3 |
| Containers | Web Application, 3D Visualization |
| Endpoints | None (client-side only). The kitchen layout comes from `GET /kitchen-configurations/active` (see [WEB06 UC3](../kitchen-configuration/get-active-kitchen-configuration.md)). |
| Allowed roles | Users with the `kitchen:read` permission (MANAGER), required by the `/visualization3d` and `/kitchen-configurations` routes |
| Success response | n/a (the kitchen is rendered with the default lighting and shadows) |
| Error handling | No active configuration (404) or a failed request: empty state "No active kitchen configuration to display." and no scene (WEB06). Assembly line not loaded: the kitchen is shown with a warning and the line spotlight aims at the room centre. |
| ADRs | [ADR-0039](../../adr/0039-adoption-of-r3f-for-3d-module-integration.md), [ADR-0044](../../adr/0044-scene-lighting-setup.md), [ADR-0030](../../adr/0030-active-configuration-endpoint-and-no-fallback-policy.md) |

## Description

The Manager opens the 3D Visualization page (`Visualization3dPage`) or the Kitchen Configuration page, which both render `KitchenViewer`. The viewer loads the active kitchen configuration and the assembly line it references through `useKitchenConfiguration` (WEB06 UC3). While loading it shows a status message; without an active configuration it shows the empty state and stops.

With a configuration, `KitchenScene` creates the React Three Fiber `Canvas` with `shadows` enabled, a pixel ratio between 1 and 2, a perspective camera (field of view 50) placed by `computeCameraSetup` from the kitchen dimensions (VIS07) and the background `#2a1512`. It keeps the lighting in state, starting from `DEFAULT_LIGHTING`, and renders:

1. `SceneLighting`: the ambient light (0.35), the hemisphere light (0.6, sky `#ffffff`, ground `#ffffff`), the directional light (1.1) at `[width × 0.6, height × 3, length × 0.6]` with a 2048 shadow map and a frustum fitted to the room, the kitchen spotlight (1.5, 60°, penumbra 0.3) straight above the room centre at height `max(height × 0.95, half floor diagonal / tan(60° × (1 − 0.3)))`, aimed at the origin with a 1024 shadow map so the whole floor is lit evenly, and the assembly line spotlight (2, 60°, penumbra 0.7) above the line placement, with a 1024 shadow map. All positions come from the kitchen dimensions and the line placement.
2. `CameraControls` (Three.js `OrbitControls`) with the target at the centre of the floor `[0, 0, 0]` and distance, angle and pan limits derived from the kitchen dimensions (see [Camera Interaction](../camera-interaction/README.md), VIS07).
3. The floor, which receives shadows, and the kitchen elements and the assembly line inside `ShadowGroup`.

`ShadowGroup` runs on every frame, but only every 30th frame does it traverse its meshes and mark the new ones to cast and receive shadows (`userData.shadowsSet`), so each mesh is processed once even when it is remounted after its textures load. The Three.js renderer then draws the shadow maps and the scene on every frame.

When the Manager pans, orbits or dollies, only the camera moves. The lights keep their positions and settings, so the look is the same from every angle and distance, and the camera cannot go below the floor nor too close or too far (VIS07).

## Diagram

```mermaid
---
title: "VIS05 UC1 - View Lit Kitchen Scene - C4 Dynamic, Level 3 (Component)"
---
sequenceDiagram
    autonumber
    actor manager as Manager<br/>[Person]
    box rgba(150,180,120,0.15) Web Application [Container: React, Vite]
        participant page as Visualization3dPage<br/>[Component: React page]
        participant viewer as KitchenViewer<br/>[Component: React component]
    end
    box rgba(200,160,100,0.15) 3D Visualization [Container: WebGL, Three.js]
        participant scene as KitchenScene<br/>[Component: R3F Canvas]
        participant lighting as SceneLighting<br/>[Component: R3F lights]
        participant shadows as ShadowGroup<br/>[Component: R3F group, useFrame]
        participant orbit as CameraControls<br/>[Component: Three.js OrbitControls]
        participant renderer as Three.js WebGLRenderer<br/>[Component: Three.js]
    end

    activate manager
    manager->>page: Opens /visualization3d (or the Kitchen Configuration page)
    activate page
    page->>viewer: Render KitchenViewer
    activate viewer
    viewer->>viewer: useKitchenConfiguration().loadActive()
    Note over viewer: Active configuration and assembly line, see WEB06 UC3 (GET /kitchen-configurations/active)

    alt No active configuration or request failed
      viewer-->>manager: "No active kitchen configuration to display." (no scene)
    else Configuration loaded
      viewer->>scene: KitchenScene(config, assemblyLine)
      activate scene
      scene->>scene: lighting = DEFAULT_LIGHTING, Canvas shadows, dpr [1, 2], camera from computeCameraSetup(dimensions)
      scene->>lighting: SceneLighting(width, length, height, lineFocus, lighting)
      activate lighting
      lighting->>lighting: Ambient 0.35 and hemisphere 0.6, sky and ground colours (base light)
      lighting->>lighting: Directional 1.1 with shadows (2048 map, frustum fitted to the room)
      lighting->>lighting: Kitchen spotlight 1.5, 60°, above the room centre, with shadows (1024 map)
      lighting->>lighting: Assembly line spotlight 2, 60°, aimed at the line (room centre if none), with shadows (1024 map)
      deactivate lighting
      scene->>orbit: CameraControls(setup): target [0, 0, 0], limits from the kitchen dimensions (VIS07)
      scene->>shadows: Floor (receiveShadow), elements and assembly line inside ShadowGroup
      activate shadows
      loop Every frame
        shadows->>shadows: Every 30th frame, mark new meshes castShadow and receiveShadow (once each)
        renderer->>renderer: Render the shadow maps and the scene
      end
      deactivate shadows
      renderer-->>manager: Lit kitchen with shadows
      manager->>orbit: Pans, orbits and dollies (see VIS07)
      orbit->>renderer: New camera position (within the distance and angle limits)
      renderer-->>manager: Same lighting from the new viewpoint (light positions fixed in world space)
      deactivate scene
    end
    deactivate viewer
    deactivate page
    deactivate manager
```

See the [README](./README.md) for the notation key and the element catalogue.
