/**
 * Public restaurant details shown on the landing page. The API has no endpoint for them yet,
 * so they are configured here, in one place. Placeholder values: replace with the real ones.
 * Days use ISO numbering (1 = Monday ... 7 = Sunday); times are local, 24 h.
 */
export const restaurantInfo = Object.freeze({
  address: Object.freeze({
    street: 'Rua das Fornalhas, 12',
    postalCode: '4000-000',
    city: 'Porto, Portugal',
  }),
  phone: '+351 220 000 000',
  email: 'helpdesk@laprizza.pt',
  openingHours: Object.freeze([
    Object.freeze({ days: [2, 3, 4, 5], open: '12:00', close: '23:00' }),
    Object.freeze({ days: [6, 7], open: '12:00', close: '23:30' }),
  ]),
  /** Days with no entry above are closed (Monday). */
  averagePrepMinutes: 15,
  /**
   * Hero photo of the public home (square, overhead shot, in public/images/). Set it to null
   * to show the illustrated pizza instead.
   */
  heroPhoto: Object.freeze({
    src: '/images/hero-pizza.webp',
    width: 900,
    height: 900,
    altKey: 'landing.hero.photoAlt',
  }),
});

/** One-line address, also used for the map search link. */
export const addressLine = ({ street, postalCode, city }) =>
  `${street}, ${postalCode} ${city}`;

export const mapUrl = (address) =>
  `https://www.openstreetmap.org/search?query=${encodeURIComponent(addressLine(address))}`;

/** "tel:" link value: digits and a leading +, no spaces. */
export const telHref = (phone) => `tel:${phone.replace(/[^\d+]/g, '')}`;

/**
 * Localised name of an ISO weekday (1..7). 2024-01-01 was a Monday, so day d is 2024-01-0d.
 */
export const weekdayName = (day, language, style = 'long') =>
  new Intl.DateTimeFormat(language, { weekday: style, timeZone: 'UTC' }).format(
    new Date(Date.UTC(2024, 0, day))
  );

/** "Tuesday – Friday" for consecutive days, "Saturday, Sunday" style for two, one name for one. */
export function dayRangeLabel(days, language) {
  const sorted = [...days].sort((a, b) => a - b);
  const consecutive = sorted.every(
    (day, i) => i === 0 || day === sorted[i - 1] + 1
  );
  if (sorted.length === 1) return weekdayName(sorted[0], language);
  if (consecutive && sorted.length > 2) {
    return `${weekdayName(sorted[0], language)} – ${weekdayName(sorted.at(-1), language)}`;
  }
  return new Intl.ListFormat(language, { type: 'conjunction' }).format(
    sorted.map((day) => weekdayName(day, language))
  );
}

export const SIGNATURE_COUNT = 4;

/**
 * House favourites shown right below the hero, by product name (the API has no "featured" flag
 * yet). Placeholder choice from the menu: replace with the restaurant's real favourites.
 */
export const SIGNATURE_NAMES = Object.freeze([
  'Pizza da Casa',
  'Pizza Margherita',
  'Pizza Diabo',
  'Pizza Ibérica',
]);

/**
 * Landing signature strip: the house favourites above (in that order), then pizzas with a
 * photo, then the rest, each group by name. `hasPhoto(name)` says whether a product has a photo.
 */
export function signatureItems(
  items,
  {
    count = SIGNATURE_COUNT,
    names = SIGNATURE_NAMES,
    hasPhoto = () => false,
  } = {}
) {
  const rank = (item) => {
    const favourite = names.indexOf(item.name);
    if (favourite >= 0) return favourite;
    return names.length + (hasPhoto(item.name) ? 0 : 1);
  };
  return [...(items ?? [])]
    .filter((item) => item?.id && item?.name)
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
    .slice(0, count);
}

/** ISO weekdays that have no opening hours. */
export const closedDays = (openingHours) => {
  const open = new Set(openingHours.flatMap((slot) => slot.days));
  return [1, 2, 3, 4, 5, 6, 7].filter((day) => !open.has(day));
};
