import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { planKeys, plansApi } from './plan-api.js';
import { lineOfPlan } from './plan-model.js';

/**
 * The assembly line of the kitchen of a plan (WEB10). It is usually the line the kitchen has now,
 * already loaded; when the kitchen changed to another line, the one of the plan is read.
 *
 * @param {object} options
 * @param {boolean} options.enabled - A plan is shown and its kitchen is loaded.
 * @param {object|null} options.kitchen - The kitchen in the version of the plan.
 * @param {number|null} [options.version] - `inputVersions.assemblyLineVersion` of the plan.
 * @param {object|null} options.currentLine - The line the kitchen has now.
 * @returns {{line: object|null, missing: boolean, loading: boolean, error: Error|null}}
 *   `missing`: the line exists, but not in that version.
 */
export function usePlanAssemblyLine({
  enabled,
  kitchen,
  version,
  currentLine,
}) {
  const placement = (enabled && kitchen?.content?.assemblyLine) || null;
  const lineId = placement?.configurationId;
  const isCurrent = Boolean(lineId) && currentLine?.id === lineId;
  const mustRead = Boolean(lineId) && !isCurrent;
  const other = useQuery({
    queryKey: planKeys.line(lineId),
    queryFn: ({ signal }) => plansApi.getLine(lineId, signal),
    enabled: mustRead,
  });
  const found = (isCurrent ? currentLine : mustRead && other.data) || null;
  const line = useMemo(
    () => found && lineOfPlan(found, version, placement),
    [found, version, placement]
  );
  return {
    line,
    missing: Boolean(found) && !line,
    loading: mustRead && other.isPending,
    error: mustRead && !found ? other.error : null,
  };
}
