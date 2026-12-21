import { ARM_ROLES } from './scene-mapping.js';
import { CRUST_DIAMETER } from './line-geometry.js';
import { timeAtX } from './belt-schedule.js';

/**
 * When the robotic arms deposit the ingredients of a crust (VIS08). Each
 * sauce, cheese or topping BOM entry is deposited once by an arm of its role
 * group, in role order along the line, at the instant the crust passes under
 * that arm on its way along the belt. Entries of one role take turns between
 * the arms of the group that the crust reaches.
 */

/** Shortest and longest arm dip (simulated seconds). */
export const MIN_DIP = 0.3;
export const MAX_DIP = 1.5;

/**
 * @param schedule belt schedule of the crust (beltSchedule).
 * @param pizza registry pizza (components with role).
 * @param arms Map role -> arm ids (buildSceneMapping().arms).
 * @param armX Map arm id -> x along the line.
 * @param anchors lineAnchors(...).
 * @returns [{ componentId, role, armId, at, dip }] in deposition order.
 */
export function depositionSchedule(schedule, pizza, arms, armX, anchors) {
  const span = schedule.conveyEnd - schedule.conveyStart;
  const distance = schedule.targetX - anchors.entryX;
  // A dip lasts about a third of the time the crust spends under the arm.
  const underArm = distance > 0 ? (CRUST_DIAMETER / distance) * span : span;
  const dip = Math.min(MAX_DIP, Math.max(MIN_DIP, underArm / 3));
  const turns = new Map();

  return ARM_ROLES.flatMap((role) => {
    const group = arms.get(role) ?? [];
    // Arms the crust passes under; a queued crust may stop before the last ones.
    const reachable = group.filter(
      (id) => armX.get(id) <= schedule.targetX + 1e-9
    );
    return (pizza?.components ?? [])
      .filter((component) => component.role === role)
      .map((component) => {
        const turn = turns.get(role) ?? 0;
        turns.set(role, turn + 1);
        if (reachable.length) {
          const armId = reachable[turn % reachable.length];
          return {
            componentId: component.id,
            role,
            armId,
            at: timeAtX(schedule, anchors, armX.get(armId)),
            dip,
          };
        }
        // None reached: the nearest arm of the role reaches out as the crust stops.
        const armId = group[0];
        return {
          componentId: component.id,
          role,
          armId,
          at: schedule.conveyEnd - dip / 2,
          dip,
        };
      });
  }).filter((step) => step.armId !== undefined);
}
