import { useTranslation } from 'react-i18next';
import PizzaIllustration from '../../shared/ui/pizza-illustration.jsx';
import { BasilLeaf, FlourDust, OvenEmblem } from '../../shared/ui/line-art.jsx';
import { restaurantInfo } from './restaurant-info.js';

/**
 * Food-forward hero art of the public home: the hero photo when one is configured
 * (restaurantInfo.heroPhoto), otherwise the illustrated pizza; framed by basil, flour dust and
 * the wood-fired oven emblem. Only the photo carries a text alternative; the rest is decoration.
 */
export default function HeroVisual() {
  const { t } = useTranslation();
  const photo = restaurantInfo.heroPhoto;

  return (
    <div className="hero-visual">
      <FlourDust className="line-art hero-flour" />
      <BasilLeaf className="line-art hero-basil hero-basil-a" />
      <BasilLeaf className="line-art hero-basil hero-basil-b" />
      <div className="hero-plate">
        {photo ? (
          <img
            className="hero-photo"
            src={photo.src}
            width={photo.width}
            height={photo.height}
            alt={t(photo.altKey)}
            decoding="async"
            fetchPriority="high"
          />
        ) : (
          <PizzaIllustration
            seed="laprizza-hero"
            className="pizza-art hero-pizza"
          />
        )}
      </div>
      <p className="hero-badge">
        <OvenEmblem className="line-art hero-oven" />
        <span>{t('landing.hero.badge')}</span>
      </p>
    </div>
  );
}
