/**
 * Horizontal scroll containers of wide tables (and, on small screens or at high zoom, the
 * tables themselves). When their content is wider than the box, keyboard users must be able
 * to focus them to scroll with the arrow keys (WCAG 2.1.1, axe "scrollable-region-focusable").
 */
export const SCROLL_REGION_SELECTOR =
  '.entity-table-scroll, .ai-scroll, .users-scroll, .sr-scroll, table';

/** Marks the attributes this module added, so they are removed only by it. */
export const MANAGED_ATTRIBUTE = 'data-scroll-region';

/** True when the box scrolls sideways (1px tolerance for sub-pixel widths). */
export const scrollsHorizontally = ({ scrollWidth, clientWidth }) =>
  clientWidth > 0 && scrollWidth > clientWidth + 1;

/**
 * Attributes a scroll container needs: focusable while it scrolls, and named for screen
 * readers (a table keeps its own name; a wrapper becomes a region named after its table).
 * Returns null when it does not scroll or is already focusable on its own.
 */
export function scrollRegionAttributes(
  { scrollWidth, clientWidth, tagName, hasTabIndex, managed, caption },
  fallbackLabel
) {
  if (!scrollsHorizontally({ scrollWidth, clientWidth })) return null;
  if (hasTabIndex && !managed) return null;
  if (tagName === 'TABLE') return { tabindex: '0' };
  return {
    tabindex: '0',
    role: 'region',
    'aria-label': caption?.trim() || fallbackLabel,
  };
}

/** Applies (or removes) the attributes on every scroll container under `root`. */
export function syncScrollRegions(root, fallbackLabel) {
  for (const element of root.querySelectorAll(SCROLL_REGION_SELECTOR)) {
    const managed = element.hasAttribute(MANAGED_ATTRIBUTE);
    const attributes = scrollRegionAttributes(
      {
        scrollWidth: element.scrollWidth,
        clientWidth: element.clientWidth,
        tagName: element.tagName,
        hasTabIndex: element.hasAttribute('tabindex'),
        managed,
        caption: element.querySelector('caption')?.textContent,
      },
      fallbackLabel
    );
    if (attributes) {
      for (const [name, value] of Object.entries(attributes))
        element.setAttribute(name, value);
      element.setAttribute(
        MANAGED_ATTRIBUTE,
        Object.keys(attributes).join(' ')
      );
    } else if (managed) {
      for (const name of element.getAttribute(MANAGED_ATTRIBUTE).split(' '))
        element.removeAttribute(name);
      element.removeAttribute(MANAGED_ATTRIBUTE);
    }
  }
}
