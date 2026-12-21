import { CRUST_DIAMETER } from './line-geometry.js';

/**
 * Where each crust is during its planned assembly (VIS08): the assembly line
 * works as one queue. A crust falls from the dispenser onto the platform,
 * slides onto the belt entry and is conveyed along the belt until its
 * planned assembly ends; it leaves the belt when its cooking starts.
 *
 * Crusts wait on the platform (still inside their assembly) while it is busy
 * or while the belt entry is not clear, so they never overlap there. On the
 * belt, a crust goes as far as it can (at most the end of the belt) while
 * staying one diameter behind every earlier crust for as long as both are on
 * the belt (see queueTarget). When a crust could not wait for the entry, a
 * faster crust that catches up passes over (see overtakeLift).
 *
 * Everything is a pure function of the plan: the same schedule is computed at
 * any playback speed and after any replanning.
 */

/** Share of the assembly used to fall onto the platform. */
export const FALL_FRACTION = 0.05;
/** Share of the assembly used to slide from the platform onto the belt. */
export const SLIDE_FRACTION = 0.05;
/** The belt part never gets less than this share of the assembly. */
export const MIN_CONVEY_FRACTION = 0.5;
/** Height (m) a crust rises to pass over another on the belt. */
export const OVERTAKE_HEIGHT = 0.12;
/** Overlap (m) over which the passing crust rises to its full height. */
export const OVERTAKE_RAMP = 0.1;

/**
 * @param activities plan activities.
 * @param dispatchSequence AI dispatch sequence (breaks start-time ties).
 * @param anchors lineAnchors(...) (entryX, endX).
 * @returns {Map<string, object>} per pizza: fallStart, fallEnd, slideStart,
 *   slideEnd, conveyStart, conveyEnd, leaveAt (simulated seconds), targetX
 *   (where it stops on the belt) and entryOrder.
 */
export function beltSchedule(activities, dispatchSequence, anchors) {
  const done = [];
  const rank = new Map(dispatchSequence.map((id, index) => [id, index]));
  const ordered = [...activities].sort(
    (a, b) =>
      a.assembly.startOffset - b.assembly.startOffset ||
      (rank.get(a.pizzaId) ?? 0) - (rank.get(b.pizzaId) ?? 0)
  );

  const schedules = new Map();
  let platformFreeAt = -Infinity;
  let ahead = null;

  ordered.forEach((activity, entryOrder) => {
    const { startOffset, endOffset, duration } = activity.assembly;
    const fall = duration * FALL_FRACTION;
    const slide = duration * SLIDE_FRACTION;
    const minConvey = duration * MIN_CONVEY_FRACTION;

    // Queue: wait for the platform, then for the belt entry to be clear.
    let fallStart = Math.max(startOffset, platformFreeAt);
    let slideStart = Math.max(
      fallStart + fall,
      ahead
        ? timeAtX(ahead, anchors, anchors.entryX + CRUST_DIAMETER)
        : -Infinity
    );
    if (endOffset - (slideStart + slide) < minConvey) {
      // Waiting would not leave enough belt time: go at once (it may pass over).
      fallStart = startOffset;
      slideStart = fallStart + fall;
    }
    const targetX = queueTarget(done, anchors, slideStart + slide, endOffset);
    const schedule = Object.freeze({
      pizzaId: activity.pizzaId,
      entryOrder,
      fallStart,
      fallEnd: fallStart + fall,
      slideStart,
      slideEnd: slideStart + slide,
      conveyStart: slideStart + slide,
      conveyEnd: endOffset,
      targetX,
      leaveAt: activity.cooking?.startOffset ?? endOffset,
    });
    done.push(schedule);
    schedules.set(activity.pizzaId, schedule);
    platformFreeAt = Math.max(platformFreeAt, schedule.slideEnd);
    ahead = schedule;
  });
  return schedules;
}

/**
 * Farthest point a crust conveyed linearly from the belt entry (at `start`)
 * to it (at `end`) can reach while staying one diameter behind each earlier
 * crust for as long as both are on the belt. Both motions are linear between
 * their breakpoints, so the gap only needs checking at those instants.
 */
export function queueTarget(earlier, anchors, start, end) {
  let target = anchors.endX;
  const span = end - start;
  for (const ahead of earlier) {
    const breakpoints = [
      ahead.conveyStart,
      ahead.conveyEnd,
      ahead.leaveAt,
      end,
    ];
    for (const t of breakpoints) {
      if (t <= start || t > end || t > ahead.leaveAt) continue;
      const allowed = beltX(ahead, anchors, t) - CRUST_DIAMETER;
      // x(t) = entry + (t - start) / span * (target - entry) <= allowed
      target = Math.min(
        target,
        anchors.entryX + ((allowed - anchors.entryX) * span) / (t - start)
      );
    }
  }
  return Math.max(anchors.entryX, target);
}

/** Instant a crust's centre reaches `x` on the belt (linear conveying). */
export function timeAtX(schedule, anchors, x) {
  const length = schedule.targetX - anchors.entryX;
  if (length <= 0) return schedule.conveyEnd;
  const share = (x - anchors.entryX) / length;
  const clamped = Math.min(1, Math.max(0, share));
  return (
    schedule.conveyStart + clamped * (schedule.conveyEnd - schedule.conveyStart)
  );
}

/** x of a crust on the belt at `simTime` (entry before, its target after). */
export function beltX(schedule, anchors, simTime) {
  const span = schedule.conveyEnd - schedule.conveyStart;
  const share = span > 0 ? (simTime - schedule.conveyStart) / span : 1;
  const clamped = Math.min(1, Math.max(0, share));
  return anchors.entryX + clamped * (schedule.targetX - anchors.entryX);
}

/**
 * Extra height of each crust passing over another on the belt: when two
 * crusts on the belt are closer than a diameter, the one that entered later
 * rises, reaching its full height within the first OVERTAKE_RAMP of overlap.
 * @param onBelt [{ pizzaId, x, entryOrder }]
 * @returns {Map<string, number>} lift per pizza id (absent = 0).
 */
export function overtakeLift(onBelt) {
  const lift = new Map();
  for (const crust of onBelt) {
    for (const other of onBelt) {
      if (other.entryOrder >= crust.entryOrder) continue;
      const gap = Math.abs(crust.x - other.x);
      if (gap < CRUST_DIAMETER) {
        const t = Math.min(1, (CRUST_DIAMETER - gap) / OVERTAKE_RAMP);
        const height = OVERTAKE_HEIGHT * t * t * (3 - 2 * t); // smoothstep
        lift.set(crust.pizzaId, Math.max(lift.get(crust.pizzaId) ?? 0, height));
      }
    }
  }
  return lift;
}
