import {
  useCallback,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  TEXT_SIZES,
  a11yStore,
  hasCustomPreferences,
} from '../a11y/a11y-store.js';
import { themeStore } from '../theme/theme-store.js';
import { useTheme } from '../theme/use-theme.js';
import { AccessibilityIcon } from './icons.jsx';
import { useDismiss } from './use-dismiss.js';

/**
 * Header "Accessibility options" button and popover: text size, reading spacing, a
 * high-legibility font, high contrast and reduced motion. Every choice is kept in this
 * browser and applied at once. The button's name and tooltip say what it opens; a dot shows
 * that some option is on.
 */
export default function AccessibilityMenu() {
  const { t } = useTranslation();
  const prefs = useSyncExternalStore(a11yStore.subscribe, a11yStore.get);
  const isDark = useTheme() === 'dark';
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const panelId = useId();
  const titleId = useId();
  const close = useCallback(() => setOpen(false), []);
  useDismiss({
    open,
    onClose: close,
    containerRef: rootRef,
    returnFocusRef: buttonRef,
  });

  const custom = hasCustomPreferences(prefs);
  const toggles = [
    ['spacing', 'a11y.spacing', 'a11y.spacingHint'],
    ['readableFont', 'a11y.readableFont', 'a11y.readableFontHint'],
    ['highContrast', 'a11y.highContrast', 'a11y.highContrastHint'],
    ['reduceMotion', 'a11y.reduceMotion', 'a11y.reduceMotionHint'],
  ];

  return (
    <div className="a11y-menu" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className={`icon-button a11y-button${custom ? ' is-custom' : ''}`}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={t('a11y.open')}
        title={t('a11y.open')}
        onClick={() => setOpen((value) => !value)}
      >
        <AccessibilityIcon />
        {custom && <span className="a11y-dot" aria-hidden="true" />}
      </button>

      <div
        id={panelId}
        className="a11y-popover"
        role="group"
        aria-labelledby={titleId}
        hidden={!open}
      >
        <p id={titleId} className="a11y-title">
          {t('a11y.title')}
        </p>

        <fieldset className="a11y-sizes">
          <legend>{t('a11y.textSize')}</legend>
          {TEXT_SIZES.map((size) => (
            <label key={size} className="a11y-size">
              <input
                type="radio"
                name={`${panelId}-size`}
                value={size}
                checked={prefs.textSize === size}
                onChange={() => a11yStore.set({ textSize: size })}
              />
              <span>{size}%</span>
            </label>
          ))}
        </fieldset>

        <ul className="a11y-toggles">
          {/* Narrow phones: the header has no room for the theme button, so it lives here. */}
          <li className="a11y-theme-item">
            <label className="a11y-toggle">
              <input
                type="checkbox"
                checked={isDark}
                onChange={themeStore.toggle}
              />
              <span>
                <strong>{t('theme.dark')}</strong>
              </span>
            </label>
          </li>
          {toggles.map(([key, label, hint]) => (
            <li key={key}>
              <label className="a11y-toggle">
                <input
                  type="checkbox"
                  checked={prefs[key]}
                  onChange={(event) =>
                    a11yStore.set({ [key]: event.target.checked })
                  }
                  aria-describedby={`${panelId}-${key}`}
                />
                <span>
                  <strong>{t(label)}</strong>
                  <span id={`${panelId}-${key}`} className="a11y-hint">
                    {t(hint)}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>

        <button
          type="button"
          className="secondary small"
          onClick={a11yStore.reset}
          disabled={!custom}
        >
          {t('a11y.reset')}
        </button>
      </div>
    </div>
  );
}
