import { useTranslation } from 'react-i18next';
import { normalizeError } from '../../../shared/api/error-normalizer.js';
import { errorMessage } from '../../../shared/api/error-text.js';
import EmptyState from '../../../shared/ui/empty-state.jsx';
import Loading from '../../../shared/ui/feedback/loading.jsx';
import { OptionsView } from './special-pizza-options.js';

/**
 * VIS09: shows the choices (`children`) only when the options of the back end were read; before
 * that, that they are loading, that there are none, or why they could not be read.
 *
 * @param {{menu: ReturnType<typeof
 *   import('./use-special-pizza-options.js').useSpecialPizzaOptions>, children: any}} props
 */
export default function SpecialPizzaOptionsState({ menu, children }) {
  const { t } = useTranslation();
  const { view, error, isReading, retry } = menu;
  if (view === OptionsView.LOADING) return <Loading />;
  const readAgain = (
    <button
      type="button"
      className="secondary"
      onClick={() => retry()}
      disabled={isReading}
    >
      {t('feedback.retry')}
    </button>
  );
  if (view === OptionsView.EMPTY)
    return (
      <EmptyState
        text={t('viewerPlan.special.options.empty')}
        action={readAgain}
      />
    );
  return (
    <>
      {error && (
        <p
          className={`message message-${view === OptionsView.FAILED ? 'error' : 'warning'}`}
          role="alert"
          data-testid="special-options-error"
        >
          {t(
            view === OptionsView.FAILED
              ? 'viewerPlan.special.options.failed'
              : 'viewerPlan.special.options.outdated'
          )}{' '}
          {errorMessage(t, normalizeError(error))} {readAgain}
        </p>
      )}
      {view === OptionsView.READY && children}
    </>
  );
}
