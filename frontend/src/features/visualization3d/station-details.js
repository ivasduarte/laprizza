/**
 * What a station of the 3D kitchen does, read from the active kitchen configuration
 * (BCK13): the operational resources mapped to its 3D element (`elementId`) and the
 * preparation activities those resources can run. Nothing is guessed: an object without a
 * mapped resource has no details.
 *
 * Pure and import-free so it can be unit tested with `node --test`.
 */

const list = (value) => (Array.isArray(value) ? value : []);

/** True when a preparation activity may run on the resource (type, then optional subset). */
export function runsOn(definition, resource) {
  if (definition?.requiredResourceType !== resource?.type) return false;
  const eligible = list(definition.resourceIds);
  return eligible.length === 0 || eligible.includes(resource.id);
}

/**
 * @param {object} content - content of the active kitchen configuration.
 * @param {string[]} elementIds - 3D element ids of the object (one, or every part of a line).
 * @returns {{resources: {id: string, type: string, capacity: number, available: boolean}[],
 *   steps: {id: string, name: string, stage: string}[]}}
 */
export function stationDetails(content, elementIds) {
  const ids = new Set(list(elementIds));
  const resources = list(content?.operationalResources)
    .filter((resource) => resource?.id && ids.has(resource.elementId))
    .map((resource) => ({
      id: resource.id,
      type: resource.type,
      capacity: resource.capacity,
      available: resource.availability !== false,
    }));
  const steps = list(content?.preparationDefinitions)
    .filter(
      (definition) =>
        definition?.id &&
        resources.some((resource) => runsOn(definition, resource))
    )
    .map((definition) => ({
      id: definition.id,
      name: definition.name,
      stage: definition.stage,
    }));
  return { resources, steps };
}

/** Element ids of an assembly line (its parts carry the resources, not the line itself). */
export const lineElementIds = (line) =>
  list(line?.content?.elements)
    .map((element) => element?.id)
    .filter(Boolean);
