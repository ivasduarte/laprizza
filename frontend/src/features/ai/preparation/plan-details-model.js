/**
 * WEB11.4: arranges a preparation plan to be read. Pure functions: every value comes from the AI
 * result; offsets become clock times only through its plan origin, and nothing is recalculated.
 */

/** Clock time of an offset in seconds from the plan origin; null when there is no value. */
export function timeAt(result, offset) {
  const origin = Date.parse(result?.planOrigin);
  return Number.isFinite(origin) && Number.isFinite(offset)
    ? new Date(origin + offset * 1000)
    : null;
}

/** Offset with its sign, as in the contract: "+135 s", "-14 s" (work started before the origin). */
export const signedSeconds = (offset) =>
  `${offset < 0 ? '-' : '+'}${Math.abs(offset)} s`;

/** The two objective totals, in the priority order of the AI (lexicographic). */
export const objectiveRows = (result) =>
  (result?.objective?.priority ?? []).map((key, index) => ({
    key,
    priority: index + 1,
    value: result.objective[key] ?? null,
  }));

/**
 * "Best of both" (AI12.13): the plan of each heuristic, with the one that was kept. Empty for the
 * other methods.
 */
export const candidateRows = (search) =>
  (search?.candidates ?? []).map((candidate) => ({
    ...candidate,
    won: candidate.name === search.winner,
  }));

/**
 * How the search of the method ended, as texts of `ai.prep.details` with their values. Only the
 * exhaustive search knows how many orders exist; baseline has no search.
 */
export function searchNotes(search) {
  if (!search) return [];
  const { evaluated, theoreticalPermutations: total, status } = search;
  const notes = [
    Number.isFinite(total)
      ? { key: 'search', evaluated, total }
      : { key: 'evaluated', evaluated },
  ];
  if (status === 'local_optimum') notes.push({ key: 'localOptimum' });
  if (search.tie) notes.push({ key: 'tie' });
  if (search.protectionFallback) notes.push({ key: 'protectionFallback' });
  return notes;
}

const queueOf = (plan) => plan?.queue ?? plan?.input?.snapshot?.queue;

/** Work of the simulated special pizza (WEB11.7), which belongs to no order. */
const isSpecial = (plan, { groupId }) =>
  Boolean(groupId) && plan?.specialPizza?.groupId === groupId;

/** One row per order group, never merged by delivery marker, in the order they were submitted. */
export function tableRows(plan) {
  const result = plan?.result;
  const groups = new Map(
    (queueOf(plan)?.groups ?? []).map((group) => [group.id, group])
  );
  return (result?.tables ?? [])
    .map((table) => ({
      ...table,
      orderId: groups.get(table.groupId)?.orderId ?? null,
      special: isSpecial(plan, table),
    }))
    .sort((a, b) => a.confirmedOffset - b.confirmedOffset);
}

/** One row per planned pizza, in dispatch order. Overlapping times are parallel work. */
export function activityRows(plan) {
  const result = plan?.result;
  const markers = new Map(
    (result?.tables ?? []).map((table) => [table.groupId, table.deliveryMarker])
  );
  const position = new Map(
    (result?.dispatchSequence ?? []).map((id, index) => [id, index + 1])
  );
  return (result?.activities ?? [])
    .map((activity) => ({
      ...activity,
      position: position.get(activity.pizzaId) ?? null,
      deliveryMarker: markers.get(activity.groupId) ?? null,
      special: isSpecial(plan, activity),
    }))
    .sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity));
}

/** Diagnostics of the plan: orders left out, other warnings, errors and work that has no resource. */
export function diagnosticsOf(result) {
  const {
    warnings = [],
    errors = [],
    blocked = [],
  } = result?.diagnostics ?? {};
  return {
    leftOut: warnings.filter(({ code }) => code === 'order_left_out'),
    warnings: warnings.filter(({ code }) => code !== 'order_left_out'),
    errors: errors.map((error) =>
      typeof error === 'string' ? error : (error?.code ?? JSON.stringify(error))
    ),
    blocked,
  };
}
