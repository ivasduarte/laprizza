/** Algorithms of the scheduling contract. The AI service has the same list (schedule_plan.pl). */
export const ScheduleAlgorithm = Object.freeze({
  BASELINE: 'baseline',
  EXHAUSTIVE: 'exhaustive',
  CONSTRUCTIVE: 'constructive',
  INSERTION_LOCAL_SEARCH: 'insertion-local-search',
  BEST_OF_BOTH: 'best-of-both',
});

export const SCHEDULE_ALGORITHMS = Object.freeze(Object.values(ScheduleAlgorithm));

export const MAX_TIME_LIMIT_SECONDS = 300;
/** AI12.14: limit of each search of a comparison, which runs them one after the other. */
export const MAX_COMPARISON_TIME_LIMIT_SECONDS = 30;
export const DEFAULT_TIME_LIMIT_SECONDS = 10;
export const MAX_EVALUATIONS = 1_000_000;
export const DEFAULT_MAX_EVALUATIONS = 20_000;

const INSERTION_BUDGET = Object.freeze({
  maxEvaluations: DEFAULT_MAX_EVALUATIONS,
  timeLimitSeconds: DEFAULT_TIME_LIMIT_SECONDS,
});

/** Parameters each algorithm accepts, with their defaults. */
const DEFAULT_PARAMETERS = Object.freeze({
  [ScheduleAlgorithm.BASELINE]: Object.freeze({}),
  [ScheduleAlgorithm.EXHAUSTIVE]: Object.freeze({ timeLimitSeconds: DEFAULT_TIME_LIMIT_SECONDS }),
  [ScheduleAlgorithm.CONSTRUCTIVE]: Object.freeze({}),
  [ScheduleAlgorithm.INSERTION_LOCAL_SEARCH]: INSERTION_BUDGET,
  // Runs constructive and insertion-local-search: the budget is the one of the insertion.
  [ScheduleAlgorithm.BEST_OF_BOTH]: INSERTION_BUDGET,
});

/**
 * The algorithm sent to the AI service: the defaults are explicit, so the stored input says which
 * budget was used and the client knows how long to wait (timeoutFor).
 * @param {{name: string, parameters?: object}} algorithm
 */
export function withEffectiveParameters({ name, parameters }) {
  return { name, parameters: { ...DEFAULT_PARAMETERS[name], ...parameters } };
}
