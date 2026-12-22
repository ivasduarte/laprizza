/** Client-side pagination of an already loaded list (the list endpoints return every record). */

export const PAGE_SIZE = 15;

/** "3" -> 3; anything else (missing, 0, "x", "-2", "1.5") -> 1. */
export function parsePage(value) {
  const page = Number(value);
  return Number.isInteger(page) && page >= 1 ? page : 1;
}

/**
 * The slice of `items` for a page (clamped to the last page) and the numbers of the counter:
 * "Showing {from}–{to} of {total}". An empty list gives page 1 of 1, from = to = 0.
 */
export function paginate(items, requestedPage, pageSize = PAGE_SIZE) {
  const list = items ?? [];
  const total = list.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, requestedPage), pages);
  const start = (page - 1) * pageSize;
  const slice = list.slice(start, start + pageSize);
  return {
    items: slice,
    page,
    pages,
    total,
    from: total === 0 ? 0 : start + 1,
    to: start + slice.length,
  };
}

/**
 * Page buttons to show: always the first and last, the current one and its neighbours; gaps
 * become null (rendered as "…"). E.g. (6, 10) -> [1, null, 5, 6, 7, null, 10].
 */
export function pageList(page, pages) {
  const wanted = new Set([1, pages, page - 1, page, page + 1]);
  const sorted = [...wanted]
    .filter((n) => n >= 1 && n <= pages)
    .sort((a, b) => a - b);
  const out = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) out.push(null);
    out.push(n);
  });
  return out;
}
