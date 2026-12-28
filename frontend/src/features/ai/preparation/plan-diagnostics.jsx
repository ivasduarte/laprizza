import { useTranslation } from 'react-i18next';
import LeftOutOrders from './left-out-orders.jsx';
import { diagnosticsOf } from './plan-details-model.js';

/** Everything the AI and the back end reported about a plan; nothing is hidden. */
export default function PlanDiagnostics({ result }) {
  const { t } = useTranslation();
  const { leftOut, warnings, errors, blocked } = diagnosticsOf(result);
  if (!leftOut.length && !warnings.length && !errors.length && !blocked.length)
    return <p>{t('ai.prep.details.noDiagnostics')}</p>;
  return (
    <>
      {(errors.length > 0 || blocked.length > 0) && (
        <div className="message message-error">
          <strong>{t('ai.prep.details.blockedTitle')}</strong>
          <ul>
            {errors.map((code) => (
              <li key={code}>{code}</li>
            ))}
            {blocked.map(({ pizzaId, activity, reason }) => (
              <li key={`${pizzaId}-${activity}`}>
                <code>{pizzaId}</code> —{' '}
                {t(`ai.prep.details.blocked.${reason}`, {
                  defaultValue: reason,
                })}
              </li>
            ))}
          </ul>
        </div>
      )}
      <LeftOutOrders orders={leftOut} />
      {warnings.length > 0 && (
        <div className="message message-warning">
          <strong>{t('ai.prep.warnings.title')}</strong>
          <ul>
            {warnings.map((warning, index) => (
              <li key={`${warning.code}-${index}`}>
                {t(`ai.prep.warnings.${warning.code}`, {
                  ...warning,
                  activity: t(`ai.prep.details.${warning.activity}`, {
                    defaultValue: '',
                  }),
                  defaultValue: warning.code,
                })}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
