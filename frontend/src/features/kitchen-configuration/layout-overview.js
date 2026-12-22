/**
 * Human-readable summary of a kitchen or assembly line layout (its JSON `content`), shown
 * instead of the raw JSON: size, walls, objects by type, operational resources and
 * preparation steps. Only what is in the content is counted.
 *
 * Pure and import-free so it can be unit tested with `node --test`.
 */

const list = (value) => (Array.isArray(value) ? value : []);

const positive = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
};

/** Objects grouped by type, most frequent first (ties by type name). */
export function countByType(elements) {
  const counts = new Map();
  for (const element of list(elements)) {
    const type = element?.type;
    if (type) counts.set(type, (counts.get(type) ?? 0) + 1);
  }
  return [...counts]
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));
}

/**
 * @param {object} content - `content` of a kitchen or assembly line configuration.
 * @returns {{dimensions: {width: number, length: number, height: number}|null,
 *   walls: number, elements: number, byType: {type: string, count: number}[],
 *   hasAssemblyLine: boolean, resources: {total: number, unavailable: number},
 *   steps: number}}
 */
export function layoutOverview(content) {
  const width = positive(content?.dimensions?.width);
  const length = positive(content?.dimensions?.length);
  const height = positive(content?.dimensions?.height);
  const resources = list(content?.operationalResources);
  return {
    dimensions: width && length && height ? { width, length, height } : null,
    walls: list(content?.walls).length,
    elements: list(content?.elements).length,
    byType: countByType(content?.elements),
    hasAssemblyLine: Boolean(content?.assemblyLine?.configurationId),
    resources: {
      total: resources.length,
      unavailable: resources.filter(
        (resource) => resource?.availability === false
      ).length,
    },
    steps: list(content?.preparationDefinitions).length,
  };
}

/** File name of the JSON export: the layout name in lower case, safe characters only. */
export function exportFileName(name, fallback = 'layout') {
  const slug = String(name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || fallback}.json`;
}
