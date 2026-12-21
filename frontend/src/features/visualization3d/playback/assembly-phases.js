/**
 * Split of one planned assembly activity into its visible phases (VIS08).
 * Fractions of the AI duration, so the animation always fits the plan at any
 * duration and speed: the AI plan is never stretched to fit the animation.
 */
export const AssemblyPhase = Object.freeze({
  /** The crust drops from the dispenser onto the receiving platform. */
  DROP: 'drop',
  /** The crust travels along the conveyor while the arms deposit ingredients. */
  CONVEY: 'convey',
});

/** Share of the assembly duration used by the crust drop. */
export const DROP_FRACTION = 0.15;

/** Planned window (simulated ms) of a phase of an assembly activity. */
export function phaseWindow(assembly, phase) {
  const startMs = assembly.startOffset * 1000;
  const durationMs = assembly.duration * 1000;
  const dropMs = durationMs * DROP_FRACTION;
  if (phase === AssemblyPhase.DROP) {
    return { startMs, endMs: startMs + dropMs, durationMs: dropMs };
  }
  if (phase === AssemblyPhase.CONVEY) {
    return {
      startMs: startMs + dropMs,
      endMs: startMs + durationMs,
      durationMs: durationMs - dropMs,
    };
  }
  throw new RangeError(`Unknown assembly phase: ${phase}`);
}
