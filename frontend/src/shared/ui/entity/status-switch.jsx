import { useTranslation } from 'react-i18next';

/**
 * Inline Active/Inactive switch for a table row (role="switch"). The state is shown by the
 * thumb position AND the text, never by colour alone. Read-only users get the plain badge.
 */
export default function StatusSwitch({
  active,
  name,
  onToggle,
  busy,
  readOnly,
}) {
  const { t } = useTranslation();
  const text = t(active ? 'entity.active' : 'entity.inactive');

  if (readOnly) {
    return (
      <span className={`entity-badge ${active ? 'is-active' : 'is-inactive'}`}>
        {text}
      </span>
    );
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={active}
      aria-label={t('entity.statusToggle', { name })}
      className="status-switch"
      onClick={onToggle}
      disabled={busy}
      aria-busy={busy || undefined}
    >
      <span className="status-switch-track" aria-hidden="true">
        <span className="status-switch-thumb" />
      </span>
      <span className="status-switch-text">{text}</span>
    </button>
  );
}
