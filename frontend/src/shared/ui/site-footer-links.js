/** Public pages linked from the footer, when the visitor can open them. */
export const FOOTER_LINK_PATHS = Object.freeze([
  '/catalogue',
  '/order',
  '/my-orders',
]);

/** The footer's menu links: the visible features whose path is in FOOTER_LINK_PATHS, in that order. */
export const footerLinks = (features) =>
  FOOTER_LINK_PATHS.map((path) =>
    (features ?? []).find((feature) => feature.path === path)
  ).filter(Boolean);
