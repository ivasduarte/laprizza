# Replay a Plan in Its Own Resource and Layout Versions

- Status: proposed
- Deciders: Development Team
- Date: 2026-12-28

Technical Story: [WEB10] Viewer Integration and Session Recovery, task 641

## Context and Problem Statement

A preparation plan keeps the id of its kitchen configuration and the version of its resources (`inputVersions`). The 3D viewer loaded that configuration as it is now, and blocked the plan when the resources had changed. The layout of the kitchen and its assembly line had no versions, so a change in them was not even noticed. In which kitchen should the viewer show an older plan?

## Decision Drivers

- The plan is shown with the exact versions it was calculated with, never with other ones.
- Real work is only reported against the kitchen as it is now.
- The assembly line is a configuration of its own, edited apart from the kitchen ([ADR-0042](./0042-assembly-line-referenced-by-kitchen.md)).
- A layout change must not make a plan invalid: the calculation does not use the layout.

## Considered Options

- Version the layout in each configuration, as BCK13 does with the resources
- Copy the whole layout into each plan
- Use one version number for the resources and the layout
- Keep blocking plans of older versions

## Decision Outcome

Chosen option: "Version the layout in each configuration, as BCK13 does with the resources".

- The kitchen and the assembly line have `content.layoutVersion` and `content.layoutHistory`, set by the back end when they are saved (`withLayoutVersion`). The version grows only when a part of the layout changes: dimensions, walls, floor, elements or placement of the line in the kitchen; dimensions or elements in the line.
- A configuration saved before is in version 1. Its layout is recorded in the first save after this change.
- `inputVersions` of a plan also has `layoutVersion` and `assemblyLineVersion`.
- The Web Application takes the versions from the histories (`kitchenOfPlan`, `lineOfPlan`). Without the exact version, the plan is not shown and the reason is.
- The demonstration mode uses the versions of the plan. The operational mode uses the current ones.

### Positive Consequences

- Old plans can be replayed after the resources, the layout or the line change, with a warning.
- Moving an element does not prevent a proposal from being activated.
- No new endpoint and no migration.

### Negative Consequences

- Each layout change stores the whole layout again, and the history is sent with the configuration.
- Two people cannot save the same assembly line at the same time: the second one gets 409 and has to repeat the change. Before, the first change was lost.
- Plans from before this change have no layout version. They are shown in the current layout, with a warning.
- An assembly line that no kitchen uses can still be deleted. An old plan that used it is then shown without the line, with a message.

## Pros and Cons of the Options

### Version the layout in each configuration

- Good, because it follows the way the resources are already versioned.
- Good, because a layout is stored once for all the plans that use it.
- Bad, because the configuration grows with each change.

### Copy the whole layout into each plan

- Good, because the plan does not depend on any other document.
- Bad, because the same layout is stored again in every plan.
- Bad, because the plan would keep 3D data that the calculation does not use.

### Use one version number for the resources and the layout

- Good, because there is only one number.
- Bad, because moving a table would make the proposals impossible to activate, as the activation checks the resource version.

### Keep blocking plans of older versions

- Good, because it needs no work.
- Bad, because a small change of one oven makes every earlier plan impossible to replay.
