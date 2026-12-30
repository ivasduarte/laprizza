import { ComponentRole } from './plan-contract.js';

/**
 * Pending regular and special pizzas known to the viewer (VIS08).
 *
 * Pizzas are keyed by their stable work item id: repeated feed updates and
 * reconnections update the same pizza and never create a second one. The
 * registry keeps the arrival metadata, but it never decides processing order:
 * that comes from the AI plan (or the standalone FIFO source).
 */

const ROLES = new Set(Object.values(ComponentRole));

export const RejectReason = Object.freeze({
  INVALID_ID: 'INVALID_ID',
  INVALID_GROUP: 'INVALID_GROUP',
  INVALID_SIZE: 'INVALID_SIZE',
  INVALID_COMPONENTS: 'INVALID_COMPONENTS',
  KIND_CHANGED: 'KIND_CHANGED',
});

export function createPizzaRegistry() {
  const pizzas = new Map();
  // Why the pizzas that are not known were rejected, by id.
  const rejections = new Map();
  let arrivals = 0;

  return {
    /**
     * Adds new pizzas and updates known ones by id.
     * @returns {{added: string[], updated: string[], rejected: {id: *, reason: string}[]}}
     */
    upsert(items) {
      if (!Array.isArray(items)) {
        throw new TypeError('Pizzas must be given as an array');
      }
      const outcome = { added: [], updated: [], rejected: [] };
      for (const item of items) {
        const reason = rejectReason(item, pizzas.get(item?.id));
        if (reason) {
          outcome.rejected.push({ id: item?.id, reason });
          if (!pizzas.has(item?.id)) rejections.set(item?.id, reason);
          continue;
        }
        rejections.delete(item.id);
        const known = pizzas.get(item.id);
        if (known) {
          pizzas.set(item.id, freeze(item, known.arrival));
          outcome.updated.push(item.id);
        } else {
          arrivals += 1;
          pizzas.set(item.id, freeze(item, arrivals));
          outcome.added.push(item.id);
        }
      }
      return outcome;
    },
    get(id) {
      return pizzas.get(id) ?? null;
    },
    has(id) {
      return pizzas.has(id);
    },
    /** Ids known to the viewer (for validatePlan's knownPizzaIds). */
    ids() {
      return new Set(pizzas.keys());
    },
    /** Reason of the last rejection by id (for validatePlan's rejectedPizzas). */
    rejections() {
      return new Map(rejections);
    },
    /** Pizzas in arrival order: acceptance sequence, then order first seen. */
    inArrivalOrder() {
      return [...pizzas.values()].sort(byArrival);
    },
    get size() {
      return pizzas.size;
    },
    clear() {
      pizzas.clear();
      rejections.clear();
      arrivals = 0;
    },
  };
}

function rejectReason(item, known) {
  if (!isNonEmptyString(item?.id)) return RejectReason.INVALID_ID;
  if (!isNonEmptyString(item.groupId)) return RejectReason.INVALID_GROUP;
  if (!isNonEmptyString(item.sizeId)) return RejectReason.INVALID_SIZE;
  if (!validComponents(item.components)) return RejectReason.INVALID_COMPONENTS;
  if (known && known.special !== Boolean(item.special)) {
    return RejectReason.KIND_CHANGED;
  }
  return null;
}

/**
 * One dough with positive units; every component has an id and a known role. The units of the
 * others are positive too, or null when the component has no stock control.
 */
function validComponents(components) {
  if (!Array.isArray(components)) return false;
  const valid = components.every(
    (c) =>
      isNonEmptyString(c?.id) &&
      ROLES.has(c.role) &&
      (isPositiveUnits(c.stockUnits) ||
        // The back end sends null for a component without stock control.
        (c.role !== ComponentRole.DOUGH && c.stockUnits === null))
  );
  const doughs = components.filter((c) => c?.role === ComponentRole.DOUGH);
  return valid && doughs.length === 1;
}

function freeze(item, arrival) {
  return Object.freeze({
    ...item,
    special: Boolean(item.special),
    components: Object.freeze(
      item.components.map((c) => Object.freeze({ ...c }))
    ),
    arrival,
  });
}

function byArrival(a, b) {
  const seqA = a.acceptanceSeq ?? Number.POSITIVE_INFINITY;
  const seqB = b.acceptanceSeq ?? Number.POSITIVE_INFINITY;
  return seqA - seqB || a.arrival - b.arrival;
}

const isPositiveUnits = (value) => Number.isInteger(value) && value > 0;

const isNonEmptyString = (value) => typeof value === 'string' && value !== '';
