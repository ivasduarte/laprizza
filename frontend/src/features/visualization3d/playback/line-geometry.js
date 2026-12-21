/**
 * Anchor points of the pizza path in assembly-line local coordinates (VIS08),
 * derived from the line JSON and the VIS03 model dimensions. The line runs
 * along +x (dispenser and platform on the left, oven on the right); elements
 * are placed by position and scale.
 */

/** Crust disc (matches the crusts stacked in CrustDispenserModel). */
export const CRUST_RADIUS = 0.35;
export const CRUST_DIAMETER = 2 * CRUST_RADIUS;
export const CRUST_THICKNESS = 0.025;
/** Bottom of the dispenser chute, in the dispenser model (shelf 1.5 - 0.225). */
export const DISPENSER_CHUTE_BOTTOM_Y = 1.275;
/** Top of the receiving platform model. */
export const PLATFORM_TOP_Y = 0.08;
/** Top of the belt slats in ConveyorBeltModel (belt group 0.13 + half slat). */
export const BELT_TOP_Y = 0.14;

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
  const beltHalf = scaled(conveyor, 'x') / 2;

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
    /** Height of a crust lying on the belt and its z (belt centre line). */
    beltY: onTop(conveyor, BELT_TOP_Y),
    beltZ: coordinate(conveyor, 'z'),
    /** First and last crust centres fully on the belt. */
    entryX: coordinate(conveyor, 'x') - beltHalf + CRUST_RADIUS,
    endX: coordinate(conveyor, 'x') + beltHalf - CRUST_RADIUS,
  });
}
