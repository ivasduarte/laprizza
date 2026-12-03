# 3D Viewer Tools

The 3D viewer (`KitchenScene`, shown on the 3D Visualization and Kitchen Configuration pages) has a toolbar and panels on top of the canvas. They do not change the rules of VIS05 (fixed lighting), VIS06 (lighting panel) and VIS07 (camera controls and limits): every camera move made by a tool stays inside the VIS07 limits.

## Walls (VIS04)

The walls come from `content.walls` of the kitchen JSON ([JSON format](../kitchen-configuration/kitchen-configuration-json-format.md#walls-vis04)). Each wall is a box along its centre line, one thickness longer so that walls meeting at an end close the corner, with a baseboard on both faces and its texture repeated every 3 m (not stretched).

Like the wall modes of The Sims, the toolbar offers:

| Mode              | Effect                                                                                                                                                                                                                                                                           |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Up                | Every wall at full height                                                                                                                                                                                                                                                        |
| Cutaway (default) | Decided by the camera position only: the walls whose line separates the camera from the centre of the floor (the walls facing the camera) keep only a 0.35 m strip (`wallsToCut`), so the room is never hidden wherever the camera looks; from inside the kitchen nothing is cut |
| Down              | Every wall is a 0.35 m strip                                                                                                                                                                                                                                                     |

## Selecting objects

- Moving the mouse over an object outlines it; a click selects it (cyan box) and opens a card with its name, type, size and position. A drag (pan or orbit) is not a click.
- A double click, or "Focus" on the card, frames the object (`focusPose`): the target is the centre of its box (so a tall object such as a fridge is not seen from above), the camera stands in front of the object (the +z of its model turned by its rotation; for the assembly line, its placement), slightly above it (62°), at the distance where the whole box fits the vertical and horizontal field of view, with some margin. Everything stays within the VIS07 limits: azimuth ±135°, distance range, and a target between the floor and the kitchen height.
- "Objects" opens the list of the kitchen objects and of the assembly line; choosing one selects it and moves the camera to it.

## Quick views and camera

- Reset view (VIS07), Top, Front, Left, Right and, when the kitchen has one, Assembly line. Every view is computed by `viewPose` inside the polar, azimuth and distance limits of VIS07 (the back of the kitchen is not a view, because VIS07 limits the azimuth to 135°).
- Camera moves are animated (0.7 s, eased); with "reduce motion" in the operating system they are immediate.
- The mini-map is the 2D floor plan of the configuration with the assembly line (its footprint from the line configuration and its placement) and the camera position (cyan dot). A click on it, objects included, moves the camera itself to that point (`cameraAtPose`): it keeps its height and the direction it looks in, the target moves by the same offset inside the VIS07 pan bounds, so the dot lands where the click was. The dot is updated at most every 120 ms, always including the end of a move.

## Look

- Image-based lighting built in the browser from light panels (drei `Environment` + `Lightformer`, no HDR download), so metal and plastic get reflections.
- Soft contact shadows under the objects, on top of the VIS05 shadows.
- ACES tone mapping and sRGB colours, a gradient background and a distant fog.

## Performance

- The canvas renders on demand: a frame is drawn only when the camera moves, a texture loads, the lighting changes or a tool is used.
- Quality: Auto (default), High or Normal (the list uses the dark colour scheme, readable in light and dark mode). High uses a device pixel ratio up to 2, the environment lighting and the contact shadows; Normal turns them off. Auto measures the frame rate while the camera moves and drops to Normal below 30 fps, going back to High after three windows above 55 fps (`adaptive-quality.js`).
- A progress panel shows the textures and models still loading.

## Other tools

- Full screen (Esc exits).
- Help with the mouse controls; once closed it stays closed in this browser.
- On narrow screens the mini-map and the help are hidden and the toolbar wraps.

## Tests

`test/features/visualization3d-viewer.test.js`: walls of the JSON (perimeter, boxes, corners, cutaway), walls as obstacles of the floor plan, quick views and focus inside the VIS07 limits, easing, adaptive quality. The rendering is validated manually in the viewer.
