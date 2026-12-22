import { useTranslation } from 'react-i18next';
import { pageList } from './pagination.js';

/**
 * "Showing 1–15 of 42 products" (announced politely when it changes) and, with more than one
 * page, Previous / page numbers / Next.
 */
export default function Pagination({ pagination, nounKey, label }) {
  const { t } = useTranslation();
  const { page, pages, total, from, to, goTo } = pagination;
  const noun = nounKey ? t(nounKey, { count: total }) : '';

  return (
    <div className="pagination">
      <p className="pagination-count" role="status" aria-live="polite">
        {t('entity.pagination.showing', { from, to, total, noun })}
      </p>
      {pages > 1 && (
        <nav aria-label={label ?? t('entity.pagination.label')}>
          <ul className="pagination-pages">
            <li>
              <button
                type="button"
                className="secondary small"
                onClick={() => goTo(page - 1)}
                disabled={page === 1}
              >
                <span aria-hidden="true">‹ </span>
                {t('entity.pagination.previous')}
              </button>
            </li>
            {pageList(page, pages).map((n, i) =>
              n === null ? (
                <li
                  key={`gap-${i}`}
                  aria-hidden="true"
                  className="pagination-gap"
                >
                  …
                </li>
              ) : (
                <li key={n}>
                  <button
                    type="button"
                    className="secondary small pagination-page"
                    onClick={() => goTo(n)}
                    aria-current={n === page ? 'page' : undefined}
                    aria-label={t('entity.pagination.page', { page: n })}
                  >
                    {n}
                  </button>
                </li>
              )
            )}
            <li>
              <button
                type="button"
                className="secondary small"
                onClick={() => goTo(page + 1)}
                disabled={page === pages}
              >
                {t('entity.pagination.next')}
                <span aria-hidden="true"> ›</span>
              </button>
            </li>
          </ul>
        </nav>
      )}
    </div>
  );
}
