/** Pure helper of the menu card: the ingredient tags (no React, unit tested). */

const MAX_INGREDIENT_WORDS = 4;
const MIN_INGREDIENTS = 3;

/**
 * Splits a description written as an ingredient list ("Artisan dough, tomato sauce, ham and
 * oregano.") into tags. Returns null when the text is prose (a part is longer than a few words,
 * or there are fewer than three parts): the card then keeps the sentence.
 */
export function ingredientList(description) {
  const text = (description ?? '').trim().replace(/\.$/, '');
  if (!text) return null;
  const parts = text
    .split(/,\s*/)
    .flatMap((part, index, all) =>
      // Only the last item is joined with "and" / "e".
      index === all.length - 1 ? part.split(/\s+(?:and|e)\s+/) : [part]
    )
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length < MIN_INGREDIENTS) return null;
  if (parts.some((part) => part.split(/\s+/).length > MAX_INGREDIENT_WORDS))
    return null;
  return parts.map((part) => part.charAt(0).toUpperCase() + part.slice(1));
}
