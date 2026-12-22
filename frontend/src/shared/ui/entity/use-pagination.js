import { useSearchParams } from 'react-router-dom';
import { PAGE_SIZE, paginate, parsePage } from './pagination.js';

/**
 * Current page of a loaded list, kept in the URL (?page=2): Back/Forward and shared links keep
 * the page. A new search or filter resets it (use-entity-params.js clears `page`).
 */
export function usePagination(items, pageSize = PAGE_SIZE) {
  const [params, setParams] = useSearchParams();
  const result = paginate(items, parsePage(params.get('page')), pageSize);
  const goTo = (page) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (page > 1) next.set('page', String(page));
      else next.delete('page');
      return next;
    });
  return { ...result, goTo };
}
