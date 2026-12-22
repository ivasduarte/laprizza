/**
 * Catalogue allergen exclusion filter: pure functions, no React. The excluded allergen ids live
 * in the URL (?exclude=id1,id2), so a filtered view can be shared and survives a reload.
 */

export const EXCLUDE_PARAM = 'exclude';

/** Distinct allergens of the items, sorted by name (the options of the filter). */
export function allergenOptions(items) {
  const byId = new Map();
  for (const item of items ?? []) {
    for (const allergen of item.allergens ?? []) {
      if (allergen?.id && !byId.has(allergen.id))
        byId.set(allergen.id, allergen.name ?? allergen.id);
    }
  }
  return [...byId]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Items that contain none of the excluded allergens. */
export function excludeAllergens(items, excludedIds) {
  const excluded = new Set(excludedIds ?? []);
  if (excluded.size === 0) return [...(items ?? [])];
  return (items ?? []).filter(
    (item) =>
      !(item.allergens ?? []).some((allergen) => excluded.has(allergen?.id))
  );
}

/** "a,b,,a" -> ['a', 'b']: empty and repeated ids are dropped. */
export function parseExcluded(value) {
  return [
    ...new Set(
      (value ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean)
    ),
  ];
}

/** Adds or removes one allergen id; returns the new list (order of choice kept). */
export function toggleExcluded(excludedIds, id) {
  return excludedIds.includes(id)
    ? excludedIds.filter((existing) => existing !== id)
    : [...excludedIds, id];
}
