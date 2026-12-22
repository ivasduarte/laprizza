import {
  Suspense,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import NavSections from './nav-sections.jsx';
import CommandPalette, {
  CommandPaletteButton,
} from './command-palette/command-palette.jsx';
import { isPaletteShortcut } from './command-palette/palette-model.js';
import { features } from '../../features/registry.js';
import { useTranslation } from 'react-i18next';
import AuthButton from './auth-button.jsx';
import LanguageSwitcher from './language-switcher.jsx';
import AccessibilityMenu from './accessibility-menu.jsx';
import Logo from './logo.jsx';
import SiteFooter from './site-footer.jsx';
import { useScrollRegions } from './use-scroll-regions.js';
import ThemeToggle from './theme-toggle.jsx';
import GlobalProgress from './feedback/global-progress.jsx';
import ToastRegion from './feedback/toast-region.jsx';
import ConfirmDialogHost from './feedback/confirm-dialog-host.jsx';
import { useDismiss } from './use-dismiss.js';
import {
  groupFeatures,
  navigationMode,
  visibleFeatures,
} from '../../features/navigation.js';
import Loading from './feedback/loading.jsx';
import Breadcrumbs from './breadcrumbs.jsx';
import { usePermissions } from '../auth/use-can.js';
import { useSession } from '../auth/use-session.js';

export default function Layout() {
  const { t } = useTranslation();

  const permissions = usePermissions();
  const { status } = useSession();
  const visible = visibleFeatures(features, {
    permissions,
    authenticated: status === 'authenticated',
  });
  const navSections = groupFeatures(visible);
  const mode = navigationMode(visible);

  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const headerRef = useRef(null);
  const mainRef = useRef(null);
  // Wide tables that scroll sideways (small screens, 200-400% zoom) stay keyboard-scrollable.
  useScrollRegions(mainRef, t('layout.scrollRegion'));
  const toggleRef = useRef(null);
  const navListId = useId();
  const sidebarId = useId();
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const closePalette = useCallback(() => setPaletteOpen(false), []);

  // Ctrl+K / Cmd+K opens the command palette from anywhere (also inside inputs).
  useEffect(() => {
    const onKeyDown = (event) => {
      if (isPaletteShortcut(event)) {
        event.preventDefault();
        setMenuOpen(false);
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useDismiss({
    open: menuOpen,
    onClose: closeMenu,
    containerRef: headerRef,
    returnFocusRef: toggleRef,
  });

  return (
    <div className="layout" data-nav={mode}>
      <GlobalProgress />
      <a className="skip-link" href="#main-content">
        {t('layout.skipToContent')}
      </a>
      <header ref={headerRef} className="layout-header">
        <div className="layout-header-inner">
          <Link to="/" className="brand-link" aria-label={t('layout.homeLink')}>
            <Logo />
          </Link>

          <nav
            className="layout-nav"
            aria-label={t('layout.primaryNav')}
            data-open={menuOpen}
          >
            {/* The menu always sits behind ☰: the header keeps the same layout at any width. */}
            <button
              ref={toggleRef}
              type="button"
              className="icon-button nav-toggle"
              aria-expanded={menuOpen}
              aria-controls={navListId}
              aria-label={t(menuOpen ? 'layout.closeMenu' : 'layout.openMenu')}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span className="nav-toggle-bars" aria-hidden="true" />
            </button>
            <div id={navListId} className="nav-panel">
              <NavSections
                sections={navSections}
                idPrefix={navListId}
                onNavigate={closeMenu}
              />
            </div>
          </nav>

          <div className="layout-actions">
            <CommandPaletteButton onOpen={() => setPaletteOpen(true)} />
            <LanguageSwitcher />
            <AccessibilityMenu />
            <ThemeToggle />
            <AuthButton />
          </div>
        </div>
        {/* Visitors and customers (few pages): one row of links under the header. */}
        {mode === 'topbar' && (
          <nav className="layout-topbar" aria-label={t('layout.primaryNav')}>
            <ul className="nav-list nav-list-inline">
              {visible.map((feature) => (
                <li key={feature.id}>
                  <NavLink to={feature.path} end={feature.path === '/'}>
                    {t(feature.labelKey)}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </header>
      <div className="layout-body">
        {/* Staff and managers: persistent sidebar grouped by section (wide screens). */}
        {mode === 'sidebar' && (
          <nav className="layout-sidebar" aria-label={t('layout.primaryNav')}>
            <NavSections sections={navSections} idPrefix={sidebarId} />
          </nav>
        )}
        <main
          id="main-content"
          ref={mainRef}
          className="layout-main"
          tabIndex={-1}
        >
          <Breadcrumbs features={features} />
          <Suspense fallback={<Loading variant="page" />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      <SiteFooter features={visible} />
      <ToastRegion />
      <ConfirmDialogHost />
      <CommandPalette
        open={paletteOpen}
        onClose={closePalette}
        features={visible}
      />
    </div>
  );
}
