/**
 * Short description of the active kitchen layout shown above the 3D viewer: dimensions,
 * number of elements and the wall the assembly line stands against.
 *
 * Pure and import-free so it can be unit tested with `node --test`.
 */

/** Below this fraction of the half-size, the line is not against any wall. */
const WALL_THRESHOLD = 0.5;

const positive = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
};

/**
 * Wall closest to a floor position, with the scene's convention: the kitchen floor is
 * centred on the origin, the back wall is at negative z and the left wall at negative x.
 *
 * @returns {'back'|'front'|'left'|'right'|'centre'|null} null when it cannot be determined.
 */
export function wallOfPosition(position, dimensions) {
  const width = positive(dimensions?.width);
  const length = positive(dimensions?.length);
  if (!position || !width || !length) return null;
  const nx = (Number(position.x) || 0) / (width / 2);
  const nz = (Number(position.z) || 0) / (length / 2);
  if (Math.max(Math.abs(nx), Math.abs(nz)) < WALL_THRESHOLD) return 'centre';
  if (Math.abs(nz) >= Math.abs(nx)) return nz < 0 ? 'back' : 'front';
  return nx < 0 ? 'left' : 'right';
}

/**
 * @param {{content?: object}} config - active kitchen configuration.
 * @param {{placement?: object, content?: object}|null} assemblyLine - resolved line, if any.
 * @returns {{dimensions: {width: number, length: number, height: number}|null,
 *   elementCount: number, line: null|{elementCount: number, wall: string|null}}}
 */
export function summarizeLayout(config, assemblyLine = null) {
  const content = config?.content ?? {};
  const width = positive(content.dimensions?.width);
  const length = positive(content.dimensions?.length);
  const height = positive(content.dimensions?.height);
  return {
    dimensions: width && length && height ? { width, length, height } : null,
    elementCount: Array.isArray(content.elements) ? content.elements.length : 0,
    line: assemblyLine
      ? {
          elementCount: Array.isArray(assemblyLine.content?.elements)
            ? assemblyLine.content.elements.length
            : 0,
          wall: wallOfPosition(assemblyLine.placement?.position, content.dimensions),
        }
      : null,
  };
}
