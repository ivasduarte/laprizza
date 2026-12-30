# Ball-and-Socket Notation in Mermaid

- Status: accepted
- Deciders: Development Team
- Date: 2026-12-30

Technical Story: Architecture views with the UML notation for provided and required interfaces. Amends [ADR-0008](./0008-migrate-architectural-documentation-from-plantuml-to-mermaid.md).

## Context and Problem Statement

The views show which element provides an interface and which one requires it. UML draws this with a full circle (ball, provided) and a half circle (socket, required). Mermaid flowcharts have the circle but no half circle, so the most recent diagrams were written in PlantUML. GitHub does not draw PlantUML: whoever opens the file there sees the source text. How can the views use this notation and still be drawn by GitHub?

## Decision Drivers

- The diagrams are drawn by GitHub inside the Markdown file.
- Provided and required interfaces look different.
- No generated files to keep in the repository.
- One diagram language, as decided in ADR-0008.

## Considered Options

- Mermaid, with the arrow head redrawn as a half circle by `themeCSS`
- PlantUML in the Markdown file
- PlantUML with a committed `.svg` file
- Mermaid with a dotted arrow for the required interface

## Decision Outcome

Chosen option: "Mermaid, with the arrow head redrawn as a half circle by `themeCSS`", because it is the only option that shows the UML notation on GitHub without generated files.

- An interface is a `sm-circ` node. `iApi ---|"Back-End API"| backend` means that the back end provides it, and `webApp --> iApi` means that the Web Application requires it.
- The front matter of each diagram sets `look: classic` and `layout: dagre`, because Mermaid 12 changed both defaults, and a `themeCSS` rule that changes the shape of the `pointEnd` marker.
- Every `-->` arrow of such a diagram becomes a half circle, so these diagrams use `-->` only for required interfaces.
- The Development Views keep dashed `import` arrows, because they show code dependencies and not interfaces.
- The PlantUML diagrams that already exist in `docs/flows`, `docs/analysis` and other ADRs stay as they are. They move to Mermaid when they are next changed.

### Positive Consequences

- The views are drawn directly on GitHub and in the preview of the editor.
- A change to a diagram is reviewed as text, with no `.svg` to regenerate.

### Negative Consequences

- The same block of configuration is repeated in every diagram.
- The rule depends on the internal name of the Mermaid marker. Mermaid 13 ignores `themeCSS`: there, the half circles are drawn as normal arrows to the circle. The diagram keeps its meaning but loses the UML shape.

## Pros and Cons of the Options

### Mermaid with `themeCSS`

- Good, because GitHub draws it (Mermaid 12.4.1 on 2026-12-24).
- Good, because without `themeCSS` it is still a readable diagram.
- Bad, because it is a workaround and not a feature of Mermaid.

### PlantUML in the Markdown file

- Good, because it has the ball-and-socket notation (`--(`).
- Bad, because GitHub shows the source text instead of the diagram.

### PlantUML with a committed `.svg` file

- Good, because the image is the same in every viewer and every version.
- Bad, because the image has to be generated again after each change and can get out of date. This was the reason for ADR-0008.

### Mermaid with a dotted arrow

- Good, because it needs no configuration and works in every version.
- Bad, because it is not the UML notation for a required interface.

## Links

- [ADR-0008](./0008-migrate-architectural-documentation-from-plantuml-to-mermaid.md) - Mermaid for the architecture documentation
- [Views](../design/views.md)
