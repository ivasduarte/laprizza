/** Allergen tag icons (pure, unit tested). */

/** EU allergen → icon, matched on the Portuguese or English name (accents ignored). */
const ALLERGEN_ICONS = [
  [/glut|cerea/, '🌾'],
  [/crust/, '🦐'],
  [/molus|mollus/, '🦑'],
  [/ovo|egg/, '🥚'],
  [/peix|fish/, '🐟'],
  [/amendo|peanut/, '🥜'],
  [/casca rija|nut/, '🌰'],
  [/soja|soy/, '🫘'],
  [/leite|milk/, '🥛'],
  [/aipo|celery/, '🥬'],
  [/mostarda|mustard/, '🟡'],
  [/sesam/, '⚪'],
  [/sulf|sulph/, '🍷'],
  [/tremoc|lupin/, '🫛'],
];

const normalise = (text) =>
  (text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Icon of an allergen tag; the generic warning sign when the allergen is not one of the 14. */
export function allergenIcon(name) {
  const key = normalise(name);
  const match = ALLERGEN_ICONS.find(([pattern]) => pattern.test(key));
  return match ? match[1] : '⚠';
}
