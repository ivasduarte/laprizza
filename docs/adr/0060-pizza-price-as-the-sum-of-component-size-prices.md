# Pizza Price as the Sum of Component Size Prices

- Status: accepted, amended by [ADR-0062](0062-own-size-prices-for-predefined-pizzas.md) (own size prices of predefined pizzas)
- Deciders: Development Team
- Date: 2026-12-05

Technical Story: [BCK12] Customer Orders and Pizza Preparation Queue

## Context and Problem Statement

Orders must keep the price of each pizza in their order-time snapshot. The System Specification (II.3.1.2) says that component size prices determine the effect of each component on the price of a configured pizza, and leaves the final rule for predefined and personalized pizzas to the user stories; no user story of Sprints 1 to 3 defines it. The product that represents a predefined pizza has a `price`, but it does not depend on the size.

## Decision Drivers

- The price must depend on the size and on the chosen components.
- Same rule for predefined and personalized pizzas, without new manual data.
- Exact amounts (no floating-point drift).

## Considered Options

- Product price of the predefined pizza
- Product price of the predefined pizza plus or minus the changed components
- Sum of the Component Size Configuration prices of the components for the size

## Decision Outcome

Chosen option: "Sum of the Component Size Configuration prices of the components for the size", because it is the only rule that uses the data the specification defines for this purpose and works for any configuration and size.

- `unitPriceOf(components)` adds the `price` of each component's configuration for the selected size, in cents, and returns euros.
- A component without a configuration (or price) for the size makes the item invalid (`componentSizeNotConfigured`).
- `lineTotal = unitPrice × quantity`; `total` is the sum of the line totals.
- The prices are copied into the snapshot; later catalogue changes do not change confirmed orders.

### Positive Consequences

- Personalized pizzas are priced without extra rules.
- The quote and the submission give the same price.

### Negative Consequences

- `Products.price` of a predefined pizza is not used for ordering; the catalogue must show the quoted price for pizzas.
- This is a team assumption; if a later user story defines another rule, only `unitPriceOf` changes.

## Pros and Cons of the Options

### Product price of the predefined pizza

- Good, because it is already stored.
- Bad, because it ignores the size and cannot price personalized pizzas.

### Predefined price adjusted by the changed components

- Good, because the base price stays under the manager's control.
- Bad, because removals and replacements need rules that the specification does not give, and the base price still ignores the size.

### Sum of component size prices

- Good, because it depends on size and configuration and needs no new data.
- Bad, because a pizza is never priced differently from its ingredients.
