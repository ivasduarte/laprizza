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

/** URL of the product's photo, or null when it has none. */
export const productPhoto = (name) =>
  Object.hasOwn(PHOTOS, photoKey(name)) ? PHOTOS[photoKey(name)] : null;

/**
 * The card crops a few pixels from the top and bottom of the 3:2 photo. The calzone's tip sits
 * close to the top edge, so the crop is taken mostly from the bottom.
 */
const POSITIONS = Object.freeze({ '/images/calzone.webp': 'center 75%' });

/** CSS object-position of a photo (null = centred). */
export const photoPosition = (src) =>
  Object.hasOwn(POSITIONS, src) ? POSITIONS[src] : null;
