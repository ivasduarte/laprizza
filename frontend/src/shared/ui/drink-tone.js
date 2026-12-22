/** Liquid tone of the drink illustration, chosen from the drink's name. */
const TONES = [
  [/cola/, 'cola'],
  [/laranja|spritz/, 'orange'],
  [/cerveja|sidra|cha |cha$|nectar|guarana/, 'amber'],
  [/sangria|porto|vinho|frutos vermelhos/, 'red'],
];

const normalize = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Tone of the liquid for a drink's name: cola, orange, amber, red or lime (default). */
export function drinkTone(name) {
  const key = normalize(name);
  return TONES.find(([pattern]) => pattern.test(key))?.[1] ?? 'lime';
}
