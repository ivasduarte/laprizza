# Selected Pizza in the Address of the Web Application

- Status: accepted
- Deciders: Development Team
- Date: 2026-12-28

Technical Story: [WEB08] Order and Execution Workspace

## Context and Problem Statement

WEB08 links one pizza to its order, its plan, its execution and its place in the 3D viewer. These are different pages, developed as independent features. The viewer has two modes: the demonstration replays a plan, and the operational mode reports real progress (BCK17) and must be chosen explicitly. How is the chosen pizza carried between the pages, and what does the link to the viewer open?

## Decision Drivers

- The pizza can be opened from the queue, from its order, after a reload and with the back button.
- Following a link never leads to operational actions.
- The 3D viewer never receives customer data.
- No new dependency between the features, and no new state store.

## Considered Options

- Id of the pizza in the address, with the plan in demonstration mode
- Selection in a shared store
- Link that opens the operational mode

## Decision Outcome

Chosen option: "Id of the pizza in the address, with the plan in demonstration mode".

- **Order**: `/orders?id={orderId}&pizza={workItemId}`. A pizza that is not of the order is ignored.
- **Viewer**: `/visualization3d?plan={planId}&pizza={workItemId}`. `plan` is the parameter of WEB11, so the plan is replayed at once; `pizza` only highlights.
- **Link shown only when it helps**: the Active plan has the pizza and the user has `kitchen:read`.
- **Highlight**: a ring attached to the 3D object of the pizza, its bars in the timeline and its row in the operational panel. The id is read in each frame, so another selection does not restart the animations.
- **Operational mode**: still entered only with its own control; the pizza stays highlighted there.

### Positive Consequences

- Each view of a pizza has an address that can be reloaded or shared with other staff.
- Users who cannot record progress can also see the pizza in the plan.
- The address has only technical ids; each page reads its data with the permissions of the user.

### Negative Consequences

- Choosing another plan in the viewer removes the pizza from the address.
- An address may outlive its plan: the viewer then warns that the plan was superseded, or that it does not have the pizza.
- Work finished before the origin of the plan is not played, so it cannot be highlighted.

## Pros and Cons of the Options

### Id of the pizza in the address

- Good, because reload, back button and links work without more code.
- Good, because it is how the lists and the plan of the viewer already work.
- Bad, because every page must handle unknown ids.

### Selection in a shared store

- Good, because the address stays short.
- Bad, because the selection is lost on reload and couples the features.

### Link that opens the operational mode

- Good, because the user sees the real pizza with one click.
- Bad, because a link would lead to operational actions, against BCK17.
- Bad, because users without `preparations:progress` could not use it.
