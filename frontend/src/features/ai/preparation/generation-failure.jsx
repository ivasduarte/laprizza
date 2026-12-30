import { useTranslation } from 'react-i18next';
import LeftOutOrders from './left-out-orders.jsx';

const RETRYABLE = new Set(['unavailable', 'outcomeUnknown', 'keyReused']);

/** Why the back end gave no plan (classifyGenerationError), with a retry when it can help. */
export default function GenerationFailure({ failure, onRetry, running }) {
  const { t } = useTranslation();
  if (!failure) return null;
  const { state, code, problems, leftOut, retryAfterSeconds } = failure;
  return (
    <>
      <div className="message message-error" role="alert">
        {t(`ai.prep.state.${state === 'nothingToPlan' ? code : state}`)}
        {retryAfterSeconds && (
          <> {t('ai.p.retryAfter', { seconds: retryAfterSeconds })}</>
        )}{' '}
        {RETRYABLE.has(state) && (
          <button
            type="button"
            className="secondary"
            onClick={onRetry}
            disabled={running}
          >
            {t('ai.r.retry')}
          </button>
        )}
        {problems.length > 0 && (
          <ul>
            {problems.map((problem, index) => (
              <li key={`${problem.code}-${index}`}>
                {problem.code}
                {problem.subjects.length > 0 && (
                  <code className="ai-subject">
                    {' '}
                    {problem.subjects.join(' · ')}
                  </code>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <LeftOutOrders orders={leftOut} />
    </>
  );
}
