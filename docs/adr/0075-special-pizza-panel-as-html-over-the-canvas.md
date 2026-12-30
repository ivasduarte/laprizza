# Special-Pizza Panel as HTML over the Canvas

- Status: proposed
- Deciders: Development Team
- Date: 2026-12-29

Technical Story: [VIS09] Special Pizza Ingredient Selection, task S3

## Context and Problem Statement

The Manager chooses the size and the ingredients of a special pizza in the viewer, with one button per ingredient and visible selected states. The menu of the restaurant has 30 ingredients, some with long names, and the page has two languages. The same area of the screen already uses the mouse, the wheel and the keyboard to move the camera. Where are these controls drawn, and how do they stay apart from the camera?

## Decision Drivers

- Every control works with the mouse and with the keyboard, and a screen reader can read its state.
- Nothing done in the controls moves the camera.
- The controls stay readable whatever the position of the camera, and in full screen.
- Leaving the page leaves no listener, geometry or texture behind ([WEB10](../flows/planning-viewer-integration/README.md#lifecycle-of-the-viewer-web10)).
- The choices survive closing the panel and showing another plan.

## Considered Options

- HTML panel beside the canvas in the DOM, placed over it with CSS
- `Html` of `@react-three/drei`, inside the 3D scene
- 3D buttons in the scene, chosen by picking

## Decision Outcome

Chosen option: "HTML panel beside the canvas", because the browser already gives focus, keyboard, scrolling and accessibility to native controls, and because events in a sibling of the canvas never reach the camera.

```plantuml
@startuml
!pragma layout smetana
title VIS09 - Special-Pizza Panel - C4 Component, Level 3 (Logical View)
skinparam componentStyle rectangle
skinparam shadowing false

rectangle "Web Application\n[Container: React, Vite]" as spa {
  component "**Visualization3dPage**\n[Component: React]\nKeeps the selection and its request" as page
  component "**KitchenViewer**\n[Component: React]\nHides the panel in the operational mode" as viewer
  component "**KitchenScene**\n[Component: React]\nPlaces the panel over the canvas" as scene
  component "**SpecialPizzaOverlay**\n[Component: React]\nSize, ingredients, summary and request" as panel
  component "**CameraControls**\n[Component: OrbitControls]\nListens only to the canvas" as camera
  interface " " as iViewer
  interface " " as iScene
  interface " " as iPanel
  interface " " as iCamera
}

iViewer -- viewer : plan, specialPizza
iScene -- scene : specialPizza
iPanel -- panel : selection, onChange,\norderKey, onOrder
iCamera -- camera : reset, flyTo, getPose
page --( iPanel
page --( iViewer
viewer --( iScene
scene --( iCamera

legend right
  Circle: provided interface (ball)
  Half circle: required interface (socket)
endlegend
@enduml
```

- **Place:** `KitchenScene` shows the frame `ViewerSpecialPizza` after the `Canvas`, inside the element that goes to full screen. The panel takes the right side, so opening it closes the help and the lighting panel, and the reverse.
- **Camera:** `OrbitControls` listens to the canvas. The arrow keys are handled by the element of the viewer only when the focus is on that element itself, so a key pressed on a control of the panel does nothing to the camera. The panel adds no listener, so there is none to remove.
- **State:** the page keeps the selection and its request (`useState`). `KitchenViewer` is mounted again for each plan, so a selection kept inside it would be lost.
- **Selected state:** each ingredient is a `button` with `aria-pressed`, a colour and an icon (`✓` or `+`), so the colour is never the only sign.

### Positive Consequences

- Native `button` and `select`: focus order, Enter, Space, scrolling and screen readers need no code.
- The panel is drawn by the browser: opening it adds nothing to the 3D scene.
- The rules are plain functions, tested without a browser or WebGL.

### Negative Consequences

- The panel covers the right side of the kitchen while it is open.
- In a short window the panel has little height and scrolls. Full screen gives it more room.
- The panel does not follow an object of the scene. VIS09 does not need it.

## Pros and Cons of the Options

### HTML panel beside the canvas

- Good, because it uses native controls, the translations and the styles of the Web Application.
- Good, because the events are separated by the DOM, without `stopPropagation`.
- Bad, because it covers part of the scene.

### `Html` of drei

- Good, because it is also HTML and can follow a 3D object.
- Bad, because the panel would be a child of the scene and be placed again on each frame, which a fixed panel does not need.
- Bad, because its content is rendered in another React root, so the contexts of the page have to be passed in again.

### 3D buttons in the scene

- Good, because the controls belong to the kitchen and could be animated.
- Bad, because text, scrolling, focus, keyboard and screen-reader support would all have to be written.
- Bad, because a press on a button and a drag of the camera start in the same way and have to be told apart.
- Bad, because the buttons move away or become unreadable with the camera.

## Links

- Flow: [Choose a Special Pizza](../flows/special-pizza-selection/README.md)
- [ADR-0039](./0039-adoption-of-r3f-for-3d-module-integration.md) - React Three Fiber in the Web Application
- [ADR-0050](./0050-perspective-camera-controls-with-limits-derived-from-the-kitchen.md) - camera controls
- The diagram is in PlantUML because it was drawn before [ADR-0076](./0076-ball-and-socket-notation-in-mermaid.md), which brings the ball-and-socket notation to Mermaid.
