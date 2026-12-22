import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

/** Wait after the last keystroke before searching (live filtering). */
export const SEARCH_DEBOUNCE_MS = 300;

/**
 * Search field with live filtering: the search runs by itself SEARCH_DEBOUNCE_MS after the user
 * stops typing (replacing the history entry, so Back does not replay every keystroke). Enter or
 * the Search button still search at once.
 */
export default function SearchBar({
  value,
  onSearch,
  label,
  hint,
  maxLength = 100,
  action = null,
  debounceMs = SEARCH_DEBOUNCE_MS,
}) {
  const { t } = useTranslation();

  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const [term, setTerm] = useState(value);
  const onSearchRef = useRef(onSearch);
  onSearchRef.current = onSearch;

  // A new value from outside (Back, a link, Clear) replaces the text, but a live search of the
  // text being typed must not trim it under the cursor ("pizza " stays "pizza ").
  useEffect(() => {
    setTerm((current) => (current.trim() === value ? current : value));
  }, [value]);

  useEffect(() => {
    const trimmed = term.trim();
    if (trimmed === value) return undefined;
    const timer = setTimeout(
      () => onSearchRef.current(trimmed, { replace: true }),
      debounceMs
    );
    return () => clearTimeout(timer);
  }, [term, value, debounceMs]);

  const handleSubmit = (event) => {
    event.preventDefault();
    onSearch(term.trim());
  };

  const handleClear = () => {
    setTerm('');
    onSearch('');
  };

  return (
    <form role="search" className="entity-search" onSubmit={handleSubmit}>
      <div>
        <label htmlFor={inputId}>{label}</label>
        <input
          id={inputId}
          type="search"
          value={term}
          maxLength={maxLength}
          onChange={(event) => setTerm(event.target.value)}
          aria-describedby={hint ? hintId : undefined}
        />
        {hint && (
          <p id={hintId} className="entity-hint">
            {hint}
          </p>
        )}
      </div>
      <div className="entity-actions">
        <button type="submit">{t('entity.search')}</button>
        {(value || term) && (
          <button type="button" className="secondary" onClick={handleClear}>
            {t('entity.clear')}
          </button>
        )}
      </div>
      {action && <div className="entity-search-add">{action}</div>}
    </form>
  );
}
