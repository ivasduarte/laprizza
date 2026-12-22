/**
 * Content of the "perfect pizza" quiz. Texts live in shared/i18n/quiz-messages.js, under the
 * same ids: quiz.questions.<question>.{text,<option>} and quiz.results.<pizza>.{title,text}.
 *
 * Traits (what an answer says about the person, and what a pizza is like):
 * classic, meaty, fresh, sea, spicy, cozy, wild (unexpected), fancy.
 */

/** Each option gives points to one or two traits. */
export const QUESTIONS = Object.freeze([
  {
    id: 'saturday',
    options: [
      { id: 'sofa', emoji: '🛋️', traits: { cozy: 2 } },
      { id: 'party', emoji: '🎉', traits: { wild: 2, spicy: 1 } },
      { id: 'hike', emoji: '🥾', traits: { fresh: 2 } },
      { id: 'dinner', emoji: '🍷', traits: { fancy: 2 } },
    ],
  },
  {
    id: 'holiday',
    options: [
      { id: 'beach', emoji: '🏖️', traits: { sea: 2 } },
      { id: 'cabin', emoji: '🏔️', traits: { cozy: 2 } },
      { id: 'oldTown', emoji: '🏛️', traits: { classic: 2 } },
      { id: 'roadTrip', emoji: '🚐', traits: { wild: 2 } },
    ],
  },
  {
    id: 'superpower',
    options: [
      { id: 'fire', emoji: '🔥', traits: { spicy: 2 } },
      { id: 'underwater', emoji: '🌊', traits: { sea: 2 } },
      { id: 'strength', emoji: '💪', traits: { meaty: 2 } },
      { id: 'plants', emoji: '🌱', traits: { fresh: 2 } },
    ],
  },
  {
    id: 'movie',
    options: [
      { id: 'action', emoji: '💥', traits: { spicy: 1, meaty: 1 } },
      { id: 'romcom', emoji: '💕', traits: { cozy: 1, classic: 1 } },
      { id: 'mystery', emoji: '🕵️', traits: { wild: 1, fancy: 1 } },
      { id: 'nature', emoji: '🐋', traits: { fresh: 1, sea: 1 } },
    ],
  },
  {
    id: 'pet',
    options: [
      { id: 'cat', emoji: '🐈', traits: { fancy: 2 } },
      { id: 'dog', emoji: '🐕', traits: { classic: 1, meaty: 1 } },
      { id: 'octopus', emoji: '🐙', traits: { sea: 1, wild: 1 } },
      { id: 'dragon', emoji: '🐉', traits: { spicy: 2 } },
    ],
  },
  {
    id: 'groupChat',
    options: [
      { id: 'memes', emoji: '🤡', traits: { wild: 2 } },
      { id: 'planner', emoji: '📅', traits: { classic: 2 } },
      { id: 'silent', emoji: '👀', traits: { cozy: 2 } },
      { id: 'drama', emoji: '🍿', traits: { spicy: 2 } },
    ],
  },
  {
    id: 'gift',
    options: [
      { id: 'socks', emoji: '🧦', traits: { cozy: 2 } },
      { id: 'plant', emoji: '🪴', traits: { fresh: 2 } },
      { id: 'perfume', emoji: '✨', traits: { fancy: 2 } },
      { id: 'surprise', emoji: '🎁', traits: { wild: 2 } },
    ],
  },
  {
    id: 'soundtrack',
    options: [
      { id: 'rock', emoji: '🎸', traits: { classic: 1, meaty: 1 } },
      { id: 'dance', emoji: '💃', traits: { spicy: 2 } },
      { id: 'jazz', emoji: '🎷', traits: { fancy: 2 } },
      { id: 'rain', emoji: '🌧️', traits: { cozy: 2 } },
    ],
  },
  {
    id: 'shoes',
    options: [
      { id: 'sneakers', emoji: '👟', traits: { classic: 2 } },
      { id: 'boots', emoji: '🤠', traits: { meaty: 2 } },
      { id: 'flipFlops', emoji: '🩴', traits: { sea: 2 } },
      { id: 'formal', emoji: '👞', traits: { fancy: 2 } },
    ],
  },
  {
    id: 'party',
    options: [
      { id: 'early', emoji: '⏰', traits: { classic: 2 } },
      { id: 'food', emoji: '🍗', traits: { meaty: 2 } },
      { id: 'late', emoji: '🦩', traits: { wild: 2 } },
      { id: 'garden', emoji: '🌿', traits: { fresh: 2 } },
    ],
  },
  {
    id: 'fridge',
    options: [
      { id: 'sauces', emoji: '🌶️', traits: { spicy: 2 } },
      { id: 'vegetables', emoji: '🥦', traits: { fresh: 2 } },
      { id: 'leftovers', emoji: '🍲', traits: { cozy: 1, meaty: 1 } },
      { id: 'cheese', emoji: '🧀', traits: { fancy: 1, classic: 1 } },
    ],
  },
  {
    id: 'island',
    options: [
      { id: 'grill', emoji: '🍖', traits: { meaty: 2 } },
      { id: 'fishingRod', emoji: '🎣', traits: { sea: 2 } },
      { id: 'book', emoji: '📖', traits: { classic: 1, cozy: 1 } },
      { id: 'parrot', emoji: '🦜', traits: { wild: 2 } },
    ],
  },
  {
    id: 'season',
    options: [
      { id: 'summer', emoji: '☀️', traits: { sea: 1, spicy: 1 } },
      { id: 'autumn', emoji: '🍂', traits: { classic: 1, cozy: 1 } },
      { id: 'winter', emoji: '⛄', traits: { meaty: 1, cozy: 1 } },
      { id: 'spring', emoji: '🌸', traits: { fresh: 1, fancy: 1 } },
    ],
  },
  {
    id: 'emoji',
    options: [
      { id: 'laugh', emoji: '😂', traits: { classic: 2 } },
      { id: 'fire', emoji: '🔥', traits: { spicy: 2 } },
      { id: 'love', emoji: '🥰', traits: { cozy: 2 } },
      { id: 'upsideDown', emoji: '🙃', traits: { wild: 2 } },
    ],
  },
]);

/**
 * Traits of the menu pizzas. The API has no such attribute, so a pizza is matched to its profile
 * by name, with the same key as the photos (photoKey in catalogue/product-photos.js). A pizza
 * with no profile is never suggested: "Pizza ao Gosto" is left out on purpose, because its
 * toppings are chosen by the customer. To add one: a line here and its result text.
 */
export const PIZZA_PROFILES = Object.freeze([
  { id: 'margherita', names: ['margherita'], traits: { classic: 3, fresh: 1 } },
  {
    id: 'funghi',
    names: ['funghi', 'funghi simples'],
    traits: { fresh: 2, cozy: 2 },
  },
  { id: 'prosciutto', names: ['prosciutto'], traits: { classic: 2, cozy: 2 } },
  {
    id: 'prosciuttoFunghi',
    names: [
      'prosciutto c/ cogumelos',
      'prosciutto com cogumelos',
      'prosciutto e funghi',
    ],
    traits: { classic: 1, cozy: 1, fresh: 1, meaty: 1 },
  },
  { id: 'pepperoni', names: ['pepperoni'], traits: { classic: 2, spicy: 2 } },
  { id: 'bolognese', names: ['bolonhesa'], traits: { cozy: 2, meaty: 2 } },
  { id: 'tuna', names: ['atum'], traits: { sea: 2, classic: 2 } },
  { id: 'chourico', names: ['chourico'], traits: { meaty: 2, spicy: 2 } },
  {
    id: 'fourSeasons',
    names: ['4 estacoes', 'quatro estacoes'],
    traits: { fresh: 2, meaty: 1, wild: 1 },
  },
  { id: 'vegetarian', names: ['vegetariana'], traits: { fresh: 3 } },
  { id: 'house', names: ['casa'], traits: { meaty: 3, classic: 1 } },
  { id: 'chef', names: ['a chef', 'chef'], traits: { fancy: 2, meaty: 2 } },
  { id: 'devil', names: ['diabo'], traits: { spicy: 3, wild: 1 } },
  { id: 'iberian', names: ['iberica'], traits: { fancy: 3, fresh: 1 } },
  { id: 'sea', names: ['mar'], traits: { sea: 3, wild: 1 } },
  { id: 'crazy', names: ['maluca'], traits: { wild: 2, cozy: 2 } },
  {
    id: 'calzone',
    names: ['calzone (fechada)', 'calzone'],
    traits: { wild: 2, fancy: 1, meaty: 1 },
  },
]);
