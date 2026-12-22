import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import {
  useGetCatalogue,
  useGetStock,
} from '../../api/generated/default/default';
import { api } from '../../shared/api/index.js';
import { usersApi } from '../users/users.api.js';
import { usePermissions } from '../../shared/auth/use-can.js';
import { can } from '../../shared/auth/permissions.js';
import { useSession } from '../../shared/auth/use-session.js';
import {
  menuCounts,
  stockAlerts,
  userCounts,
  visibleKpis,
} from './dashboard-kpis.js';

/**
 * Operations overview above the quick links of the staff home page: one card per figure the
 * user may open (stock alerts, active kitchen layout, menu items, accounts). Each card links
 * to the page with the details; a card whose list fails says so instead of showing 0.
 */
export default function DashboardCards() {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const cards = visibleKpis((permission) => can(permissions, permission));
  if (cards.length === 0) return null;

  return (
    <section aria-labelledby="dashboard-title" className="dashboard">
      <h2 id="dashboard-title" className="section-title">
        {t('dashboard.title')}
      </h2>
      <ul className="dashboard-grid">
        {cards.map((card) => (
          <li key={card.id}>
            <KpiCard card={card} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function KpiCard({ card }) {
  switch (card.id) {
    case 'stock':
      return <StockCard path={card.path} />;
    case 'kitchen':
      return <KitchenCard path={card.path} />;
    case 'menu':
      return <MenuCard path={card.path} />;
    default:
      return <UsersCard path={card.path} />;
  }
}

/** Card frame: label, big figure (or a loading / error text) and a short detail line. */
function Card({ path, label, query, value, detail, tone }) {
  const { t } = useTranslation();
  let body;
  if (query.isPending)
    body = <span className="dashboard-value is-muted">…</span>;
  else if (query.isError)
    body = (
      <span className="dashboard-detail">{t('dashboard.unavailable')}</span>
    );
  else
    body = (
      <>
        <span className="dashboard-value">{value}</span>
        {detail && <span className="dashboard-detail">{detail}</span>}
      </>
    );

  return (
    <Link
      to={path}
      className={`dashboard-card${tone && !query.isPending && !query.isError ? ` is-${tone}` : ''}`}
      aria-busy={query.isPending || undefined}
    >
      <span className="dashboard-label">{label}</span>
      {body}
    </Link>
  );
}

function StockCard({ path }) {
  const { t } = useTranslation();
  const query = useGetStock();
  const { out, low } = stockAlerts(query.data);
  return (
    <Card
      path={path}
      query={query}
      label={t('dashboard.stock.label')}
      tone={out > 0 ? 'alert' : 'ok'}
      value={
        <>
          <span aria-hidden="true">{out > 0 ? '⚠ ' : '✓ '}</span>
          {out}
        </>
      }
      detail={
        out === 0 && low === 0
          ? t('dashboard.stock.none')
          : t('dashboard.stock.low', { count: low })
      }
    />
  );
}

function KitchenCard({ path }) {
  const { t } = useTranslation();
  // 404 = no layout is active: a valid answer, shown as such (not as an error).
  const query = useQuery({
    queryKey: ['kitchen-configurations', 'active', 'dashboard'],
    queryFn: async ({ signal }) => {
      try {
        return await api.get('/kitchen-configurations/active', {
          signal,
          feedback: 'silent',
        });
      } catch (error) {
        if (error?.status === 404) return null;
        throw error;
      }
    },
  });
  const active = query.data;
  return (
    <Card
      path={path}
      query={query}
      label={t('dashboard.kitchen.label')}
      tone={active ? 'ok' : 'alert'}
      value={
        <span className="dashboard-value-text">
          {active?.name ?? t('dashboard.kitchen.none')}
        </span>
      }
      detail={
        active
          ? t('dashboard.kitchen.elements', {
              count: active.content?.elements?.length ?? 0,
            })
          : t('dashboard.kitchen.noneHint')
      }
    />
  );
}

function MenuCard({ path }) {
  const { t } = useTranslation();
  const query = useGetCatalogue();
  const { items, categories } = menuCounts(query.data);
  return (
    <Card
      path={path}
      query={query}
      label={t('dashboard.menu.label')}
      value={items}
      detail={t('dashboard.menu.categories', { count: categories })}
    />
  );
}

function UsersCard({ path }) {
  const { t } = useTranslation();
  const { user } = useSession();
  const query = useQuery({
    queryKey: ['users', 'dashboard', user?.id ?? null],
    queryFn: ({ signal }) => usersApi.list(signal),
  });
  const { total, pending } = userCounts(query.data);
  return (
    <Card
      path={path}
      query={query}
      label={t('dashboard.users.label')}
      value={total}
      detail={t('dashboard.users.pending', { count: pending })}
    />
  );
}
