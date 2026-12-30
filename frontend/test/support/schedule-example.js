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

/**
 * The waiting example with `count` more pizzas assembled before the plan origin, which wait for
 * oven 2 until the pizza planned there (cooking 96-156) is ready: they stand on the belt from the
 * start, and cook one after the other from 156.
 */
export function assembledExample(count) {
  const example = waitingExample();
  const { queue } = example.snapshot;
  const { result } = example;
  const activity = result.activities.find(
    ({ pizzaId }) => pizzaId === 'ord-0002-0-0'
  );
  const pizza = queue.pizzas.find(({ id }) => id === activity.pizzaId);
  for (let i = 1; i <= count; i += 1) {
    const id = `ord-0002-0-${i}`;
    const { duration } = activity.assembly;
    const assembled = 60 * (i - count - 1);
    const cooked = activity.cooking.endOffset + 60 * (i - 1);
    queue.pizzas.push({ ...pizza, id, acceptanceSeq: 100 + i });
    result.dispatchSequence.push(id);
    result.activities.push({
      ...activity,
      pizzaId: id,
      assembly: {
        ...activity.assembly,
        startOffset: assembled - duration,
        endOffset: assembled,
        state: 'completed',
      },
      cooking: {
        ...activity.cooking,
        startOffset: cooked,
        endOffset: cooked + activity.cooking.duration,
      },
    });
  }
  return example;
}
