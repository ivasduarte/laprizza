import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import PizzaIllustration from './pizza-illustration.jsx';

/**
 * Branded error page (404 / 403): the code as an eyebrow, the line-art pizza, a title, the
 * reason and the ways out (home, back and, when the visitor may see it, the menu).
 */
export default function StatusPage({
  id,
  code,
  title,
  message,
  hint,
  showMenu = false,
  alert = false,
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const canGoBack =
    typeof window !== 'undefined' && window.history.state?.idx > 0;

  return (
    <section className="status-page" aria-labelledby={id}>
      <PizzaIllustration seed={code} className="status-page-art" />
      <div className="status-page-body">
        <p className="status-page-code">{code}</p>
        <h1 id={id}>{title}</h1>
        <p className="status-page-message" role={alert ? 'alert' : undefined}>
          {message}
        </p>
        {hint && <p className="status-page-hint">{hint}</p>}
        <div className="status-page-actions">
          <Link className="button" to="/">
            {t('access.goHome')}
          </Link>
          {showMenu && (
            <Link className="button secondary" to="/catalogue">
              {t('access.menu')}
            </Link>
          )}
          {canGoBack && (
            <button
              type="button"
              className="ghost"
              onClick={() => navigate(-1)}
            >
              {t('access.back')}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
