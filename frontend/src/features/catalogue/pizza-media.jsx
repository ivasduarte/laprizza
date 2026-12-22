import DrinkIllustration from '../../shared/ui/drink-illustration.jsx';
import PizzaIllustration from '../../shared/ui/pizza-illustration.jsx';
import {
  PHOTO_HEIGHT,
  PHOTO_WIDTH,
  isDrinkCategory,
  photoPosition,
  productPhoto,
} from './product-photos.js';

/**
 * Image of a menu card: the product's photo when there is one, otherwise an illustration (a
 * glass for drinks, a pizza for the rest). The card's heading already names the product, so
 * the image is decorative (empty alt).
 */
export default function PizzaMedia({ name, seed, category }) {
  const photo = productPhoto(name);
  if (!photo && isDrinkCategory(category))
    return <DrinkIllustration name={name} />;
  if (!photo) return <PizzaIllustration seed={seed ?? name} />;
  const position = photoPosition(photo);
  return (
    <img
      className="menu-card-photo"
      src={photo}
      style={position ? { objectPosition: position } : undefined}
      width={PHOTO_WIDTH}
      height={PHOTO_HEIGHT}
      alt=""
      loading="lazy"
      decoding="async"
    />
  );
}
