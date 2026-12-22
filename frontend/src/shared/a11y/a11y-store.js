export const A11Y_STORAGE_KEY = 'laprizza.a11y';

/** Text sizes offered (percent of the browser's own size). */
export const TEXT_SIZES = Object.freeze([100, 115, 130]);

export const DEFAULT_PREFERENCES = Object.freeze({
  textSize: 100,
  spacing: false, // reading spacing: letter, word and line spacing (WCAG 1.4.12 values)
  readableFont: false, // high-legibility font for all the text
  highContrast: false, // stronger borders, text and buttons
  reduceMotion: false, // on top of the operating-system setting
});

const FLAGS = ['spacing', 'readableFont', 'highContrast', 'reduceMotion'];

/** Valid preferences from anything (stored JSON, partial updates): unknown values fall back. */
export function sanitizePreferences(value) {
  const source = value && typeof value === 'object' ? value : {};
  const prefs = { ...DEFAULT_PREFERENCES };
  if (TEXT_SIZES.includes(Number(source.textSize)))
    prefs.textSize = Number(source.textSize);
  for (const flag of FLAGS) prefs[flag] = source[flag] === true;
  return prefs;
}

/**
 * Data attributes of <html> for the preferences (the CSS reads them). A default value has
 * no attribute, so the page without choices is exactly the normal page.
 */
export function preferenceAttributes(prefs) {
  return {
    'data-text-size': prefs.textSize === 100 ? null : String(prefs.textSize),
    'data-spacing': prefs.spacing ? 'on' : null,
    'data-font': prefs.readableFont ? 'readable' : null,
    'data-contrast': prefs.highContrast ? 'high' : null,
    'data-motion': prefs.reduceMotion ? 'reduce' : null,
  };
}

/** True when any preference differs from the default (shown on the header button). */
export const hasCustomPreferences = (prefs) =>
  Object.keys(DEFAULT_PREFERENCES).some(
    (key) => prefs[key] !== DEFAULT_PREFERENCES[key]
  );

/**
 * Accessibility preferences store: kept in this browser (localStorage) and applied as data
 * attributes on <html>. Browser dependencies are injectable, so it is testable in Node.
 *
 * @param {{ storage?: Storage, root?: HTMLElement }} [deps]
 */
export function createA11yStore({
  storage = globalThis.localStorage,
  root = globalThis.document?.documentElement,
} = {}) {
  const listeners = new Set();

  const read = () => {
    try {
      return sanitizePreferences(
        JSON.parse(storage?.getItem(A11Y_STORAGE_KEY) ?? 'null')
      );
    } catch {
      return { ...DEFAULT_PREFERENCES }; // corrupted value or blocked storage
    }
  };

  let prefs = read();

  function apply() {
    if (!root) return;
    for (const [name, value] of Object.entries(preferenceAttributes(prefs))) {
      if (value === null) root.removeAttribute(name);
      else root.setAttribute(name, value);
    }
  }

  function save() {
    try {
      if (hasCustomPreferences(prefs))
        storage?.setItem(A11Y_STORAGE_KEY, JSON.stringify(prefs));
      else storage?.removeItem(A11Y_STORAGE_KEY);
    } catch {
      // Storage blocked: the choice still applies to this page.
    }
  }

  function set(patch) {
    prefs = sanitizePreferences({ ...prefs, ...patch });
    apply();
    save();
    listeners.forEach((listener) => listener());
  }

  return {
    init: apply,
    get: () => prefs,
    set,
    reset: () => set(DEFAULT_PREFERENCES),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const a11yStore = createA11yStore();

/** Reduced motion asked by the system or by the accessibility menu (for JS animations). */
export function prefersReducedMotion() {
  if (typeof window === 'undefined') return false;
  return (
    document.documentElement.dataset.motion === 'reduce' ||
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}
