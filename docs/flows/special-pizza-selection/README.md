# Choose a Special Pizza - Design Diagrams

A Manager chooses the size and the ingredients of a special pizza in a panel over the 3D kitchen and creates its request with "Special Order!" (VIS09). The request is a simulation: VIS09 does not send it, and nothing in the restaurant changes. Sending it to the AI and following the pizza in the scene belong to VIS10.

| Attribute | Value |
| --- | --- |
| C4 views | Component, Level 3 (Logical View); dynamic, Level 3 (Process View) |
| Containers | Web Application, Back-End Application |
| Page | `/visualization3d`, demonstration mode, "Special pizza" in the toolbar of the viewer |
| Endpoints | `GET /orders/menu`, `GET /kitchen-configurations/active`. The request is made for `POST /preparation-plans/special-pizza-simulations`, which this flow does not call |
| Allowed roles | Manager: `kitchen:read` for the page and `plans:generate` for the panel |
| ADRs | [ADR-0075](../../adr/0075-special-pizza-panel-as-html-over-the-canvas.md) |

The use cases are described in the Use Case Views: [VIS09](../../analysis/use-case-views.md#vis09-special-pizza-ingredient-selection).

## Components

```plantuml
@startuml
!pragma layout smetana
title VIS09 - Special-Pizza Selection - C4 Component, Level 3 (Logical View)
left to right direction
skinparam componentStyle rectangle
skinparam shadowing false

rectangle "Web Application\n[Container: React, Vite]" as spa {
  component "**Visualization3dPage**\n[Component: React]" as page
  component "**SpecialPizzaOverlay**\n[Component: React]" as panel
  component "**Selection Rules**\n[Component: special-pizza-selection.js]" as selection
  component "**Panel Model**\n[Component: special-pizza-overlay-model.js]" as model
  component "**Bill of Materials**\n[Component: special-pizza-bom.js]" as bom
  component "**Special Order**\n[Component: special-pizza-order.js]" as order
  component "**Options**\n[Component: use-special-pizza-options.js,\nspecial-pizza-options.js]" as options
  component "**Kitchen Timing**\n[Component: use-kitchen-timing.js]" as timing
  component "**API Client**\n[Component: plan-api.js]" as client
  interface " " as iPanel
  interface " " as iSelection
  interface " " as iModel
  interface " " as iBom
  interface " " as iOrder
  interface " " as iOptions
  interface " " as iTiming
  interface " " as iClient
}
component "**Back-End Application**\n[Container: Node.js, Express]" as backend
interface " " as iApi

page --( iPanel
iPanel -- panel : selection, onChange,\norderKey, onOrder
panel --( iSelection
iSelection -- selection : toggle, size,\npre-fill, clear
panel --( iModel
iModel -- model : groups, summary,\nallergens
panel --( iBom
iBom -- bom : resolveBom
panel --( iOrder
iOrder -- order : orderKeyOf,\nspecialOrderOf
panel --( iOptions
iOptions -- options : view, options, retry
panel --( iTiming
iTiming -- timing : timing, error, retry
options --( iClient
timing --( iClient
iClient -- client : menu,\ngetActiveKitchen
client --( iApi
iApi -- backend : Back-End API\n[JSON/HTTPS]
@enduml
```

| Element (`frontend/src/features/visualization3d/`) | Responsibility |
| --- | --- |
| `visualization3d-page.jsx` | Keeps the selection and the key of its request while the page is open |
| `kitchen-scene.jsx`, `viewer-overlays.jsx` | Button of the toolbar and frame of the panel, beside the canvas |
| `plan/special-pizza-overlay.jsx` | Panel: menu pizza, size, ingredients, summary, problems, "Clear selection" and "Special Order!" |
| `plan/special-pizza-options.js`, `use-special-pizza-options.js`, `special-pizza-options-state.jsx` | Sizes, ingredients, allergens and menu pizzas, with the loading, empty and error states |
| `plan/special-pizza-selection.js` | Immutable selection and its limits, pre-filling and clearing |
| `plan/special-pizza-overlay-model.js` | Buttons by component type, summary and allergens |
| `plan/special-pizza-bom.js`, `use-kitchen-timing.js` | Bill of Materials for the size, or the problems with their names |
| `plan/special-pizza-order.js` | Request of a valid selection: ids, synthetic group and body |

## From the menu to the request

```plantuml
@startuml
title VIS09 UC1 and UC3 - Choose and Order - C4 Dynamic, Level 3 (Process View)
autonumber
actor "LaPrizza Manager" as manager
participant "SpecialPizzaOverlay\n[Component: React]" as panel
participant "Options and Kitchen Timing\n[Component: React hooks]" as reads
participant "Selection Rules, Bill of Materials\nand Special Order\n[Component: JavaScript]" as rules
participant "Visualization3dPage\n[Component: React]" as page
participant "Back-End Application\n[Container: Node.js, Express]" as api

manager -> panel : "Special pizza"
panel -> reads : useSpecialPizzaOptions()
reads -> api : GET /orders/menu
alt The menu cannot be read
  api --> reads : 5xx, timeout or no network
  reads --> panel : view "failed"
  panel --> manager : Reason and "Try again", no choices
else Menu read
  api --> reads : 200 pizzas, componentTypes, components
  reads --> panel : options
  panel -> reads : useKitchenTiming()
  reads -> api : GET /kitchen-configurations/active
  api --> reads : 200 preparationRuleVersions
  reads --> panel : timing rules of each size
  loop Each choice
    manager -> panel : Size, ingredient, "Use recipe" or "Clear selection"
    panel -> rules : selectSize, toggleIngredient,\nprefillSelection or clearSelection
    rules --> panel : New selection, or the problems of the recipe
    panel -> page : onChange(selection)
    page --> panel : selection
    panel -> rules : resolveBom(options, selection, timing)
    alt Not valid
      rules --> panel : problems
      panel --> manager : What to fix, "Special Order!" disabled
    else Valid
      rules --> panel : bom (dough units and entries)
      panel --> manager : Summary, allergens, "Special Order!" enabled
    end
  end
  manager -> panel : "Special Order!"
  panel -> rules : orderKeyOf(orderKey, selection, newId)
  rules --> panel : selection and requestId
  panel -> page : onOrder(key)
  page --> panel : orderKey
  panel -> rules : specialOrderOf(options, key, selection, resolved)
  rules --> panel : pizzaId, groupId, simulated, bom, body
  panel --> manager : Request created (simulation), with its id
  note over page, api : Nothing is sent: the request waits in memory for VIS10
end
@enduml
```

The menu is usually read before the panel opens, because the simulation form of the same page uses the same query.

## Options

`GET /orders/menu` gives everything the panel offers; nothing is fixed in the Web Application. `special-pizza-options.js` keeps the active components whose type has a `preparationRole` and that have at least one configured size. The sizes are the ones of the menu pizzas, because a simulation needs a size that a pizza offers.

| View | Condition | Panel |
| --- | --- | --- |
| `loading` | The first read has not ended | Loading placeholder |
| `failed` | The first read failed | Reason and "Try again" |
| `empty` | No size or no dough | Says that there is nothing to choose, with "Try again" |
| `ready` | Options read. If a later read fails, they stay with a warning | The choices |

## Selection rules

| Component type | Limits | Another ingredient |
| --- | --- | --- |
| Dough | Exactly 1 | Replaces the current one |
| Sauce, cheese | 0 or 1 | Replaces the current one |
| Topping | Any number | Is added |

- Pressing a chosen ingredient removes it.
- An ingredient without a configuration for the chosen size cannot be added. If it was already chosen it stays, marked, until it is removed.
- "Use recipe" replaces the ingredients with the ones of a menu pizza and keeps the size if the pizza is offered in it. A recipe that breaks the rules is refused as a whole, with every problem, and the selection does not change.
- Closing the panel or showing another plan keeps the selection. Leaving the page loses it.

## Bill of Materials

`resolveBom` resolves the selection for its size: the dough units and one entry per ingredient, with the stock units of `components[].prices[].stockUnits`. It is the same function for a selection made by hand and for one started from a menu pizza. It returns the complete Bill of Materials or every problem, each with the name of what causes it:

- **Selection:** no size or no dough, or a size or ingredient that is no longer available.
- **Size configuration:** an ingredient without a configuration for the size, or a dough without dough units for it.
- **Preparation times:** no active kitchen, no timing rule for the size, or a parameter of the rule missing. `useKitchenTiming` uses the highest `preparationRuleVersions` version, the one the back end sends to the AI service. Until the rules are read the recipe is not valid.

A missing value is never replaced by a default. The ingredients of a recipe that are not available come with their names in `pizzas[].unavailableComponents`. The back end and the AI service check the pizza again when it is simulated.

## Request

```plantuml
@startuml
!pragma layout smetana
title VIS09 - Request of the selection (special-pizza-order.js)
hide empty description

state "Not valid" as invalid : "Special Order!" disabled,\nwith the reasons
state "Valid" as valid : "Special Order!" enabled,\nno request
state "Ordered" as ordered : request in memory,\nwith its requestId

[*] --> invalid : panel opened, nothing chosen
invalid --> valid : last problem fixed
valid --> invalid : change that breaks a rule
valid --> ordered : "Special Order!" /\nnew requestId
ordered --> ordered : "Special Order!" /\nsame requestId
ordered --> valid : another valid selection
ordered --> invalid : change that breaks a rule,\nor "Clear selection"
invalid --> [*] : leave the page
valid --> [*] : leave the page
ordered --> [*] : leave the page
@enduml
```

- **Id:** `requestId` is a UUID v4, created with the first press and kept while the selection does not change, also when the panel is closed. Another selection is another pizza, with another id.
- **Group:** the pizza is `special-{requestId}`, alone in the group `special-group-{requestId}`, with `simulated: true` and `deliveryMarker: null`. The simulation endpoint builds the same ids from `requestId`, so the pizza of the panel is the pizza of the plan.
- **Body:** a `PERSONALIZED` pizza with the size and the ingredients. The endpoint requires `pizzaProductId`: it is the menu pizza the selection started from, or else the first one offered in the size.

VIS10 sends it with the hook that already exists: `simulate(order.body)` of `use-special-pizza.js`. Until then, the form "Special pizza (simulation)" (WEB11) is the only one that sends a simulation ([Play the Selected AI Plan](../assembly-line-animation/play-ai-plan.md#special-pizza-simulation-web117)).

## No operational effects

A special pizza creates no order, stock change, execution, delivery marker or plan. Each level has a test for it:

| Level | Test | What it checks |
| --- | --- | --- |
| Panel | `frontend/test/e2e/vis09-special-pizza-overlay.spec.js` | Every request of the browser, whatever its method, from opening the panel to leaving the page: only reads (`GET`), apart from the session |
| Request | `frontend/test/features/visualization3d-special-pizza-order.test.js` | Creating the request calls nothing; sending it calls only the simulation endpoint |
| Back end | `backend/test/api/special-pizza-side-effects.test.js` | The whole application with repositories that only answer reads: a simulated, repeated, refused or failed special pizza calls no other method |
| Database | `backend/test-integration/infrastructure/special-pizza-api.integration.test.js` | With a real MongoDB, no collection changes when a special pizza is simulated or when the AI service is down |
| Real system | `backend/test-flows/special-pizza-simulation-test-flow.http` | Orders, queue, stock, executions, plans and the Active plan are the same before and after; the special pizza has no execution and cannot be started |

## Acceptance criteria and extras

| Acceptance criterion (VIS09) | Where |
| --- | --- |
| One button per supported ingredient, with a clear selected state | [Options](#options); `aria-pressed`, colour and icon in `special-pizza-overlay.jsx` |
| Size selector and "Special Order!" button; valid size-dependent Bill of Materials before the AI; missing or incompatible size configurations and timing parameters refused | [Bill of Materials](#bill-of-materials) and [Request](#request) |
| Marked as a simulation, no commercial order or stock consumption, stable identifier | [Request](#request) and [No operational effects](#no-operational-effects) |

Extras, beyond these criteria:

- Starting from the recipe of a menu pizza.
- Allergens of the current selection, updated with each choice.
- "Clear selection" and a written summary of the choices.
- Every problem listed at the same time, with the name of the ingredient or parameter.
- Choices and request kept when the panel is closed or another plan is shown.

## Tests

- **Unit, Node.js mocks:** `visualization3d-special-pizza-selection.test.js`, `-options.test.js`, `-overlay.test.js`, `-bom.test.js` and `-order.test.js` in `frontend/test/features`; `order-menu.domain.test.js`, `order-catalogue.repository.test.js`, `special-pizza-simulation.service.test.js` and `special-pizza-side-effects.test.js` in `backend/test`.
- **Integration, real MongoDB:** `special-pizza-api.integration.test.js`.
- **End to end, mocked API:** `vis09-special-pizza-overlay.spec.js`; the states of the options in `web11-planning-viewer.spec.js`, and the release of the page with the panel open in `web10-viewer-lifecycle.spec.js`.
- **Test flows, real API, database and AI service:** `special-pizza-options-test-flow.http` and `special-pizza-simulation-test-flow.http`.
