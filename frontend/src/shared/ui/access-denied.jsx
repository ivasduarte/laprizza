import { useTranslation } from 'react-i18next';
import StatusPage from './status-page.jsx';

export default function AccessDenied() {
  const { t } = useTranslation();

  return (
    <StatusPage
      id="access-denied-title"
      code={t('access.deniedCode')}
      title={t('access.deniedTitle')}
      message={t('access.deniedMessage')}
      hint={t('access.deniedHint')}
      alert
    />
  );
}
