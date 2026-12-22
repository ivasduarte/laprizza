import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { features } from '../registry.js';
import BrandLogoLarge from '../../shared/ui/brand-logo-large.jsx';
import { useSession } from '../../shared/auth/use-session.js';
import {
  groupFeatures,
  isStaffFeature,
  visibleFeatures,
} from '../navigation.js';
import { usePermissions } from '../../shared/auth/use-can.js';
import { can } from '../../shared/auth/permissions.js';
import PublicLanding from './public-landing.jsx';
import HeroVisual from './hero-visual.jsx';
import DashboardCards from './dashboard-cards.jsx';
import { restaurantInfo } from './restaurant-info.js';
import './home.css';

/** Home sections, in display order; each one gathers menu groups (see NAV_GROUPS). */
const HOME_SECTIONS = [
  { id: 'menu', labelKey: 'home.sections.menu', groups: ['menu'] },
  { id: 'kitchen', labelKey: 'home.sections.kitchen', groups: ['kitchen'] },
  {
    id: 'people',
    labelKey: 'home.sections.people',
    groups: ['customers', 'administration'],
  },
];

function homeSections(features) {
  const placed = new Set();
  const sections = HOME_SECTIONS.map((section) => {
    const items = groupFeatures(features)
      .filter((group) => section.groups.includes(group.id))
      .flatMap((group) => group.items);
    items.forEach((item) => placed.add(item.id));
    return { ...section, items };
  });
  // A link outside the known groups is shown untitled rather than hidden.
  const rest = features.filter((feature) => !placed.has(feature.id));
  if (rest.length > 0)
    sections.push({ id: 'other', labelKey: null, items: rest });
  return sections.filter((section) => section.items.length > 0);
}

export default function HomePage() {
  const { t } = useTranslation();
  const { status } = useSession();

  const permissions = usePermissions();
  const anonymous = status === 'anonymous';
  const canOrder = can(permissions, 'orders:create');
  const quickLinks = visibleFeatures(features, {
    permissions,
    authenticated: status === 'authenticated',
  }).filter((feature) => feature.path !== '/');
  // Staff and managers get the system dashboard; visitors and customers get the restaurant.
  const staff = quickLinks.some(isStaffFeature);

  if (staff) {
    return (
      <>
        <section className="hero">
          <div>
            <h1>{t('home.welcome')}</h1>
            <p className="hero-lead">{t('home.description')}</p>
          </div>
          <div className="hero-art">
            <BrandLogoLarge className="hero-logo" />
          </div>
        </section>
        <DashboardCards />
        <QuickAccess links={quickLinks} />
      </>
    );
  }

  return (
    <>
      <section className="hero hero-public">
        <div>
          <p className="hero-eyebrow">{t('landing.hero.eyebrow')}</p>
          <h1>{t('landing.hero.title')}</h1>
          <p className="hero-lead">
            {t('landing.hero.lead', {
              minutes: restaurantInfo.averagePrepMinutes,
            })}
          </p>
          {anonymous && (
            <div className="hero-actions">
              {canOrder && (
                <Link className="button" to="/order">
                  {t('landing.cta.build')}
                </Link>
              )}
              <Link className="button secondary" to="/catalogue">
                {t('landing.cta.browse')}
              </Link>
              <Link className="hero-login" to="/login">
                {t('nav.login')}
              </Link>
            </div>
          )}
        </div>
        <HeroVisual />
      </section>

      {/* Visitors get the restaurant landing; signed-in customers keep their quick access grid. */}
      {anonymous ? (
        <PublicLanding canOrder={canOrder} />
      ) : (
        <QuickAccess links={quickLinks} />
      )}
    </>
  );
}

function QuickAccess({ links }) {
  const { t } = useTranslation();
  if (links.length === 0) return null;
  return (
    <section aria-labelledby="quick-access-title">
      <h2 id="quick-access-title" className="section-title">
        {t('home.quickAccess')}
      </h2>
      {homeSections(links).map((section) => (
        <div key={section.id} className="home-section">
          {section.labelKey && (
            <h3 className="home-section-title">{t(section.labelKey)}</h3>
          )}
          <ul className="card-grid">
            {section.items.map((feature) => (
              <li key={feature.id}>
                <Link className="card" to={feature.path}>
                  <span>{t(feature.labelKey)}</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
