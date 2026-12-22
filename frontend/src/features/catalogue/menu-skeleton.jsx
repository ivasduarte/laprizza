import { useTranslation } from 'react-i18next';
import './catalogue.css';

/**
 * Loading placeholder of the menu grid: grey cards with the shape of the real ones, so the
 * layout does not jump when the products arrive. The shimmer stops with reduced motion.
 */
export default function MenuSkeleton({ count = 6 }) {
  const { t } = useTranslation();
  return (
    <div role="status">
      <span className="visually-hidden">{t('catalogue.loadingMenu')}</span>
      <ul className="menu-grid" aria-hidden="true">
        {Array.from({ length: count }, (_, index) => (
          <li key={index}>
            <div className="menu-card menu-card-skeleton">
              <div className="menu-card-media skeleton-block" />
              <div className="menu-card-body">
                <div className="menu-card-head">
                  <span className="skeleton-line skeleton-title" />
                  <span className="skeleton-line skeleton-price" />
                </div>
                <span className="skeleton-line" />
                <span className="skeleton-line skeleton-short" />
                <span className="skeleton-line skeleton-pill" />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
