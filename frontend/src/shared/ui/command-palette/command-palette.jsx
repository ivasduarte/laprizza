import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/index.js';
import { useCan } from '../../auth/use-can.js';
import {
  moveActive,
  pageCommands,
  rankCommands,
  recordCommands,
} from './palette-model.js';
import './command-palette.css';

/** Shortcut label for the current platform (⌘K on Apple devices, Ctrl+K elsewhere). */
const isApple = () =>
  /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '');

export function CommandPaletteButton({ onOpen }) {
  const { t } = useTranslation();
  const shortcut = isApple() ? '⌘K' : 'Ctrl+K';
  return (
    <button
      type="button"
      className="palette-trigger"
      onClick={onOpen}
      aria-haspopup="dialog"
      aria-keyshortcuts="Control+K Meta+K"
      title={t('palette.open')}
    >
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <circle
          cx="11"
          cy="11"
          r="7"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
        <path
          d="m20 20-3.5-3.5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <span className="palette-trigger-label">{t('palette.search')}</span>
      <kbd className="palette-kbd">{shortcut}</kbd>
    </button>
  );
}

/** Records the user may read, loaded only while the palette is open (errors stay silent). */
function useRecords(open) {
  const canProducts = useCan('products:read');
  const canCustomers = useCan('customers:read');
  const canKitchen = useCan('kitchen:read');
  const options = { feedback: 'silent' };
  const settings = { staleTime: 60_000, retry: false };
  const products = useQuery({
    queryKey: ['palette', 'products'],
    queryFn: () => api.get('/products', options),
    enabled: open && canProducts,
    ...settings,
  });
  const customers = useQuery({
    queryKey: ['palette', 'customers'],
    queryFn: () => api.get('/customers', options),
    enabled: open && canCustomers,
    ...settings,
  });
  const kitchens = useQuery({
    queryKey: ['palette', 'kitchen-configurations'],
    queryFn: () => api.get('/kitchen-configurations', options),
    enabled: open && canKitchen,
    ...settings,
  });
  const list = (query, allowed) =>
    allowed && Array.isArray(query.data) ? query.data : [];
  return {
    products: list(products, canProducts),
    customers: list(customers, canCustomers),
    kitchens: list(kitchens, canKitchen),
    loading:
      (canProducts && products.isFetching) ||
      (canCustomers && customers.isFetching) ||
      (canKitchen && kitchens.isFetching),
  };
}

/**
 * Global command palette: jump to any page, product, customer or kitchen layout. Modal
 * <dialog> with the ARIA combobox pattern (the input keeps focus; arrows move the active option).
 */
export default function CommandPalette({ open, onClose, features }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const dialogRef = useRef(null);
  const inputRef = useRef(null);
  const uid = useId();
  const listId = `${uid}-list`;
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const records = useRecords(open);

  const commands = useMemo(
    () => [
      ...pageCommands(features, t),
      ...recordCommands(records.products, {
        group: 'products',
        path: '/products',
        hint: t('palette.groups.products'),
      }),
      ...recordCommands(records.customers, {
        group: 'customers',
        path: '/customers',
        hint: (customer) => customer.email,
      }),
      ...recordCommands(records.kitchens, {
        group: 'kitchen',
        path: '/kitchen-configurations',
        hint: (layout) =>
          layout.isActive ? t('palette.activeLayout') : undefined,
        hash: true,
      }),
    ],
    [features, records.products, records.customers, records.kitchens, t]
  );
  const results = rankCommands(commands, query);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setQuery('');
      setActive(0);
      dialog.showModal();
      inputRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => setActive(0), [query]);

  // Esc (native "cancel") and a click on the backdrop close it through the parent state.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    const onCancel = (event) => {
      event.preventDefault();
      onClose();
    };
    const onClick = (event) => {
      if (event.target === dialog) onClose();
    };
    dialog.addEventListener('cancel', onCancel);
    dialog.addEventListener('click', onClick);
    return () => {
      dialog.removeEventListener('cancel', onCancel);
      dialog.removeEventListener('click', onClick);
    };
  }, [onClose]);

  const go = (command) => {
    if (!command) return;
    onClose();
    navigate(command.to);
  };

  const onKeyDown = (event) => {
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      if ((event.key === 'Home' || event.key === 'End') && query) return;
      event.preventDefault();
      setActive((index) => moveActive(index, event.key, results.length));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      go(results[active]);
    }
  };

  const optionId = (index) => `${uid}-option-${index}`;
  let lastGroup = null;

  return (
    <dialog
      ref={dialogRef}
      className="palette"
      aria-labelledby={`${uid}-title`}
    >
      <h2 id={`${uid}-title`} className="visually-hidden">
        {t('palette.title')}
      </h2>
      <div className="palette-search">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <circle
            cx="11"
            cy="11"
            r="7"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          />
          <path
            d="m20 20-3.5-3.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            results.length > 0 ? optionId(active) : undefined
          }
          aria-describedby={`${uid}-help`}
          placeholder={t('palette.placeholder')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onKeyDown}
          autoComplete="off"
          spellCheck={false}
        />
        <kbd className="palette-kbd">Esc</kbd>
      </div>

      <ul
        id={listId}
        role="listbox"
        className="palette-list"
        aria-label={t('palette.results')}
      >
        {results.map((command, index) => {
          const header = command.group !== lastGroup ? command.group : null;
          lastGroup = command.group;
          return (
            <li
              key={command.id}
              id={optionId(index)}
              role="option"
              aria-selected={index === active}
              className="palette-option"
              data-group-start={header ? 'true' : undefined}
              onMouseMove={() => setActive(index)}
              onClick={() => go(command)}
            >
              <span className="palette-option-label">{command.label}</span>
              <span className="palette-option-hint">
                {command.hint ?? t(`palette.groups.${command.group}`)}
              </span>
            </li>
          );
        })}
      </ul>
      {results.length === 0 && (
        <p className="palette-empty" role="status">
          {records.loading ? t('palette.loading') : t('palette.noResults')}
        </p>
      )}
      <p id={`${uid}-help`} className="palette-help">
        {t('palette.help')}
      </p>
    </dialog>
  );
}
