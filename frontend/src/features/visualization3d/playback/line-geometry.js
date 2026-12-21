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
/** Top of the belt slats in ConveyorBeltModel (belt group 0.13 + half slat). */
export const BELT_TOP_Y = 0.14;
/**
 * Distance along the line between two neighbouring crust spots (more than a
 * crust diameter). Each assembly employee has a fixed spot on the belt, after
 * the platform, so parallel assemblies never overlap (one line, side by side).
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
  const conveyor = byId.get(mapping.line.conveyor);
  const onTop = (element, topY) =>
    coordinate(element, 'y') +
    topY * scaled(element, 'y') +
    CRUST_THICKNESS / 2;

  return Object.freeze({
    release: Object.freeze({
      x: coordinate(dispenser, 'x'),
      y:
        coordinate(dispenser, 'y') +
        DISPENSER_CHUTE_BOTTOM_Y * scaled(dispenser, 'y') -
        CRUST_THICKNESS / 2,
      z: coordinate(dispenser, 'z'),
    }),
    landing: Object.freeze({
      x: coordinate(platform, 'x'),
      y: onTop(platform, PLATFORM_TOP_Y),
      z: coordinate(platform, 'z'),
    }),
    /** Height of a crust lying on the belt. */
    beltY: onTop(conveyor, BELT_TOP_Y),
  });
}

/**
 * Spot of an assembly employee on the belt: one spacing after the platform
 * for the first employee of the configuration, then one more for each next.
 */
export function employeeSpot(anchors, employeeIndex) {
  return Object.freeze({
    x: anchors.landing.x + (employeeIndex + 1) * EMPLOYEE_SPOT_SPACING,
    y: anchors.beltY,
    z: anchors.landing.z,
  });
}
