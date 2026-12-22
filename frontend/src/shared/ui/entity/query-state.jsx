import { useTranslation } from 'react-i18next';
import { normalizeError } from '../../api/error-normalizer.js';
import { errorMessage } from '../../api/error-text.js';
import { useSearchParams } from 'react-router-dom';
import Loading from '../feedback/loading.jsx';
import EmptyState from '../empty-state.jsx';
import { clearedListParams } from './list-params.js';

export default function QueryState({
  query,
  isEmpty = false,
  searchTerm = '',
  emptyText,
  noResultsText,
  unavailableText,
  unavailable = false,
  unavailableAction = null,
  loading = null,
  onClear,
  children,
}) {
  const { t } = useTranslation();
  const [, setParams] = useSearchParams();
  // Default "clear": the list pages keep the search and every filter in the address.
  const clearListParams = () => setParams(clearedListParams);
  const detailMode = unavailableText !== undefined;

  const showUnavailable = () => (
    <div className="message message-warning entity-actions" role="status">
      <span>{unavailableText}</span>
      {unavailableAction}
    </div>
  );

  // `loading` replaces the generic spinner (e.g. a skeleton with the shape of the content).
  if (query.isPending) return loading ?? <Loading />;

  if (query.isError) {
    const error = normalizeError(query.error);
    if (
      detailMode &&
      (error.kind === 'notFound' || error.kind === 'validation')
    ) {
      return showUnavailable();
    }

    const failure = (
      <div className="message message-error entity-actions" role="alert">
        <span>
          {error.global ? t('entity.loadFailed') : errorMessage(t, error)}
        </span>
        {/* Repeating an invalid request (400) would fail the same way. */}
        {error.kind !== 'validation' && (
          <button
            type="button"
            className="secondary small"
            onClick={() => query.refetch()}
            disabled={query.isFetching}
          >
            {t('feedback.retry')}
          </button>
        )}
      </div>
    );
    // A failed refresh keeps the last data on screen, below the error.
    if (query.data === undefined) return failure;
    return (
      <>
        {failure}
        {children}
      </>
    );
  }

  if (detailMode && unavailable) return showUnavailable();

  if (isEmpty) {
    // Nothing matches a search or a filter: offer the way back to the full list.
    const clear = searchTerm ? (
      <button
        type="button"
        className="secondary small"
        onClick={onClear ?? clearListParams}
      >
        {t('emptyState.clear')}
      </button>
    ) : null;
    return (
      <EmptyState
        seed={searchTerm ? 'no-results' : 'empty'}
        text={
          searchTerm
            ? (noResultsText ?? t('entity.noResults', { term: searchTerm }))
            : (emptyText ?? t('entity.empty'))
        }
        action={clear}
      />
    );
  }

  return children;
}
