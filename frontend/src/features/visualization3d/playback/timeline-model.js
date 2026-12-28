/**
 * Timeline of a plan (VIS08): one row per assembly employee and per oven
 * slot, with the AI activity intervals as bars, so the 3D scene can be read
 * against the plan. Pure data; times in simulated seconds from planOrigin.
 * The timeline starts at the origin: work started before it is cut there, and
 * work finished before it has no bar.
 */

/** Colours of the assembly employees, shared by the 3D markers and the timeline. */
export const EMPLOYEE_COLOURS = Object.freeze([
  '#4fc3f7',
  '#ffb74d',
  '#ba68c8',
  '#81c784',
  '#f06292',
  '#fff176',
]);

export const colourOf = (index) =>
  EMPLOYEE_COLOURS[index % EMPLOYEE_COLOURS.length];

/** Colour of each employee, in the configuration order. */
export function employeeColours(mapping) {
  return new Map(
    [...mapping.employees.keys()].map((id, index) => [id, colourOf(index)])
  );
}

/** Short label of a pizza work item for the bars ("ord-0001-0-0" -> "0001-0-0"). */
export const shortPizzaId = (pizzaId) => pizzaId.replace(/^ord-/, '');

/**
 * @param plan validated plan (activities).
 * @param mapping buildSceneMapping(...) (employees and ovens, in order).
 * @param isSpecial (pizzaId) => boolean.
 * @returns {{ end: number, rows: object[] }} rows: { id, kind, label, colour,
 *   bars: [{ pizzaId, label, start, end, special }] }.
 */
export function buildTimeline(plan, mapping, isSpecial = () => false) {
  const colours = employeeColours(mapping);
  const rows = [];
  const byId = new Map();
  const row = (id, kind, label, colour) => {
    const created = { id, kind, label, colour, bars: [] };
    rows.push(created);
    byId.set(id, created);
    return created;
  };
  for (const id of mapping.employees.keys())
    row(id, 'employee', id, colours.get(id));
  for (const [ovenId, oven] of mapping.ovens) {
    for (let slot = 1; slot <= oven.capacity; slot += 1) {
      row(`${ovenId}#${slot}`, 'oven', `${ovenId} · ${slot}`, null);
    }
  }

  let end = 0;
  for (const { pizzaId, assembly, cooking } of plan?.activities ?? []) {
    const bar = (interval) => ({
      pizzaId,
      label: shortPizzaId(pizzaId),
      start: Math.max(0, interval.startOffset),
      end: interval.endOffset,
      special: isSpecial(pizzaId),
    });
    if (assembly.endOffset > 0)
      byId.get(assembly.employeeId)?.bars.push(bar(assembly));
    if (cooking.endOffset > 0)
      byId.get(`${cooking.ovenId}#${cooking.slot}`)?.bars.push(bar(cooking));
    end = Math.max(end, cooking.endOffset);
  }
  for (const r of rows) r.bars.sort((a, b) => a.start - b.start);
  return { end, rows };
}

/** Position (0..1) of an instant on a timeline ending at `end`. */
export const timelineShare = (simTime, end) =>
  end > 0 ? Math.min(1, Math.max(0, simTime / end)) : 0;
