import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import {
  useGetCatalogue,
  useGetCatalogueId,
} from '../../api/generated/default/default';
import QueryState from '../../shared/ui/entity/query-state.jsx';
import SearchBar from '../../shared/ui/entity/search-bar.jsx';
import { useEntityParams } from '../../shared/ui/entity/use-entity-params.js';
import { formatPrice } from '../products/use-product-references.js';
import CatalogueDetail from './catalogue-detail.jsx';
import MenuCard from './menu-card.jsx';
import MenuSkeleton from './menu-skeleton.jsx';
import { usePermissions } from '../../shared/auth/use-can.js';
import { can } from '../../shared/auth/permissions.js';
import PizzaIllustration from '../../shared/ui/pizza-illustration.jsx';
import { useMenuText } from '../../shared/i18n/use-menu-text.js';
import { matchesMenuSearch, searchesLocally } from './menu-search.js';
import {
  EXCLUDE_PARAM,
  allergenOptions,
  excludeAllergens,
  parseExcluded,
  toggleExcluded,
} from './allergen-filter.js';
import '../../shared/ui/entity/entity.css';
import './catalogue.css';

function categoriesOf(items, mt) {
  const byId = new Map();
  items.forEach((item) => {
    if (item.category?.id) byId.set(item.category.id, mt(item.category.name));
  });
  return [...byId].sort((a, b) => a[1].localeCompare(b[1]));
}

export default function CataloguePage() {
  const { t, i18n } = useTranslation();
  const mt = useMenuText();
  const { q, id, search, view, close, reset } = useEntityParams();
  // The API stores the menu in Portuguese: in English the search runs here, on the translations.
  const localSearch =
    Boolean(q) && searchesLocally(i18n.resolvedLanguage ?? i18n.language);
  const [params, setParams] = useSearchParams();
  const canOrder = can(usePermissions(), 'orders:create');
  const categoryId = params.get('categoryId') ?? '';

  const query = {};
  if (q && !localSearch) query.search = q;
  if (categoryId) query.categoryId = categoryId;
  const filtered = Boolean(q) || Object.keys(query).length > 0;
  const requested = Object.keys(query).length > 0;

  const all = useGetCatalogue();
  const list = useGetCatalogue(requested ? query : undefined);
  const detail = useGetCatalogueId(id, { query: { enabled: Boolean(id) } });
  const items = (list.data ?? [])
    .filter((item) => !localSearch || matchesMenuSearch(item, q))
    .sort((a, b) => mt(a.name).localeCompare(mt(b.name)));

  // Allergen exclusion is applied here, on the items the API returned (?exclude=id1,id2).
  const excluded = parseExcluded(params.get(EXCLUDE_PARAM));
  const allergenChoices = allergenOptions(all.data ?? [])
    .map((allergen) => ({ ...allergen, name: mt(allergen.name) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const visible = excludeAllergens(items, excluded);
  const setExcluded = (ids) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (ids.length > 0) next.set(EXCLUDE_PARAM, ids.join(','));
      else next.delete(EXCLUDE_PARAM);
      return next;
    });

  const setCategory = (value) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set('categoryId', value);
      else next.delete('categoryId');
      next.delete('id');
      return next;
    });

  return (
    <div className="entity-page">
      <header className="entity-header">
        <h1>{t('catalogue.title')}</h1>
      </header>

      {id ? (
        <QueryState
          query={detail}
          unavailableText={t('catalogue.unavailable')}
          unavailableAction={
            <button type="button" className="secondary small" onClick={reset}>
              {t('catalogue.backToCatalogue')}
            </button>
          }
        >
          {detail.data && (
            <CatalogueDetail item={detail.data} onClose={close} />
          )}
        </QueryState>
      ) : (
        <>
          <p>{t('catalogue.intro')}</p>
          <SearchBar
            value={q}
            onSearch={search}
            label={t('catalogue.searchLabel')}
            hint={t('catalogue.searchHint')}
          />
          <div className="entity-search">
            <div>
              <label htmlFor="catalogue-category">
                {t('catalogue.category')}
              </label>
              <select
                id="catalogue-category"
                value={categoryId}
                onChange={(event) => setCategory(event.target.value)}
              >
                <option value="">{t('catalogue.allCategories')}</option>
                {categoriesOf(all.data ?? [], mt).map(([value, name]) => (
                  <option key={value} value={value}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {allergenChoices.length > 0 && (
            <fieldset className="filter-pills">
              <legend>{t('catalogue.filters.exclude')}</legend>
              <p className="entity-hint" id="catalogue-exclude-hint">
                {t('catalogue.filters.excludeHint')}
              </p>
              <ul className="filter-pill-list">
                {allergenChoices.map((allergen) => {
                  const on = excluded.includes(allergen.id);
                  return (
                    <li key={allergen.id}>
                      <button
                        type="button"
                        className="filter-pill"
                        aria-pressed={on}
                        aria-describedby="catalogue-exclude-hint"
                        onClick={() =>
                          setExcluded(toggleExcluded(excluded, allergen.id))
                        }
                      >
                        <span aria-hidden="true">{on ? '⊘' : '+'}</span>
                        {allergen.name}
                      </button>
                    </li>
                  );
                })}
              </ul>
              {excluded.length > 0 && (
                <button
                  type="button"
                  className="ghost small"
                  onClick={() => setExcluded([])}
                >
                  {t('catalogue.filters.clear')}
                </button>
              )}
            </fieldset>
          )}

          <QueryState
            query={list}
            loading={<MenuSkeleton />}
            isEmpty={items.length === 0}
            searchTerm={filtered ? q || '*' : ''}
            emptyText={t('catalogue.empty')}
            noResultsText={t('catalogue.noResults')}
          >
            <p className="menu-count" role="status" aria-live="polite">
              {t('catalogue.filters.showing', {
                shown: visible.length,
                count: items.length,
              })}
            </p>
            {visible.length === 0 ? (
              <div className="empty-state" role="status">
                <PizzaIllustration seed="empty" className="empty-state-art" />
                <p>{t('catalogue.filters.allExcluded')}</p>
                <button
                  type="button"
                  className="secondary small"
                  onClick={() => setExcluded([])}
                >
                  {t('catalogue.filters.clear')}
                </button>
              </div>
            ) : (
              <ul className="menu-grid">
                {visible.map((item) => (
                  <li key={item.id}>
                    <MenuCard
                      item={item}
                      price={formatPrice(item.price, i18n.language)}
                      onView={() => view(item.id)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </QueryState>

          {/* Phones: the order action stays under the thumb while browsing the menu. */}
          {canOrder && (
            <div className="menu-order-bar">
              <Link className="button block" to="/order">
                {t('catalogue.orderBar')}
              </Link>
            </div>
          )}
        </>
      )}
    </div>
  );
}
