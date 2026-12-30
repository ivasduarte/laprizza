import { ViewerEventType } from './kitchen-viewer-api.js';

/**
 * Plays a validated AI plan against the simulation clock (VIS08).
 *
 * Every activity runs at its own offset from the common plan origin, on the
 * resource the AI assigned, so parallel work stays parallel. The dispatch
 * sequence only breaks ties between events at the same instant; nothing is
 * reordered by arrival (no FIFO) and no duration is recalculated.
 */

/** Where a pizza is in the two-stage workflow at a given instant. */
export const PizzaPhase = Object.freeze({
  WAITING: 'waiting',
  ASSEMBLING: 'assembling',
  WAITING_OVEN: 'waiting-oven',
  COOKING: 'cooking',
  READY: 'ready',
});

/**
 * Events at the same instant: work that ends goes first, so a resource freed
 * at t is shown free before the next pizza takes it at t.
 */
const KIND_ORDER = Object.freeze({
  [ViewerEventType.PIZZA_READY]: 0,
  [ViewerEventType.ASSEMBLY_FINISHED]: 1,
  [ViewerEventType.ASSEMBLY_STARTED]: 2,
  [ViewerEventType.COOKING_STARTED]: 3,
});

/** Phase of one planned pizza (`activities[i]` of the plan) at `simTime`. */
export function pizzaPhase(activity, simTime) {
  const { assembly, cooking } = activity;
  if (simTime >= cooking.endOffset) return PizzaPhase.READY;
  if (simTime >= cooking.startOffset) return PizzaPhase.COOKING;
  if (simTime >= assembly.endOffset) return PizzaPhase.WAITING_OVEN;
  if (simTime >= assembly.startOffset) return PizzaPhase.ASSEMBLING;
  return PizzaPhase.WAITING;
}

/**
 * How many pizzas are assembled and still wait for their oven at `simTime`: the
 * crusts standing on the belt, also those assembled before the plan origin.
 */
export const waitingForOven = (plan, simTime) =>
  (plan?.activities ?? []).filter(
    (activity) => pizzaPhase(activity, simTime) === PizzaPhase.WAITING_OVEN
  ).length;

/** Progress (0..1) of an activity interval at `simTime`. */
export function activityProgress(interval, simTime) {
  const progress = (simTime - interval.startOffset) / interval.duration;
  return Math.min(1, Math.max(0, progress));
}

/** Timed events of a plan, in playback order. */
export function planEvents(plan) {
  const rank = new Map(plan.dispatchSequence.map((id, index) => [id, index]));
  const events = plan.activities.flatMap(({ pizzaId, assembly, cooking }) => [
    event(
      ViewerEventType.ASSEMBLY_STARTED,
      assembly.startOffset,
      pizzaId,
      assembly.employeeId
    ),
    event(
      ViewerEventType.ASSEMBLY_FINISHED,
      assembly.endOffset,
      pizzaId,
      assembly.employeeId
    ),
    event(
      ViewerEventType.COOKING_STARTED,
      cooking.startOffset,
      pizzaId,
      cooking.ovenId,
      cooking.slot
    ),
    event(
      ViewerEventType.PIZZA_READY,
      cooking.endOffset,
      pizzaId,
      cooking.ovenId,
      cooking.slot
    ),
  ]);
  return events.sort(
    (a, b) =>
      a.simTime - b.simTime ||
      KIND_ORDER[a.type] - KIND_ORDER[b.type] ||
      rank.get(a.pizzaId) - rank.get(b.pizzaId)
  );
}

/**
 * @param plan A plan accepted by validatePlan.
 * @param options.from Playback start (simulated seconds). Events before it are
 *   already past (e.g. completed work of a replanned schedule) and never emitted.
 * @param options.emit Receives each event once, in order.
 */
export function createPlaybackScheduler(plan, { from = 0, emit }) {
  if (typeof emit !== 'function') {
    throw new TypeError('The scheduler needs an emit function');
  }
  const events = planEvents(plan);
  const activities = new Map(plan.activities.map((a) => [a.pizzaId, a]));
  let next = events.findIndex((e) => e.simTime >= from);
  if (next === -1) next = events.length;

  return {
    /** Emits, in order, every event due up to `simTime`; returns how many fired. */
    advanceTo(simTime) {
      const start = next;
      while (next < events.length && events[next].simTime <= simTime) {
        emit(events[next]);
        next += 1;
      }
      return next - start;
    },
    /** True when no scheduled pending or in-flight work remains. */
    get finished() {
      return next >= events.length;
    },
    /** Instant of the next event, or null when finished. */
    get nextEventTime() {
      return next < events.length ? events[next].simTime : null;
    },
    /** End of the last activity of the plan (0 for an empty plan). */
    get endTime() {
      return events.length ? events[events.length - 1].simTime : 0;
    },
    phaseOf(pizzaId, simTime) {
      const activity = activities.get(pizzaId);
      return activity ? pizzaPhase(activity, simTime) : null;
    },
  };
}

function event(type, simTime, pizzaId, resourceId, slot) {
  return Object.freeze(
    slot === undefined
      ? { type, simTime, pizzaId, resourceId }
      : { type, simTime, pizzaId, resourceId, slot }
  );
}
