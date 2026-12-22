import { useTranslation } from 'react-i18next';
import { useCan } from '../../shared/auth/use-can.js';
import { usePizzaSizeActive } from './use-pizza-size-active.js';

export default function PizzaSizeDetail({ size, onEdit, onClose }) {
  const { t } = useTranslation();
  const canWrite = useCan('pizzas:write');
  const {
    active,
    toggle: handleToggleActive,
    submitting,
    error,
    errorKey,
  } = usePizzaSizeActive(size);

  return (
    <section className="entity-card" aria-labelledby="pizza-size-title">
      <h2 id="pizza-size-title">
        {t('pizzaSizes.detailTitle', { name: size.name })}
      </h2>

      {error && !error.global && (
        <p className="message message-error" role="alert">
          {errorKey ? t(errorKey) : t(`feedback.errors.${error.kind}`)}
        </p>
      )}
      {!active && (
        <p className="message message-warning">
          {t('pizzaSizes.inactiveNote')}
        </p>
      )}

      <dl className="entity-fields">
        <dt>{t('pizzaSizes.col.name')}</dt>
        <dd>{size.name}</dd>
        <dt>{t('entity.status')}</dt>
        <dd>
          <span className={`entity-badge ${active ? 'is-active' : 'is-inactive'}`}>
            {t(active ? 'entity.active' : 'entity.inactive')}
          </span>
        </dd>
      </dl>

      <div className="entity-actions">
        <button type="button" className="secondary" onClick={onClose}>
          {t('entity.backToList')}
        </button>
        {canWrite && (
          <>
            <button
              type="button"
              className="secondary"
              onClick={onEdit}
              disabled={submitting}
            >
              {t('entity.edit')}
            </button>
            <button
              type="button"
              className={active ? 'danger' : undefined}
              onClick={handleToggleActive}
              disabled={submitting}
            >
              {t(active ? 'pizzaSizes.deactivate' : 'pizzaSizes.activate')}
            </button>
          </>
        )}
      </div>
    </section>
  );
}
