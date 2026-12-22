import { useTranslation } from 'react-i18next';
import { useCan } from '../auth/use-can.js';
import StatusPage from './status-page.jsx';

export default function NotFound() {
  const { t } = useTranslation();
  const canSeeMenu = useCan('catalogue:read');

  return (
    <StatusPage
      id="not-found-title"
      code={t('access.notFoundCode')}
      title={t('access.notFoundTitle')}
      message={t('access.notFoundMessage')}
      hint={t('access.notFoundHint')}
      showMenu={canSeeMenu}
    />
  );
}
