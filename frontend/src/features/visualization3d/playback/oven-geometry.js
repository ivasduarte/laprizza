import { MathUtils, Object3D, Vector3 } from 'three';
import { CRUST_RADIUS, CRUST_THICKNESS } from './line-geometry.js';

/**
 * Oven anchor points in assembly-line local coordinates (VIS08), from the
 * VIS03 WoodFiredOvenModel: stone base 0.4 high, dome above it, mouth facing
 * the belt (-x) at local (-0.55, 0.43..0.73). ovenAnchors handles ovens placed
 * in the line (null otherwise); kitchenOvenAnchors handles ovens placed
 * elsewhere in the kitchen, whose crusts are put in from above.
 */
export const OVEN_FLOOR_Y = 0.4;
export const OVEN_MOUTH_X = -0.55;
export const OVEN_MOUTH_BOTTOM_Y = 0.43;
/** Height of the slot indicators above the oven base (above the chimney). */
export const SLOT_PANEL_Y = 1.75;
/** Distance between two slot indicators along the line. */
export const SLOT_SPACING = 0.3;

const coordinate = (element, axis) => Number(element?.position?.[axis]) || 0;
const scaled = (element, axis) => Number(element?.scale?.[axis]) || 1;

/**
 * @param oven { elementId, capacity } from buildSceneMapping().ovens.
 * @param lineElements content.elements of the placed assembly line.
 */
export function ovenAnchors(oven, lineElements) {
  const element = lineElements.find((e) => e.id === oven.elementId);
  if (!element) return null;
  const x = coordinate(element, 'x');
  const y = coordinate(element, 'y');
  const z = coordinate(element, 'z');
  const sx = scaled(element, 'x');
  const sy = scaled(element, 'y');
  const panelY = y + SLOT_PANEL_Y * sy;
  const first = x - ((oven.capacity - 1) * SLOT_SPACING) / 2;
  return Object.freeze({
    /** Where a crust stands right in front of the mouth, at mouth height. */
    mouth: Object.freeze({
      x: x + OVEN_MOUTH_X * sx - CRUST_RADIUS,
      y: y + OVEN_MOUTH_BOTTOM_Y * sy + CRUST_THICKNESS / 2,
      z,
    }),
    /** Centre of the oven floor (where the crust ends up, out of sight). */
    inside: Object.freeze({
      x,
      y: y + OVEN_FLOOR_Y * sy + CRUST_THICKNESS / 2,
      z,
    }),
    /** One indicator per slot (1-based slot -> slots[slot - 1]). */
    slots: Object.freeze(
      Array.from({ length: oven.capacity }, (_, i) =>
        Object.freeze({ x: first + i * SLOT_SPACING, y: panelY, z })
      )
    ),
  });
}

/** Height of the slot indicators above an oven placed in the kitchen. */
export const OFF_LINE_SLOT_HEIGHT = 0.6;

/**
 * Converts a point of the kitchen frame into the frame of the placed line
 * (content.assemblyLine: position, rotation in degrees), where the crusts are.
 */
export function kitchenToLine(point, placement) {
  const frame = new Object3D();
  const at = placement?.position ?? {};
  const turn = placement?.rotation ?? {};
  frame.position.set(Number(at.x) || 0, Number(at.y) || 0, Number(at.z) || 0);
  frame.rotation.set(
    MathUtils.degToRad(Number(turn.x) || 0),
    MathUtils.degToRad(Number(turn.y) || 0),
    MathUtils.degToRad(Number(turn.z) || 0)
  );
  frame.updateMatrixWorld(true);
  const local = frame.worldToLocal(new Vector3(point.x, point.y, point.z));
  return { x: local.x, y: local.y, z: local.z };
}

/**
 * Anchors of an oven placed in the kitchen (not in the line), in line-local
 * coordinates: the crust is carried over and put in from the top.
 * @param oven { elementId, capacity }.
 * @param element its kitchen element (content.elements).
 * @param placement content.assemblyLine of the kitchen.
 * @param topY top of the rendered model (kitchen frame), when known; else
 *   the element's position.y + scale.y (unit-size convention).
 */
export function kitchenOvenAnchors(oven, element, placement, topY = null) {
  if (!element) return null;
  const top = topY ?? coordinate(element, 'y') + scaled(element, 'y');
  const centre = kitchenToLine(
    { x: coordinate(element, 'x'), y: top, z: coordinate(element, 'z') },
    placement
  );
  const drop = Object.freeze({ ...centre, y: centre.y + CRUST_THICKNESS / 2 });
  const first = centre.x - ((oven.capacity - 1) * SLOT_SPACING) / 2;
  return Object.freeze({
    offLine: true,
    mouth: drop,
    inside: drop,
    slots: Object.freeze(
      Array.from({ length: oven.capacity }, (_, i) =>
        Object.freeze({
          x: first + i * SLOT_SPACING,
          y: centre.y + OFF_LINE_SLOT_HEIGHT,
          z: centre.z,
        })
      )
    ),
  });
}
