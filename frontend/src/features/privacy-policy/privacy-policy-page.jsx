import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import {
  useGetPrivacyPolicy,
  useGetPrivacyPolicyVersions,
  useGetPrivacyPolicyVersionsVersion,
} from '../../api/generated/privacy-policy/privacy-policy';
import { useCan } from '../../shared/auth/use-can.js';
import QueryState from '../../shared/ui/entity/query-state.jsx';
import PolicyText from './policy-text.jsx';
import PublishPolicyForm from './publish-policy-form.jsx';
import '../../shared/ui/entity/entity.css';
import './privacy-policy.css';

/** GDP04: public page with the current Privacy Policy and every previous version. */
export default function PrivacyPolicyPage() {
  const { t, i18n } = useTranslation();
  const [params, setParams] = useSearchParams();
  const canPublish = useCan('privacy:publish');
  const publishing = canPublish && params.get('mode') === 'new';
  const requested = publishing ? null : params.get('version');

  const current = useGetPrivacyPolicy();
  const history = useGetPrivacyPolicyVersions();
  const selected = useGetPrivacyPolicyVersionsVersion(requested, {
    query: { enabled: requested !== null },
  });
  const shown = requested === null ? current : selected;
  const policy = shown.data;
  const archived = Boolean(
    policy && current.data && policy.version !== current.data.version
  );
  const nothingPublished = current.isError && current.error?.status === 404;

  const language = i18n.resolvedLanguage === 'pt' ? 'pt' : 'en';
  const formatDate = (value) =>
    new Intl.DateTimeFormat(language, {
      dateStyle: 'long',
      timeStyle: 'short',
    }).format(new Date(value));
  const showCurrent = () => setParams({});

  if (publishing && (current.data || nothingPublished)) {
    return (
      <div className="entity-page">
        <h1>{t('privacyPolicy.title')}</h1>
        <PublishPolicyForm
          current={nothingPublished ? null : current.data}
          onPublished={showCurrent}
          onCancel={showCurrent}
        />
      </div>
    );
  }

  return (
    <div className="entity-page">
      <header className="entity-header">
        <h1>{t('privacyPolicy.title')}</h1>
        {canPublish && (
          <button type="button" onClick={() => setParams({ mode: 'new' })}>
            {t('privacyPolicy.newVersion')}
          </button>
        )}
      </header>

      <QueryState
        query={shown}
        unavailableText={t(
          requested === null
            ? 'privacyPolicy.notPublished'
            : 'privacyPolicy.versionNotFound'
        )}
      >
        {policy && (
          <>
            {archived && (
              <p className="message message-warning" role="note">
                {t('privacyPolicy.archived')}{' '}
                <Link to="/privacy-policy">
                  {t('privacyPolicy.seeCurrent')}
                </Link>
              </p>
            )}
            <article className="entity-card policy-text" lang={language}>
              <p className="entity-hint">
                {t('privacyPolicy.versionInfo', {
                  version: policy.version,
                  date: formatDate(policy.publishedAt),
                })}
              </p>
              <PolicyText>{policy.content[language]}</PolicyText>
            </article>
          </>
        )}
      </QueryState>

      <section className="entity-card" aria-labelledby="policy-history">
        <h2 id="policy-history">{t('privacyPolicy.history')}</h2>
        <QueryState
          query={history}
          isEmpty={history.data?.length === 0}
          emptyText={t('privacyPolicy.notPublished')}
        >
          <ul>
            {history.data?.map(({ version, publishedAt }) => (
              <li key={version}>
                <Link
                  to={`/privacy-policy?version=${version}`}
                  aria-current={
                    policy?.version === version ? 'true' : undefined
                  }
                >
                  {t('privacyPolicy.versionInfo', {
                    version,
                    date: formatDate(publishedAt),
                  })}
                </Link>
                {current.data?.version === version &&
                  ` (${t('privacyPolicy.current')})`}
              </li>
            ))}
          </ul>
        </QueryState>
      </section>
    </div>
  );
}
