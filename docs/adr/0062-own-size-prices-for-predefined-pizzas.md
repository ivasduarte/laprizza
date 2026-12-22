# Own Size Prices for Predefined Pizzas

- Status: accepted
- Deciders: Development Team, restaurant owner
- Date: 2026-12-22

Technical Story: [BCK12] Customer Orders and Pizza Preparation Queue, [WEB08] Order menu

Amends: [ADR-0060](0060-pizza-price-as-the-sum-of-component-size-prices.md)

## Context and Problem Statement

ADR-0060 prices every pizza as the sum of its component size prices. The restaurant's price list (22/12/2026) gives each menu pizza its own price for each size (Pequena, Média, Familiar). For 6 of the 18 pizzas the sum of the ingredients does not reach that price: up to +2.20 € higher (Maluca, Calzone, Familiar) and up to −3.40 € lower ("ao Gosto", whose recipe is only the base). The restaurant owner chose the price list.

## Decision Drivers

- The menu price of a predefined pizza must be the restaurant's price, for every size.
- Personalized pizzas keep a price that follows the chosen components.
- Existing pizzas without prices keep working without a migration.

## Considered Options

- Own price per size on the predefined pizza, with the sum of components as fallback
- Keep the sum of components (ADR-0060) and change the ingredient prices until every sum matches

## Decision Outcome

Chosen option: "Own price per size on the predefined pizza, with the sum of components as fallback", because it reproduces the price list exactly and keeps one pricing rule for personalized pizzas.

- `PredefinedPizza.sizePrices: [{ pizzaSizeId, price }]`, optional, at most one entry per offered size, `price >= 0` with at most 2 decimals (`validateSizePrices`).
- `itemUnitPrice(kind, pizza, sizeId, components)`: a `PREDEFINED` item uses `sizePriceOf(pizza.sizePrices, sizeId)` when there is one; otherwise, and always for `PERSONALIZED`, `unitPriceOf(components)` (ADR-0060).
- Every default component still needs a price for the size; without it the item is rejected (`componentSizeNotConfigured`) and the order menu shows the size with `price: null`.
- The component prices stay in the order snapshot; the item's `unitPrice` is the one charged.
- `PUT /predefined-pizzas/{id}` with `sizePrices` replaces them; when only `sizeIds` change, the prices of the removed sizes are dropped.

```mermaid
flowchart TD
    A[Order item] --> B{kind}
    B -- PERSONALIZED --> S[Sum of component prices for the size]
    B -- PREDEFINED --> C{Pizza has a price for the size?}
    C -- yes --> O[Own size price]
    C -- no --> S
```

### Positive Consequences

- The menu and the orders show the price list's prices.
- Personalizing a pizza still adds or removes the price of each ingredient.

### Negative Consequences

- A personalized pizza that keeps the same components as a predefined one may cost differently (sum of components).
- Two prices to maintain for a predefined pizza: its size prices and its components' prices.

## Pros and Cons of the Options

### Own price per size, with fallback

- Good, because it matches the price list and needs no migration.
- Bad, because the predefined and the personalized price of the same recipe can differ.

### Sum of components with adjusted ingredient prices

- Good, because one rule prices everything.
- Bad, because "ao Gosto" and the others cannot all match at the same time without per-pizza ingredients.
