import { readFileSync } from 'node:fs';

/** Order of the shared example that has already started (one pizza ready, one in the oven). */
const STARTED_GROUP = 'grp-t00';

/**
 * The planning example shared by the back end, the AI and the viewer (WEB11): request, snapshot
 * and result, with an order already started and two waiting ones. A new copy on every call.
 */
export const sharedExample = () =>
  JSON.parse(
    readFileSync(
      new URL(
        '../../../ai-scheduling/fixtures/schedule-example.json',
        import.meta.url
      )
    )
  );

/**
 * The same example without the started order: the base of the tests about waiting work. The
 * waiting pizzas have the same activities with and without it; only the totals change.
 */
export function waitingExample() {
  const example = sharedExample();
  const { queue } = example.snapshot;
  const { result } = example;
  const waiting = ({ groupId }) => groupId !== STARTED_GROUP;
  queue.groups = queue.groups.filter(({ id }) => id !== STARTED_GROUP);
  queue.pizzas = queue.pizzas.filter(waiting);
  result.activities = result.activities.filter(waiting);
  result.tables = result.tables.filter(waiting);
  const ids = new Set(queue.pizzas.map(({ id }) => id));
  result.dispatchSequence = result.dispatchSequence.filter((id) => ids.has(id));
  const total = (key) =>
    result.tables.reduce((sum, table) => sum + table[key], 0);
  result.objective.totalWaitingSeconds = total('waitingSeconds');
  result.objective.totalReadinessGapSeconds = total('readinessGapSeconds');
  return example;
}
