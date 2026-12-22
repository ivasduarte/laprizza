import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useGetCatalogue } from '../../api/generated/default/default';
import { formatPrice } from '../products/use-product-references.js';
import MenuCard from '../catalogue/menu-card.jsx';
import { useMenuText } from '../../shared/i18n/use-menu-text.js';
import { BasilLeaf, OvenEmblem } from '../../shared/ui/line-art.jsx';
import {
  addressLine,
  closedDays,
  dayRangeLabel,
  mapUrl,
  restaurantInfo,
  signatureItems,
  telHref,
} from './restaurant-info.js';

function SignaturePizzas({ canOrder }) {
  const { t, i18n } = useTranslation();
  const mt = useMenuText();
  const catalogue = useGetCatalogue();
  const items = signatureItems(catalogue.data);

  // The landing page stays useful without the API: the section is simply left out.
  if (catalogue.isPending || catalogue.isError || items.length === 0)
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
    </section>
  );
}

function VisitUs() {
  const { t, i18n } = useTranslation();
  const { address, phone, email, openingHours } = restaurantInfo;
  const closed = closedDays(openingHours);

  return (
    <section
      className="landing-section landing-visit"
      aria-labelledby="visit-title"
    >
      <h2 id="visit-title" className="section-title">
        {t('landing.visit.title')}
      </h2>
      <div className="landing-visit-grid">
        <div className="landing-panel">
          <h3>{t('landing.visit.hours')}</h3>
          <dl className="landing-hours">
            {openingHours.map((slot) => (
              <div key={slot.days.join()}>
                <dt>{dayRangeLabel(slot.days, i18n.language)}</dt>
                <dd>
                  <time>{slot.open}</time> – <time>{slot.close}</time>
                </dd>
              </div>
            ))}
            {closed.length > 0 && (
              <div>
                <dt>{dayRangeLabel(closed, i18n.language)}</dt>
                <dd>{t('landing.visit.closed')}</dd>
              </div>
            )}
          </dl>
        </div>
        <div className="landing-panel">
          <h3>{t('landing.visit.find')}</h3>
          <address className="landing-address">
            <span>{address.street}</span>
            <span>
              {address.postalCode} {address.city}
            </span>
            <a href={mapUrl(address)} target="_blank" rel="noopener noreferrer">
              {t('landing.visit.map')}
              <span className="visually-hidden">
                {' '}
                ({addressLine(address)}, {t('landing.visit.newTab')})
              </span>
            </a>
          </address>
        </div>
        <div className="landing-panel">
          <h3>{t('landing.visit.contact')}</h3>
          <ul className="landing-contacts">
            <li>
              <span className="entity-hint">{t('landing.visit.phone')}</span>
              <a href={telHref(phone)}>{phone}</a>
            </li>
            <li>
              <span className="entity-hint">{t('landing.visit.email')}</span>
              <a href={`mailto:${email}`}>{email}</a>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}

/** Logged-out home: signature pizzas, how to start an order, opening hours and contacts. */
export default function PublicLanding({ canOrder }) {
  const { t } = useTranslation();
  return (
    <>
      <SignaturePizzas canOrder={canOrder} />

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

      <VisitUs />
    </>
  );
}
