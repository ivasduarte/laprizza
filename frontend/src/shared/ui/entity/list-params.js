/**
 * Address parameters that only change what a list shows (search, filters, page). Clearing
 * them brings back the full list; anything else in the address (e.g. an open record) stays.
 */
export const LIST_PARAMS = Object.freeze([
  'q',
  'page',
  'categoryId',
  'sellable',
  'status',
  'exclude',
  'inactive',
]);

/** Copy of the parameters without the search and the filters of the list. */
export function clearedListParams(current) {
  const next = new URLSearchParams(current);
  for (const name of LIST_PARAMS) next.delete(name);
  return next;
}
