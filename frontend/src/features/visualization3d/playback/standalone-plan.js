import {
  ActivityState,
  CONTRACT_TIME_UNIT,
  RESULT_STATUS_OK,
  ResourceType,
  SUPPORTED_CONTRACT_VERSIONS,
} from './plan-contract.js';

/**
 * Standalone simulation plan (VIS08 initial mode).
 *
 * Without AI, pizzas are processed in FIFO arrival order with fixed demo
 * durations. The result uses the same contract as an AI plan, so it goes
 * through the same validator and scheduler. It is always marked as a
 * simulation and is only used when standalone mode is chosen explicitly:
 * never as a fallback for a missing or invalid AI plan.
 */

export const STANDALONE_ALGORITHM = 'standalone-fifo';
/** Fixed demo durations (seconds); not the AI07 timing rules. */
export const STANDALONE_ASSEMBLY_SECONDS = 10;
export const STANDALONE_COOKING_SECONDS = 5;
/**
 * The line has one crust dispenser: standalone assemblies start at least this
 * far apart, the time a crust takes to fall, slide onto the belt and move one
 * crust diameter on it. Consecutive simulated pizzas then travel at the same
 * pace instead of the later one catching up. (In AI mode the plan's start
 * times are kept as they are.)
 */
export const STANDALONE_DISPENSER_INTERVAL = 2.5;

/**
 * @param options.pizzas Pending pizzas in arrival order (registry.inArrivalOrder()).
 * @param options.resources operationalResources of the loaded kitchen configuration.
 * @param options.kitchen { id, resourceConfigVersion } of that configuration.
 * @param options.planOrigin ISO timestamp with timezone of simulated second 0.
 * @param options.from Instant of (re)planning; new pizzas are released here.
 * @param options.previous Plan being replaced: pizzas whose assembly already
 *   started at `from` keep their activities unchanged.
 */
export function buildStandalonePlan({
  pizzas,
  resources,
  kitchen,
  planOrigin,
  from = 0,
  previous = null,
}) {
  const available = resources.filter((r) => r.availability !== false);
  const employees = available.filter(
    (r) => r.type === ResourceType.ASSEMBLY_EMPLOYEE
  );
  const slots = available
    .filter((r) => r.type === ResourceType.OVEN)
    .flatMap((oven) =>
      Array.from({ length: oven.capacity }, (_, i) => ({
        ovenId: oven.id,
        slot: i + 1,
      }))
    );

  const kept = (previous?.activities ?? []).filter(
    (a) => a.assembly.startOffset < from
  );
  const keptIds = new Set(kept.map((a) => a.pizzaId));
  const pending = pizzas.filter((p) => !keptIds.has(p.id));

  const errors = [];
  if (pending.length && !employees.length) {
    errors.push('No available assembly employee in the kitchen configuration');
  }
  if (pending.length && !slots.length) {
    errors.push('No available oven slot in the kitchen configuration');
  }

  const activities = [...kept];
  if (!errors.length) {
    const employeeFree = freeTimes(
      employees.map((e) => e.id),
      kept,
      from,
      (a) => [a.assembly.employeeId, a.assembly.endOffset]
    );
    const slotFree = freeTimes(slots.map(slotKey), kept, from, (a) => [
      slotKey(a.cooking),
      a.cooking.endOffset,
    ]);

    let lastStart = Math.max(
      -Infinity,
      ...kept.map((a) => a.assembly.startOffset)
    );
    for (const pizza of pending) {
      const employee = earliest(employees, (e) => employeeFree.get(e.id));
      const assemblyStart = Math.max(
        employeeFree.get(employee.id),
        lastStart + STANDALONE_DISPENSER_INTERVAL
      );
      lastStart = assemblyStart;
      const assemblyEnd = assemblyStart + STANDALONE_ASSEMBLY_SECONDS;
      employeeFree.set(employee.id, assemblyEnd);

      const slot = earliest(slots, (s) =>
        Math.max(slotFree.get(slotKey(s)), assemblyEnd)
      );
      const cookingStart = Math.max(slotFree.get(slotKey(slot)), assemblyEnd);
      const cookingEnd = cookingStart + STANDALONE_COOKING_SECONDS;
      slotFree.set(slotKey(slot), cookingEnd);

      activities.push({
        pizzaId: pizza.id,
        groupId: pizza.groupId,
        releaseOffset: from,
        assembly: {
          employeeId: employee.id,
          startOffset: assemblyStart,
          endOffset: assemblyEnd,
          duration: STANDALONE_ASSEMBLY_SECONDS,
          state: ActivityState.PLANNED,
        },
        cooking: {
          ovenId: slot.ovenId,
          slot: slot.slot,
          startOffset: cookingStart,
          endOffset: cookingEnd,
          duration: STANDALONE_COOKING_SECONDS,
          dependsOn: 'assembly',
          state: ActivityState.PLANNED,
        },
      });
    }
  }

  return {
    status: RESULT_STATUS_OK,
    contractVersion: SUPPORTED_CONTRACT_VERSIONS[0],
    simulation: true,
    timeUnit: CONTRACT_TIME_UNIT,
    planOrigin,
    versions: {
      snapshotId: null,
      kitchenConfigurationId: kitchen.id,
      resourceConfigVersion: kitchen.resourceConfigVersion,
      ruleVersion: null,
    },
    algorithm: {
      name: STANDALONE_ALGORITHM,
      parameters: {
        assemblySeconds: STANDALONE_ASSEMBLY_SECONDS,
        cookingSeconds: STANDALONE_COOKING_SECONDS,
      },
    },
    dispatchSequence: errors.length
      ? kept.map((a) => a.pizzaId)
      : activities.map((a) => a.pizzaId),
    activities,
    tables: [],
    objective: null,
    diagnostics: { feasible: errors.length === 0, errors, warnings: [] },
  };
}

/** When each resource is next free, given the kept activities. */
function freeTimes(keys, kept, from, occupancy) {
  const free = new Map(keys.map((key) => [key, from]));
  for (const activity of kept) {
    const [key, end] = occupancy(activity);
    if (free.has(key)) free.set(key, Math.max(free.get(key), end));
  }
  return free;
}

/** Candidate with the smallest value; ties keep configuration order. */
function earliest(candidates, value) {
  return candidates.reduce((best, c) => (value(c) < value(best) ? c : best));
}

const slotKey = ({ ovenId, slot }) => `${ovenId}#${slot}`;
