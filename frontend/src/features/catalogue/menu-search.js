import { menuTextVariants } from '../../shared/i18n/menu-content.js';

/**
 * Catalogue search in a language the API does not store (English): the API searches the
 * Portuguese name and description, so the term is matched here against every known version of
 * them. Case and accents are ignored ("agua" finds "Água", "garlic" finds "Pão de Alho").
 */
const fold = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function matchesMenuSearch(item, term) {
  const wanted = fold(term).trim();
  if (!wanted) return true;
  return [item?.name, item?.description]
    .filter(Boolean)
    .flatMap(menuTextVariants)
    .some((text) => fold(text).includes(wanted));
}

/** Whether the language needs the search above (the API data is in Portuguese only). */
export const searchesLocally = (language) =>
  !String(language ?? '')
    .toLowerCase()
    .startsWith('pt');
