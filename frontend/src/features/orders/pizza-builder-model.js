/**
 * Step-by-step pizza builder: pure functions over GET /orders/menu, no React. One step per
 * component type (in assembly order), then a review step. The API stays the authority for
 * validation and prices (BCK12): these only guide the customer while they choose.
 */

const byAssemblyOrder = (a, b) =>
  (a.assemblyOrder ?? 0) - (b.assemblyOrder ?? 0);

/** Builder steps: one per component type that has components, in assembly order. */
export function builderSteps(menu) {
  return [...(menu?.componentTypes ?? [])]
    .sort(byAssemblyOrder)
    .map((type) => ({
      type,
      options: (menu.components ?? []).filter(
        (component) => component.typeId === type.id
      ),
    }))
    .filter((step) => step.options.length > 0);
}

/** How many components of the step are chosen, and whether that is within min/max. */
export function stepStatus(step, componentIds) {
  const optionIds = new Set(step.options.map((component) => component.id));
  const count = componentIds.filter((id) => optionIds.has(id)).length;
  const min = step.type.minQuantity ?? 0;
  const max = step.type.maxQuantity ?? null;
  return {
    count,
    min,
    max,
    ok: count >= min && (max === null || count <= max),
  };
}

/** Distinct allergens of the chosen components, sorted by name. */
export function selectionAllergens(componentIds, menu) {
  const chosen = new Set(componentIds);
  const byId = new Map();
  for (const component of menu?.components ?? []) {
    if (!chosen.has(component.id)) continue;
    for (const allergen of component.allergens ?? []) {
      if (allergen?.id && !byId.has(allergen.id))
        byId.set(allergen.id, allergen);
    }
  }
  return [...byId.values()].sort((a, b) =>
    (a.name ?? '').localeCompare(b.name ?? '')
  );
}

/** Allergens that the last change added (to announce them right away). */
export function addedAllergens(before, after, menu) {
  const previous = new Set(
    selectionAllergens(before, menu).map((allergen) => allergen.id)
  );
  return selectionAllergens(after, menu).filter(
    (allergen) => !previous.has(allergen.id)
  );
}

/** Layers of the assembly preview: chosen components grouped by type, bottom (first) to top. */
export function assemblyLayers(componentIds, menu) {
  const chosen = new Set(componentIds);
  return builderSteps(menu)
    .map(({ type, options }) => ({
      type,
      components: options.filter((component) => chosen.has(component.id)),
    }))
    .filter((layer) => layer.components.length > 0);
}
