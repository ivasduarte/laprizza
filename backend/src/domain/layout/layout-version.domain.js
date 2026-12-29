import { isDeepStrictEqual } from 'node:util';

/** Parts of a kitchen configuration that place something in the 3D scene. */
export const KITCHEN_LAYOUT_FIELDS = Object.freeze([
  'dimensions',
  'walls',
  'floor',
  'elements',
  'assemblyLine',
]);

/** Parts of an assembly line configuration that place something in the 3D scene. */
export const ASSEMBLY_LINE_LAYOUT_FIELDS = Object.freeze(['dimensions', 'elements']);

/** Version of the layout of a stored content; one saved before the versions existed is the first. */
export const layoutVersionOf = (content) => content?.layoutVersion ?? 1;

const layoutOf = (content, fields) =>
  Object.fromEntries(
    fields.filter((field) => content[field] !== undefined).map((field) => [field, content[field]]),
  );

/**
 * Immutable versions of the layout of a configuration (WEB10): `layoutVersion` grows when one of
 * the fields changes, and `layoutHistory` keeps the layout of every version, so a plan can be
 * shown in the layout it was made with. Both always come from the stored content, never from the
 * request.
 *
 * @param {object} next - The content to save.
 * @param {object|null} previous - The stored content; null when the configuration is new.
 * @param {readonly string[]} fields - The parts that are the layout.
 * @param {Date} [now]
 * @returns {object} The content with its layoutVersion and layoutHistory.
 */
export function withLayoutVersion(next, previous, fields, now = new Date()) {
  const layout = layoutOf(next, fields);
  const entry = (version, content) => ({
    version,
    recordedAt: now.toISOString(),
    ...structuredClone(content),
  });
  if (!previous) return { ...next, layoutVersion: 1, layoutHistory: [entry(1, layout)] };

  const previousLayout = layoutOf(previous, fields);
  const version = layoutVersionOf(previous);
  const history = previous.layoutHistory ?? [entry(version, previousLayout)];
  if (isDeepStrictEqual(previousLayout, layout)) {
    return { ...next, layoutVersion: version, layoutHistory: history };
  }
  return {
    ...next,
    layoutVersion: version + 1,
    layoutHistory: [...history, entry(version + 1, layout)],
  };
}
