import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

/**
 * Menu sections (titled groups of links), shared by the ☰ panel and the staff sidebar.
 * `idPrefix` keeps the group title ids unique when both are in the page.
 */
export default function NavSections({ sections, idPrefix, onNavigate }) {
  const { t } = useTranslation();
  return sections.map((section) => {
    const titleId = section.id && `${idPrefix}-${section.id}`;
    return (
      <div
        key={section.id ?? 'top'}
        className={section.id ? 'nav-group' : 'nav-group nav-group-top'}
      >
        {section.labelKey && (
          <p id={titleId} className="nav-group-title">
            {t(section.labelKey)}
          </p>
        )}
        <ul className="nav-list" aria-labelledby={titleId || undefined}>
          {section.items.map((feature) => (
            <li key={feature.id}>
              <NavLink
                to={feature.path}
                end={feature.path === '/'}
                onClick={onNavigate}
              >
                {t(feature.labelKey)}
              </NavLink>
            </li>
          ))}
        </ul>
      </div>
    );
  });
}
