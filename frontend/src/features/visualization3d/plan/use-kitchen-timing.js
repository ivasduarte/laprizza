import { useQuery } from '@tanstack/react-query';
import { planKeys, plansApi } from './plan-api.js';
import { kitchenTimingOf } from './special-pizza-bom.js';

/**
 * VIS09: timing rules of the active kitchen, the one a special pizza is simulated in, whatever
 * plan the viewer shows.
 *
 * @returns {{timing: import('./special-pizza-bom.js').KitchenTiming|undefined, error: Error|null,
 *   isReading: boolean, retry: () => Promise<unknown>}} `timing` is undefined until it is read.
 */
export function useKitchenTiming() {
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: planKeys.activeKitchen,
    queryFn: ({ signal }) => plansApi.getActiveKitchen(signal),
    select: kitchenTimingOf,
  });
  return { timing: data, error, isReading: isFetching, retry: refetch };
}
