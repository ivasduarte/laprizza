/**
 * A product is spicy when its description says so ("picante", "spicy"). The API has no spicy
 * attribute yet, so the description is the source; case and accents are ignored.
 */
const SPICY = /\b(picante|picantes|spicy|hot sauce)\b/;

export const isSpicy = (description) =>
  SPICY.test(
    String(description ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
  );
