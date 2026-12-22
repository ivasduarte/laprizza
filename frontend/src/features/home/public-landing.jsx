import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useGetCatalogue } from '../../api/generated/default/default';
import { formatPrice } from '../products/use-product-references.js';
import MenuCard from '../catalogue/menu-card.jsx';
import MenuSkeleton from '../catalogue/menu-skeleton.jsx';
import { useMenuText } from '../../shared/i18n/use-menu-text.js';
import { BasilLeaf, OvenEmblem } from '../../shared/ui/line-art.jsx';
import { productPhoto } from '../catalogue/product-photos.js';
import { QUESTIONS_PER_QUIZ } from '../pizza-quiz/quiz-model.js';
import { restaurantInfo, signatureItems } from './restaurant-info.js';

function SignaturePizzas({ canOrder }) {
  const { t, i18n } = useTranslation();
  const mt = useMenuText();
  const catalogue = useGetCatalogue();
  const items = signatureItems(catalogue.data, {
    hasPhoto: (name) => productPhoto(name) !== null,
  });

  // The landing page stays useful without the API: the section is simply left out.
  if (catalogue.isError || (!catalogue.isPending && items.length === 0))
    return null;

  return (
    <section className="landing-section" aria-labelledby="signature-title">
      <div className="landing-section-head">
        <h2 id="signature-title" className="section-title section-title-art">
          <BasilLeaf className="line-art section-art" />
          {t('landing.signature.title')}
        </h2>
        <Link to="/catalogue">{t('landing.signature.all')}</Link>
      </div>
      {catalogue.isPending ? (
        <MenuSkeleton count={4} />
      ) : (
        <ul className="menu-grid">
          {items.map((item) => (
            <li key={item.id}>
              <MenuCard
                item={item}
                headingLevel={3}
                price={formatPrice(item.price, i18n.language)}
                action={
                  <>
                    {canOrder && (
                      <Link
                        className="button small"
                        to="/order"
                        aria-label={`${t('landing.signature.order')}: ${mt(item.name)}`}
                      >
                        {t('landing.signature.order')}
                      </Link>
                    )}
                    <Link
                      className="button secondary small"
                      to={`/catalogue?id=${encodeURIComponent(item.id)}`}
                      aria-label={`${t('catalogue.view')}: ${mt(item.name)}`}
                    >
                      {t('catalogue.view')}
                    </Link>
                  </>
                }
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Facts the system guarantees (no reviews or ratings: there are none to show yet). */
function TrustBadges() {
  const { t } = useTranslation();
  const badges = [
    {
      id: 'ready',
      icon: '⏱',
      title: t('landing.trust.ready', {
        minutes: restaurantInfo.averagePrepMinutes,
      }),
    },
    {
      id: 'allergens',
      icon: '⚠',
      title: t('landing.trust.allergens'),
      hint: t('landing.trust.allergensHint'),
    },
    {
      id: 'baked',
      icon: '🔥',
      title: t('landing.trust.baked'),
      hint: t('landing.trust.bakedHint'),
    },
  ];
  return (
    <ul className="landing-trust" aria-label={t('landing.trust.label')}>
      {badges.map((badge) => (
        <li key={badge.id} className="landing-trust-badge">
          <span className="landing-trust-icon" aria-hidden="true">
            {badge.icon}
          </span>
          <span>
            <strong>{badge.title}</strong>
            {badge.hint && (
              <span className="landing-trust-hint">{badge.hint}</span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Invitation to the "perfect pizza" quiz, for visitors who cannot decide. */
function QuizPromo() {
  const { t } = useTranslation();
  return (
    <section className="landing-cta" aria-labelledby="landing-quiz-title">
      <div className="landing-cta-text">
        <h2 id="landing-quiz-title">{t('quiz.promo.title')}</h2>
        <p>{t('quiz.promo.text', { count: QUESTIONS_PER_QUIZ })}</p>
      </div>
      <Link className="button" to="/quiz">
        {t('quiz.start')}
      </Link>
    </section>
  );
}

const STEPS = ['step1', 'step2', 'step3'];

/** Logged-out home: house favourites, quiz invitation, trust badges, how ordering works, opening hours and contacts. */
export default function PublicLanding({ canOrder }) {
  const { t } = useTranslation();
  return (
    <>
      <SignaturePizzas canOrder={canOrder} />

      <QuizPromo />

      <TrustBadges />

      <section className="landing-cta" aria-labelledby="landing-cta-title">
        <OvenEmblem className="line-art landing-cta-art" />
        <div className="landing-cta-text">
          <h2 id="landing-cta-title">{t('landing.cta.title')}</h2>
          <p>
            {t('landing.cta.text', {
              minutes: restaurantInfo.averagePrepMinutes,
            })}
          </p>
        </div>
        <ol className="landing-steps" aria-label={t('landing.cta.steps')}>
          {STEPS.map((step, index) => (
            <li key={step} className="landing-step">
              <span className="landing-step-number" aria-hidden="true">
                {index + 1}
              </span>
              <span>
                <strong>{t(`landing.cta.${step}`)}</strong>
                <span className="landing-step-text">
                  {t(`landing.cta.${step}Text`)}
                </span>
              </span>
            </li>
          ))}
        </ol>
        <div className="entity-actions">
          {canOrder && (
            <Link className="button" to="/order">
              {t('landing.cta.build')}
            </Link>
          )}
          <Link className="button secondary" to="/catalogue">
            {t('landing.cta.browse')}
          </Link>
        </div>
      </section>
    </>
  );
}
