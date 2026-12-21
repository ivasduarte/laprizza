/**
 * Anchor points of the pizza path in assembly-line local coordinates (VIS08),
 * derived from the line JSON and the VIS03 model dimensions. Elements are
 * placed by position and scale; their y rotation does not move these points.
 */

/** Crust disc (matches the crusts stacked in CrustDispenserModel). */
export const CRUST_RADIUS = 0.35;
export const CRUST_THICKNESS = 0.025;
/** Bottom of the dispenser chute, in the dispenser model (shelf 1.5 - 0.225). */
export const DISPENSER_CHUTE_BOTTOM_Y = 1.275;
/** Top of the receiving platform model. */
export const PLATFORM_TOP_Y = 0.08;
/**
 * Distance along the line between the drop spots of two assembly employees.
 * Each employee has a fixed spot (one line, pizzas side by side), so parallel
 * assemblies never overlap.
 */
export const EMPLOYEE_SPOT_SPACING = 0.8;

const coordinate = (element, axis) => Number(element?.position?.[axis]) || 0;
const scaled = (element, axis) => Number(element?.scale?.[axis]) || 1;

/**
 * @param lineElements content.elements of the placed assembly line.
 * @param mapping.line element ids from buildSceneMapping.
 */
export function lineAnchors(lineElements, mapping) {
  const byId = new Map(lineElements.map((element) => [element.id, element]));
  const dispenser = byId.get(mapping.line.dispenser);
  const platform = byId.get(mapping.line.platform);

  const landingY =
    coordinate(platform, 'y') +
    PLATFORM_TOP_Y * scaled(platform, 'y') +
    CRUST_THICKNESS / 2;
  const releaseY =
    coordinate(dispenser, 'y') +
    DISPENSER_CHUTE_BOTTOM_Y * scaled(dispenser, 'y') -
    CRUST_THICKNESS / 2;

  return Object.freeze({
    release: Object.freeze({
      x: coordinate(dispenser, 'x'),
      y: releaseY,
      z: coordinate(dispenser, 'z'),
    }),
    landing: Object.freeze({
      x: coordinate(platform, 'x'),
      y: landingY,
      z: coordinate(platform, 'z'),
    }),
  });
}

/**
 * Drop spot of an assembly employee: the platform for the first employee of
 * the configuration, then one spacing further along the line for each next one.
 */
export function employeeSpot(anchors, employeeIndex) {
  return Object.freeze({
    ...anchors.landing,
    x: anchors.landing.x + employeeIndex * EMPLOYEE_SPOT_SPACING,
  });
}
