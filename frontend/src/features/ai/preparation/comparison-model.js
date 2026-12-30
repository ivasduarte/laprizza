import { ALGORITHMS, algorithmOf, integerError } from './preparation-model.js';

/**
 * AI12.14: rules of the comparison of methods, without React. Every plan comes from the back end,
 * calculated with the same data; here the times are only arranged to be drawn on one scale.
 */

/** Methods chosen at first: the arrival order and the two heuristics. */
const DEFAULT_METHODS = ['baseline', 'constructive', 'insertion-local-search'];
export const MIN_METHODS = 2;

export const initialComparison = () => ({
  methods: DEFAULT_METHODS,
  ...Object.fromEntries(
    ALGORITHMS.flatMap(({ parameters }) =>
      parameters.map(({ name, defaultValue }) => [name, String(defaultValue)])
    )
  ),
});

/** Parameters used by at least one of the chosen methods; the methods share their values. */
export const comparisonParameters = (methods) => [
  ...new Map(
    methods
      .flatMap((name) => algorithmOf(name).parameters)
      .map((parameter) => [parameter.name, parameter])
  ).values(),
];

export function validateComparison(values) {
  const errors = {
    methods:
      values.methods.length < MIN_METHODS
        ? { type: 'array.min', limit: MIN_METHODS }
        : null,
  };
  for (const parameter of comparisonParameters(values.methods)) {
    errors[parameter.name] = integerError(values[parameter.name], parameter);
  }
  return Object.fromEntries(
    Object.entries(errors).filter(([, error]) => error !== null)
  );
}

/** Body of POST /planning/schedule/comparison, in the order of the list of methods. */
export const toComparisonRequest = (values) => ({
  algorithms: ALGORITHMS.filter(({ name }) =>
    values.methods.includes(name)
  ).map(({ name, parameters }) => ({
    name,
    parameters: Object.fromEntries(
      parameters.map((parameter) => [
        parameter.name,
        Number(values[parameter.name]),
      ])
    ),
  })),
});

/** The back end waits for each method, one after the other: at least 15 s, or its limit + 10 s. */
const DEFAULT_WAIT_MS = 15_000;
const MARGIN_MS = 10_000;

/** Browser timeout: never shorter than the sum of the waits of the back end. */
export const comparisonTimeoutMs = ({ algorithms }) =>
  algorithms.reduce(
    (sum, { parameters }) =>
      sum +
      Math.max(
        DEFAULT_WAIT_MS,
        (parameters.timeLimitSeconds ?? 0) * 1000 + MARGIN_MS
      ),
    MARGIN_MS
  );

/** One row per method: the objective of its plan, or why it has none. */
export const summaryRows = ({ plans = [], best = [] } = {}) =>
  plans.map(({ algorithm, result, error }) => ({
    method: algorithm.name,
    error: error?.code ?? null,
    feasible: result?.diagnostics?.feasible ?? null,
    waiting: result?.objective?.totalWaitingSeconds ?? null,
    gap: result?.objective?.totalReadinessGapSeconds ?? null,
    finish: result?.objective?.planFinishSeconds ?? null,
    runtimeMs: result?.algorithm?.runtimeMs ?? null,
    best: best.includes(algorithm.name),
  }));

const withPlan = (comparison) =>
  (comparison?.plans ?? []).filter(({ result }) => result);

/** The tables of the plans, which are the same in every method, in the order of confirmation. */
export function comparisonTables(comparison) {
  const tables = new Map();
  for (const { result } of withPlan(comparison)) {
    for (const table of result.tables ?? []) {
      if (!tables.has(table.groupId)) tables.set(table.groupId, table);
    }
  }
  return [...tables.values()]
    .sort((a, b) => (a.confirmedOffset ?? 0) - (b.confirmedOffset ?? 0))
    .map(({ groupId, deliveryMarker }) => ({
      groupId,
      deliveryMarker: deliveryMarker ?? null,
    }));
}

const TICK_STEPS = [10, 30, 60, 120, 300, 600, 900, 1800, 3600];
const MAX_TICKS = 12;
/** Width of a bar of median duration, and limits of the width of the chart, in pixels. */
const MEDIAN_BAR_PX = 32;
const MIN_WIDTH_PX = 560;
const MAX_WIDTH_PX = 16_000;
/** Between two ticks when the chart is wider than the page and scrolls. */
const TICK_PX = 90;

const median = (values) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/**
 * The plans side by side: one row per employee and per oven slot, and inside each row one lane per
 * method, all on the same time scale. A resource that no plan uses has no row; one that only some
 * plans use keeps an empty lane in the others.
 * @returns {null | {start: number, end: number, minWidth: number, ticks: number[],
 *   methods: string[], rows: {type: 'employee'|'slot', id: string, slot: number|null,
 *   lanes: {method: string, bars: object[]}[]}[]}} null when there is nothing to draw.
 */
export function ganttOf(comparison) {
  const plans = withPlan(comparison);
  const markers = new Map(
    comparisonTables(comparison).map((t) => [t.groupId, t.deliveryMarker])
  );
  const rows = new Map();
  const all = [];
  for (const { algorithm, result } of plans) {
    for (const { pizzaId, groupId, assembly, cooking } of result.activities ??
      []) {
      const add = (key, resource, activity, kind) => {
        if (!rows.has(key)) rows.set(key, { ...resource, bars: new Map() });
        const { bars } = rows.get(key);
        if (!bars.has(algorithm.name)) bars.set(algorithm.name, []);
        const bar = {
          pizzaId,
          groupId,
          kind,
          deliveryMarker: markers.get(groupId) ?? null,
          start: activity.startOffset,
          end: activity.endOffset,
          started: Boolean(activity.state) && activity.state !== 'planned',
        };
        bars.get(algorithm.name).push(bar);
        all.push(bar);
      };
      add(
        `employee:${assembly.employeeId}`,
        { type: 'employee', id: assembly.employeeId, slot: null },
        assembly,
        'assembly'
      );
      add(
        `slot:${cooking.ovenId}:${cooking.slot}`,
        { type: 'slot', id: cooking.ovenId, slot: cooking.slot },
        cooking,
        'cooking'
      );
    }
  }
  if (all.length === 0) return null;

  const start = Math.min(0, ...all.map((bar) => bar.start));
  const end = Math.max(...all.map((bar) => bar.end));
  const span = Math.max(1, end - start);
  const typical = Math.max(1, median(all.map((bar) => bar.end - bar.start)));
  const minWidth = Math.round(
    Math.min(
      MAX_WIDTH_PX,
      Math.max(MIN_WIDTH_PX, (span * MEDIAN_BAR_PX) / typical)
    )
  );
  const methods = plans.map(({ algorithm }) => algorithm.name);
  return {
    start,
    end,
    minWidth,
    ticks: ticksOf(start, end, minWidth),
    methods,
    rows: [...rows.values()]
      .sort(
        (a, b) =>
          a.type.localeCompare(b.type) ||
          a.id.localeCompare(b.id, undefined, { numeric: true }) ||
          a.slot - b.slot
      )
      .map(({ bars, ...resource }) => ({
        ...resource,
        lanes: methods.map((method) => ({
          method,
          bars: (bars.get(method) ?? []).sort((a, b) => a.start - b.start),
        })),
      })),
  };
}

function ticksOf(start, end, width) {
  const wanted = Math.max(MAX_TICKS, Math.floor(width / TICK_PX));
  const step =
    TICK_STEPS.find((seconds) => (end - start) / seconds <= wanted) ??
    TICK_STEPS.at(-1);
  const ticks = [];
  for (let at = Math.ceil(start / step) * step; at <= end; at += step) {
    ticks.push(at + 0); // never -0
  }
  return ticks;
}

/** Offset as minutes and seconds from the plan origin: "2:30", "-1:05". */
export function clockOffset(seconds) {
  const abs = Math.abs(seconds);
  const text = `${Math.floor(abs / 60)}:${String(abs % 60).padStart(2, '0')}`;
  return seconds < 0 ? `-${text}` : text;
}

/** The same values as a table: one row per pizza, one cell per method. */
export function pizzaRows(comparison) {
  const plans = withPlan(comparison);
  const markers = new Map(
    comparisonTables(comparison).map((t) => [t.groupId, t.deliveryMarker])
  );
  const rows = new Map();
  for (const { algorithm, result } of plans) {
    for (const activity of result.activities ?? []) {
      const { pizzaId, groupId } = activity;
      if (!rows.has(pizzaId)) {
        rows.set(pizzaId, {
          pizzaId,
          groupId,
          deliveryMarker: markers.get(groupId) ?? null,
          byMethod: {},
        });
      }
      rows.get(pizzaId).byMethod[algorithm.name] = activity;
    }
  }
  return [...rows.values()];
}
