# VIS09 - Special Pizza Ingredient Selection

LaPrizza - LEI-ISEP 5th Semester Integrative Project 2026/27 - Team 1, class 3DI.

> *As a LaPrizza Manager, I want ingredient-selection controls and a Special Order button, so that I can request a pizza in the viewer.*

**What was done.** The 3D viewer has a "Special pizza" panel where the Manager chooses a size and the ingredients and creates a request with "Special Order!". The request is a simulation and stays in the page: sending it to the AI belongs to VIS10. The panel is HTML over the canvas ([ADR-0075](../../adr/0075-special-pizza-panel-as-html-over-the-canvas.md)).

## Contents

- [Overview](#overview)
- [Location](#location)
- [Controls](#controls)
- [Checks before the request](#checks-before-the-request)
- [Extras](#extras)
- [Tests](#tests)
- [Evidence](#evidence)
- [Traceability](#traceability)
- [Known limitations](#known-limitations)
- [Use of AI-generated content](#use-of-ai-generated-content)
- [Related](#related)

## Overview

1. The panel reads the sizes, ingredients, allergens and menu pizzas from `GET /orders/menu`, and the timing rules from `GET /kitchen-configurations/active`.
2. Each choice gives a new selection: exactly one dough, at most one sauce and one cheese, any number of toppings.
3. The selection is resolved into the Bill of Materials of its size, or into the list of problems.
4. "Special Order!" is enabled only when there are no problems. It creates the request, with an identifier that stays the same while the selection does not change.

The component, sequence and state diagrams are in [Choose a Special Pizza](../../flows/special-pizza-selection/README.md).

## Location

| Item | Value |
| --- | --- |
| Page | `/visualization3d`, demonstration mode, button "Special pizza" of the toolbar |
| Permissions | `kitchen:read` for the page and `plans:generate` for the panel (Manager) |
| Front end | `frontend/src/features/visualization3d/plan/special-pizza-*`, `use-special-pizza-options.js` and `use-kitchen-timing.js` |
| Back end | `order-menu.domain.js` and `order-catalogue.repository.js` (role, stock units and unavailable ingredients in the menu); `special-pizza-simulation.service.js` (`requestId`) |

## Controls

| Control | Mouse | Keyboard | Result |
| --- | --- | --- | --- |
| "Special pizza" | Click | Tab, then Enter or Space | Opens or closes the panel. The choices are kept |
| Ingredient | Click | Tab, then Enter or Space | Adds or removes it. Another dough, sauce or cheese replaces the current one |
| Size, "Start from a pizza of the menu" | Click | Tab, then the arrow keys | Chooses a value |
| "Use recipe" | Click | Tab, then Enter or Space | Fills the selection with the recipe of the menu pizza |
| "Clear selection" | Click | Tab, then Enter or Space | Removes every choice |
| "Special Order!" | Click | Tab, then Enter or Space | Creates the request |

A chosen ingredient has another colour and a check mark instead of a plus, and `aria-pressed` tells it to a screen reader. The camera listens to the canvas and to the keys pressed on the view itself, so using the panel does not move it.

## Checks before the request

| Check | Refused when |
| --- | --- |
| Selection | There is no size or no dough, or something chosen is no longer available |
| Size configuration | An ingredient has no configuration for the size, or the dough has no dough units for it |
| Timing | There is no active kitchen, no timing rule for the size, or a parameter of the rule is missing |

Each problem names the ingredient or parameter that causes it. A missing value is never replaced by a default. The back end and the AI service check the pizza again when it is simulated.

A valid request is `special-{requestId}`, alone in the group `special-group-{requestId}`, with `simulated: true` and no delivery marker.

## Extras

These features go beyond the acceptance criteria:

- Starting from the recipe of a menu pizza.
- Allergens of the current selection.
- "Clear selection" and a written summary of the choices.
- Every problem listed at the same time.
- Choices and request kept when the panel is closed or another plan is shown.

## Tests

| Test | What it covers |
| --- | --- |
| `frontend/test/features/visualization3d-special-pizza-*.test.js` | Selection rules, options, panel model, Bill of Materials and request |
| `backend/test/domain/order-menu.domain.test.js`, `backend/test/infrastructure/order-catalogue.repository.test.js` | Role, stock units and unavailable ingredients in the menu |
| `backend/test/api/special-pizza-side-effects.test.js` | The whole application with repositories that only answer reads: a special pizza writes nothing |
| `backend/test-integration/infrastructure/special-pizza-api.integration.test.js` | Real MongoDB: valid request, size without configuration and AI service unavailable; no collection changes |
| `frontend/test/e2e/vis09-special-pizza-overlay.spec.js` | 11 tests in the browser: mouse, keyboard, camera, recipe, allergens, problems, request, unavailable menu and page entered again |
| `backend/test-flows/special-pizza-options-test-flow.http`, `special-pizza-simulation-test-flow.http` | Real API, database and AI service: options, simulation, refused pizzas, and the same orders, stock, executions and plans before and after |

Results of 29 December 2026, all passed: 1908 unit tests in the back end, 914 unit tests in the front end, 137 integration tests, 165 E2E tests and 1843 requests of the test flows.

## Evidence

Screenshots in `docs/visualization-3d/sprint-3/img/vis09/`. The API is simulated in all of them, with the menu of `backend/seed/menu.json`. In Figure 6 the large size of one ingredient was removed on purpose.

| # | What it shows | Evidence | How to obtain it |
| --- | --- | --- | --- |
| 1 | Before VIS09: no choice of ingredients | Figures 1 and 2 | The version before commit `5ac04af`. The form of Figure 2 still exists and only offers menu pizzas |
| 2 | One button per ingredient and a size selector | Figure 3 | Sign in as Manager, open the 3D page and press "Special pizza" |
| 3 | Selected and deselected states | Figure 4 | Choose the size and a menu pizza, then press "Use recipe" |
| 4 | Valid Bill of Materials and request with its identifier | Figure 5 | Press "Special Order!" |
| 5 | Incompatible size refused, with the reason | Figure 6 | Choose a size that a chosen ingredient does not have |
| 6 | Menu unavailable | Figure 7 | Open the panel while the menu cannot be read |
| 7 | Panel in Portuguese | Figure 8 | Change the language of the page |

**Figure 1 - Viewer before VIS09**

![Figure 1](img/vis09/01-viewer-before.jpg)

**Figure 2 - Form of the page before VIS09**

![Figure 2](img/vis09/02-form-before.jpg)

**Figure 3 - Panel with the sizes and ingredients**

![Figure 3](img/vis09/03-panel-open.jpg)

**Figure 4 - Recipe of a menu pizza, with the chosen ingredients highlighted**

![Figure 4](img/vis09/04-recipe-loaded.jpg)

**Figure 5 - Valid recipe and created request**

![Figure 5](img/vis09/05-request-created.jpg)

**Figure 6 - Ingredient without the chosen size**

![Figure 6](img/vis09/06-size-not-configured.jpg)

**Figure 7 - Menu unavailable**

![Figure 7](img/vis09/07-menu-unavailable.jpg)

**Figure 8 - Panel in Portuguese**

![Figure 8](img/vis09/08-panel-portuguese.jpg)

## Traceability

| Acceptance criterion | Where |
| --- | --- |
| One selection button per supported ingredient, with clear selected and deselected feedback | Controls; Figures 3 and 4 |
| Size selector and "Special Order!" button; valid size-dependent BOM data; missing or incompatible size configurations and timing parameters refused | Checks before the request; Figures 5 and 6 |
| Marked as a simulation, without commercial orders or stock consumption, with a stable identifier | Checks before the request, Tests; Figure 5 |

## Known limitations

| Limitation | Impact | Mitigation |
| --- | --- | --- |
| The request is not sent | The special pizza does not appear in the kitchen yet | VIS10 sends it; until then the form "Special pizza (simulation)" simulates menu pizzas |
| The choices are kept only in the page | Leaving or reloading the page loses them | The recipe of a menu pizza can be loaded again |
| The panel covers part of the scene, and is small in a short window with a plan and its warnings | The list has to be scrolled | Full screen, or closing the panel, which keeps the choices |

## Use of AI-generated content

| Tool | Use | Validation |
| --- | --- | --- |
| Claude | Code, tests, documentation and screenshots of this user story | Automated tests listed above; documentation compared with the acceptance criteria and the code |

## Related

- [Choose a Special Pizza](../../flows/special-pizza-selection/README.md): diagrams and rules.
- [ADR-0075](../../adr/0075-special-pizza-panel-as-html-over-the-canvas.md): HTML panel instead of controls inside the scene.
- [Use Case Views](../../analysis/use-case-views.md#vis09-special-pizza-ingredient-selection): use cases of VIS09.
- [Play the Selected AI Plan](../../flows/assembly-line-animation/play-ai-plan.md#special-pizza-simulation-web117): simulation of a special pizza (WEB11).
