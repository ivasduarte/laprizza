/**
 * Photos of menu pizzas, served from public/images/. The API has no image field yet, so a photo
 * is matched to a product by its name. The match ignores case, accents, extra spaces, a leading
 * "[tag]" (such as "[Demo]"), a leading "Pizza" / "Pizza de" and a trailing volume ("25cl",
 * "0,5L"): "Pizza de Atum" and "Atum" are the same key. Products with no photo keep the illustration. To add one: put a 3:2 WebP in
 * public/images/ and a line here.
 */
const PHOTOS = Object.freeze({
  margherita: '/images/margherita.webp',
  funghi: '/images/funghi.webp',
  'funghi simples': '/images/funghi.webp',
  prosciutto: '/images/prosciutto.webp',
  'prosciutto c/ cogumelos': '/images/prosciutto-cogumelos.webp',
  'prosciutto com cogumelos': '/images/prosciutto-cogumelos.webp',
  'prosciutto e funghi': '/images/prosciutto-cogumelos.webp',
  pepperoni: '/images/pepperoni.webp',
  bolonhesa: '/images/bolonhesa.webp',
  atum: '/images/atum.webp',
  chourico: '/images/chourico.webp',
  '4 estacoes': '/images/4-estacoes.webp',
  'quatro estacoes': '/images/4-estacoes.webp',
  vegetariana: '/images/vegetariana.webp',
  casa: '/images/casa.webp',
  'a chef': '/images/chef.webp',
  chef: '/images/chef.webp',
  diabo: '/images/diabo.webp',
  iberica: '/images/iberica.webp',
  mar: '/images/mar.webp',
  maluca: '/images/maluca.webp',
  'calzone (fechada)': '/images/calzone.webp',
  calzone: '/images/calzone.webp',
  'ao gosto': '/images/gosto.webp',
  'pao de alho': '/images/pao-alho.webp',
  'pao de alho e bacon': '/images/pao-alho-bacon.webp',
  'pao de atum e camarao': '/images/pao-atum-camarao.webp',
  'pao c/ chourico e queijo': '/images/pao-chourico-queijo.webp',
  'pao com chourico e queijo': '/images/pao-chourico-queijo.webp',
  // Drinks: the volume at the end of the name is ignored, so 25cl and 0,5L share a photo.
  'agua mineral sem gas': '/images/agua.webp',
  'agua mineral com gas': '/images/agua-gas.webp',
  'agua com gas de limao': '/images/agua-gas-limao.webp',
  'agua com gas de maracuja': '/images/agua-gas-maracuja.webp',
  'agua tonica': '/images/agua-tonica.webp',
  // The can and the 1L bottle of cola share one photo (it shows both).
  'refrigerante de cola lata': '/images/cola.webp',
  'refrigerante de cola': '/images/cola.webp',
  'refrigerante de cola sem acucar lata': '/images/cola-sem-acucar.webp',
  // The orange, lemon-lime, sugar-free cola and iced tea photos show the can and the bottle.
  'refrigerante de cola sem acucar': '/images/cola-sem-acucar.webp',
  'refrigerante de laranja': '/images/laranja.webp',
  'refrigerante de lima-limao': '/images/lima-limao.webp',
  'cha frio': '/images/cha-frio.webp',
  // Draught beer: one photo with the three glasses.
  fino: '/images/cerveja-pressao.webp',
  principe: '/images/cerveja-pressao.webp',
  caneca: '/images/cerveja-pressao.webp',
  // Sangrias: the photos show the glass, the 1L jug and the 2,5L jar.
  'sangria de maracuja copo': '/images/sangria-maracuja.webp',
  'sangria de espumante de morango': '/images/sangria-espumante-morango.webp',
  'sangria de espumante de morango copo':
    '/images/sangria-espumante-morango.webp',
  'refrigerante de laranja lata': '/images/laranja.webp',
  'refrigerante de lima-limao lata': '/images/lima-limao.webp',
  'refrigerante de guarana lata': '/images/guarana.webp',
  'cha frio lata': '/images/cha-frio.webp',
  'nectar de fruta': '/images/nectar-fruta.webp',
  'cerveja lager': '/images/cerveja-lager.webp',
  'cerveja sem alcool': '/images/cerveja-sem-alcool.webp',
  'sidra de maca': '/images/sidra-maca.webp',
  'cerveja de trigo clara': '/images/cerveja-trigo-clara.webp',
  'cerveja de trigo escura': '/images/cerveja-trigo-escura.webp',
  'cerveja artesanal forte': '/images/cerveja-artesanal-forte.webp',
  'sangria de maracuja': '/images/sangria-maracuja.webp',
  'spritz de laranja': '/images/spritz-laranja.webp',
  'vinho do porto tonico': '/images/vinho-porto-tonico.webp',
  // Desserts
  'petit gateau c/ bola de gelado': '/images/petit-gateau.webp',
  'petit gateau com bola de gelado': '/images/petit-gateau.webp',
  'mousse de chocolate': '/images/mousse-chocolate.webp',
  'mousse de oreo': '/images/mousse-oreo.webp',
  'cheesecake de frutos vermelhos': '/images/cheesecake-frutos-vermelhos.webp',
  'cheesecake de maracuja': '/images/cheesecake-maracuja.webp',
  'bolo de bolacha': '/images/bolo-bolacha.webp',
  'natas do ceu': '/images/natas-ceu.webp',
  serradura: '/images/serradura.webp',
});

export const PHOTO_WIDTH = 768;
export const PHOTO_HEIGHT = 512;

export const photoKey = (name) =>
  String(name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    // Leading tags such as "[Demo] " (demo data) are not part of the pizza's name.
    .replace(/^(\s*\[[^\]]*\])+/, '')
    .replace(/\s+/g, ' ')
    .trim()
    // "Pizza Margherita" / "Pizza de Atum" -> "margherita" / "atum".
    .replace(/^pizza (de |da |do )?/, '')
    // "Água Tónica 25cl" / "Água Mineral sem Gás 0,5L" -> no volume.
    .replace(/ \d+([.,]\d+)? ?(ml|cl|l)$/, '');

/** Whether a category name is the drinks one ("Bebidas" / "Drinks" / "Beverages"). */
export const isDrinkCategory = (categoryName) =>
  /^(bebidas?|drinks?|beverages?)$/.test(photoKey(categoryName));

/**
 * Group photos of the pizza component types (all the doughs, sauces, cheeses or toppings in
 * one picture), by the type's name in Portuguese or English.
 */
const TYPE_PHOTOS = Object.freeze({
  massa: '/images/componente-massa.webp',
  'base dough': '/images/componente-massa.webp',
  molho: '/images/componente-molho.webp',
  'base sauce': '/images/componente-molho.webp',
  queijo: '/images/componente-queijo.webp',
  cheese: '/images/componente-queijo.webp',
  'ingredientes extra': '/images/componente-ingredientes.webp',
  ingredientes: '/images/componente-ingredientes.webp',
  topping: '/images/componente-ingredientes.webp',
  toppings: '/images/componente-ingredientes.webp',
});

/** URL of the component type's group photo, or null when it has none. */
export const componentTypePhoto = (name) =>
  Object.hasOwn(TYPE_PHOTOS, photoKey(name))
    ? TYPE_PHOTOS[photoKey(name)]
    : null;

/** URL of the product's photo, or null when it has none. */
export const productPhoto = (name) =>
  Object.hasOwn(PHOTOS, photoKey(name)) ? PHOTOS[photoKey(name)] : null;

/**
 * The card crops a few pixels from the top and bottom of the 3:2 photo. The calzone's tip sits
 * close to the top edge, so the crop is taken mostly from the bottom.
 */
const DRINKS_NEAR_TOP = [
  'cola',
  'cola-sem-acucar',
  'laranja',
  'lima-limao',
  'guarana',
  'cha-frio',
  'nectar-fruta',
  'cerveja-lager',
  'cerveja-sem-alcool',
  'sidra-maca',
  'cerveja-trigo-clara',
  'cerveja-trigo-escura',
  'cerveja-artesanal-forte',
  'sangria-maracuja',
  'spritz-laranja',
  'vinho-porto-tonico',
  'cerveja-pressao',
  'sangria-espumante-morango',
];
const POSITIONS = Object.freeze({
  '/images/calzone.webp': 'center 75%',
  // Bottle caps, straws and beer foam touch the top edge of these drink photos, and the
  // bottles stand a little above the bottom one: most of the crop comes from the bottom.
  ...Object.fromEntries(
    DRINKS_NEAR_TOP.map((name) => [`/images/${name}.webp`, 'center 25%'])
  ),
});

/** CSS object-position of a photo (null = centred). */
export const photoPosition = (src) =>
  Object.hasOwn(POSITIONS, src) ? POSITIONS[src] : null;
