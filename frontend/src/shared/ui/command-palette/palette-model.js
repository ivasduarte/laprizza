/**
 * Command palette (Ctrl+K / Cmd+K): pure functions, no React. A command is
 * { id, label, group, to, hint? }: pages come from the registry, records (products, customers,
 * kitchen layouts) from the lists the user may read.
 */

export const MAX_RESULTS = 12;

/** Ctrl+K on Windows/Linux, Cmd+K on macOS; never with Alt or Shift (other shortcuts). */
export const isPaletteShortcut = (event) =>
  (event.ctrlKey || event.metaKey) &&
  !event.altKey &&
  !event.shiftKey &&
  String(event.key).toLowerCase() === 'k';

/** Lower case without accents, so "pao" finds "Pão" and "CAFE" finds "Café". */
export const normalize = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

/**
 * Score of a command for the query: 0 = no match. Every word of the query must appear in the
 * label or the hint. A label that starts with the query ranks first, then a word start.
 */
export function scoreCommand(command, query) {
  const q = normalize(query);
  if (!q) return 1;
  const label = normalize(command.label);
  const haystack = `${label} ${normalize(command.hint)}`;
  const words = q.split(/\s+/);
  if (!words.every((word) => haystack.includes(word))) return 0;
  if (label.startsWith(q)) return 4;
  if (label.split(/[\s\-–/(),.]+/).some((part) => part.startsWith(words[0])))
    return 3;
  if (label.includes(q)) return 2;
  return 1;
}

/** Matching commands, best first; ties keep their original order (pages before records). */
export function rankCommands(commands, query, limit = MAX_RESULTS) {
  return commands
    .map((command, index) => ({
      command,
      index,
      score: scoreCommand(command, query),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.command);
}

/** Page commands from the visible registry features (Home included). */
export const pageCommands = (features, translate) =>
  features.map((feature) => ({
    id: `page:${feature.id}`,
    group: 'pages',
    label: translate(feature.labelKey),
    to: feature.path,
  }));

/**
 * Record commands: a list of records opened through `${path}?id=<id>` (entity pages) or, with
 * `hash`, through an anchor on the page (kitchen layouts).
 */
export function recordCommands(
  records,
  { group, path, hint, hash = false } = {}
) {
  return (records ?? [])
    .filter((record) => record?.id && record?.name)
    .map((record) => ({
      id: `${group}:${record.id}`,
      group,
      label: record.name,
      hint: typeof hint === 'function' ? hint(record) : hint,
      to: hash
        ? `${path}#${encodeURIComponent(`${group}-${record.id}`)}`
        : `${path}?id=${encodeURIComponent(record.id)}`,
    }));
}

/** Next highlighted index for ArrowUp/ArrowDown/Home/End, wrapping around. */
export function moveActive(index, key, count) {
  if (count === 0) return -1;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  if (key === 'ArrowDown') return (index + 1) % count;
  if (key === 'ArrowUp') return (index - 1 + count) % count;
  return index;
}
